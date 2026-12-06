use std::{
    collections::HashSet, convert::Infallible, error::Error, fs, path::Path, sync::Arc,
    time::Duration,
};

use axum::{
    Json, Router,
    extract::{Path as RoutePath, Request, State},
    http::{StatusCode, header},
    middleware::{self, Next},
    response::{
        Html, IntoResponse, Response, Sse,
        sse::{Event, KeepAlive},
    },
    routing::get,
};
use lol_html::{RewriteStrSettings, element, html_content::ContentType, rewrite_str};
use notify::{Event as FileEvent, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::{SqlitePool, sqlite::SqliteConnectOptions};
use tokio::{
    net::TcpListener,
    sync::{mpsc, watch},
};
use tokio_stream::{Stream, StreamExt, wrappers::WatchStream};

#[derive(Clone)]
struct App {
    db: SqlitePool,
    snapshot: watch::Sender<Arc<Snapshot>>,
    source_file: String,
}

struct Snapshot {
    revision: String,
    html: String,
    anchors: HashSet<String>,
}

impl Snapshot {
    fn load(path: &Path) -> Result<Self, Box<dyn Error>> {
        let source = fs::read_to_string(path)?;
        let revision = format!("{:x}", Sha256::digest(&source));
        let bridge = format!(
            "<meta name=\"scena-revision\" content=\"{}\"><script>{}</script>",
            revision,
            include_str!("bridge.js")
        );
        let mut anchors = HashSet::new();
        let mut has_head = false;
        let html = rewrite_str(
            &source,
            RewriteStrSettings::new()
                .append_element_content_handler(element!("head", |head| {
                    has_head = true;
                    head.prepend(&bridge, ContentType::Html);
                    Ok(())
                }))
                .append_element_content_handler(element!("[id][data-scena-anchor]", |element| {
                    let id = element.get_attribute("id").unwrap_or_default();
                    if id.is_empty() || !anchors.insert(id) {
                        return Err("anchor IDs must be nonempty and unique".into());
                    }
                    Ok(())
                })),
        )?;
        if !has_head {
            return Err("expected a document with an explicit head element".into());
        }
        Ok(Self {
            revision,
            html,
            anchors,
        })
    }
}

#[derive(Deserialize)]
struct NewThread {
    revision: String,
    anchor: String,
    label: String,
    body: String,
}

#[derive(Serialize)]
struct Thread {
    id: i64,
    revision: String,
    anchor: String,
    label: String,
    body: String,
    source_file: String,
    target_status: &'static str,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let arguments: Vec<_> = std::env::args_os().skip(1).collect();
    let [artifact_path, database_path] = arguments.as_slice() else {
        return Err("usage: scena-poc <index.html> <review.sqlite>".into());
    };
    let artifact_path = fs::canonicalize(artifact_path)?;
    let source_file = artifact_path
        .file_name()
        .ok_or("expected an artifact file")?
        .to_string_lossy()
        .into_owned();
    let db = SqlitePool::connect_with(
        SqliteConnectOptions::new()
            .filename(database_path)
            .create_if_missing(true),
    )
    .await?;
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS threads (
            id INTEGER PRIMARY KEY, revision TEXT NOT NULL, anchor TEXT NOT NULL,
            label TEXT NOT NULL, body TEXT NOT NULL
        )",
    )
    .execute(&db)
    .await?;

    let (changes, mut incoming) = mpsc::channel(1);
    let watched_path = artifact_path.clone();
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<FileEvent>| {
        if event.is_ok_and(|event| {
            (event.kind.is_create() || event.kind.is_modify() || event.kind.is_remove())
                && event.paths.contains(&watched_path)
        }) {
            let _ = changes.try_send(());
        }
    })?;
    watcher.watch(
        artifact_path
            .parent()
            .ok_or("expected an artifact directory")?,
        RecursiveMode::NonRecursive,
    )?;
    let (snapshot, _) = watch::channel(Arc::new(Snapshot::load(&artifact_path)?));
    let updates = snapshot.clone();
    tokio::spawn(async move {
        while incoming.recv().await.is_some() {
            tokio::time::sleep(Duration::from_millis(75)).await;
            while incoming.try_recv().is_ok() {}
            match Snapshot::load(&artifact_path) {
                Ok(next) if next.revision != updates.borrow().revision => {
                    updates.send_replace(Arc::new(next));
                }
                Ok(_) => {}
                Err(error) => eprintln!("Keeping the current preview: {error}"),
            }
        }
    });

    let bind = std::env::var("SCENA_POC_BIND").unwrap_or_else(|_| "127.0.0.1:0".into());
    let listener = TcpListener::bind(bind).await?;
    let host = listener.local_addr()?.to_string();
    let origin = format!("http://{host}");
    let forward_hosts = std::env::var("SCENA_POC_FORWARD_HOSTS").unwrap_or_default();
    let mut hosts: HashSet<String> = forward_hosts
        .split_ascii_whitespace()
        .map(str::to_owned)
        .collect();
    hosts.insert(host);
    let app = Router::new()
        .route("/", get(|| async { (
            [(header::CONTENT_SECURITY_POLICY, "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-src 'self'")],
            Html(include_str!("review.html")),
        ) }))
        .route("/review.js", get(|| async { (
            [(header::CONTENT_TYPE, "text/javascript")],
            include_str!("review.js"),
        ) }))
        .route("/preview/{revision}", get(preview))
        .route("/events", get(events))
        .route("/threads", get(list_threads).post(add_thread))
        .layer(middleware::from_fn_with_state(Arc::new(hosts), check_origin))
        .with_state(App { db, snapshot, source_file });

    println!("{origin}");
    axum::serve(listener, app).await?;
    Ok(())
}

async fn check_origin(
    State(hosts): State<Arc<HashSet<String>>>,
    request: Request,
    next: Next,
) -> Response {
    let headers = request.headers();
    let Some(host) = headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
        .filter(|host| hosts.contains(*host))
    else {
        return StatusCode::FORBIDDEN.into_response();
    };
    if !request.method().is_safe() {
        let expected = format!("http://{host}");
        if headers
            .get(header::ORIGIN)
            .and_then(|value| value.to_str().ok())
            != Some(&expected)
        {
            return StatusCode::FORBIDDEN.into_response();
        }
    }
    next.run(request).await
}

async fn preview(State(app): State<App>, RoutePath(revision): RoutePath<String>) -> Response {
    let snapshot = app.snapshot.borrow();
    if snapshot.revision != revision {
        return StatusCode::NOT_FOUND.into_response();
    }
    (
        [
            (header::CONTENT_SECURITY_POLICY, "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"),
            (header::REFERRER_POLICY, "no-referrer"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        Html(snapshot.html.clone()),
    ).into_response()
}

async fn events(State(app): State<App>) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let stream = WatchStream::new(app.snapshot.subscribe())
        .map(|snapshot| Ok(Event::default().event("revision").data(&snapshot.revision)));
    Sse::new(stream).keep_alive(KeepAlive::default())
}

async fn list_threads(State(app): State<App>) -> Result<Json<Vec<Thread>>, StatusCode> {
    let rows: Vec<(i64, String, String, String, String)> =
        sqlx::query_as("SELECT id, revision, anchor, label, body FROM threads ORDER BY id")
            .fetch_all(&app.db)
            .await
            .map_err(database_error)?;
    let snapshot = app.snapshot.borrow();
    Ok(Json(
        rows.into_iter()
            .map(|(id, revision, anchor, label, body)| Thread {
                id,
                revision,
                label,
                body,
                source_file: app.source_file.clone(),
                target_status: if snapshot.anchors.contains(&anchor) {
                    "present"
                } else {
                    "missing"
                },
                anchor,
            })
            .collect(),
    ))
}

async fn add_thread(
    State(app): State<App>,
    Json(thread): Json<NewThread>,
) -> Result<StatusCode, StatusCode> {
    let body = thread.body.trim();
    if body.is_empty() || body.len() > 4096 || thread.label.len() > 256 {
        return Err(StatusCode::BAD_REQUEST);
    }
    {
        let snapshot = app.snapshot.borrow();
        if snapshot.revision != thread.revision || !snapshot.anchors.contains(&thread.anchor) {
            return Err(StatusCode::CONFLICT);
        }
    }
    sqlx::query("INSERT INTO threads (revision, anchor, label, body) VALUES (?, ?, ?, ?)")
        .bind(thread.revision)
        .bind(thread.anchor)
        .bind(thread.label)
        .bind(body)
        .execute(&app.db)
        .await
        .map_err(database_error)?;
    Ok(StatusCode::CREATED)
}

fn database_error(error: sqlx::Error) -> StatusCode {
    eprintln!("{error}");
    StatusCode::INTERNAL_SERVER_ERROR
}
