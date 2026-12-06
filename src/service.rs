use crate::{
    owner::{Owner, lock_file},
    portable,
};
use anyhow::{Context, Result};
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, Request, State},
    http::{HeaderMap, StatusCode, header},
    middleware::{self, Next},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tokio::{net::TcpListener, sync::watch};
use uuid::Uuid;

#[derive(Clone, Serialize, Deserialize)]
pub struct Review {
    pub review: String,
    artifact: String,
    revision: String,
    preview: String,
}
#[derive(Default)]
struct Registry {
    paths: HashMap<PathBuf, String>,
    reviews: HashMap<String, Review>,
    previews: HashMap<String, Arc<str>>,
}
struct Service {
    owner: Owner,
    registry: Mutex<Registry>,
    shutdown: watch::Sender<bool>,
}

type App = Arc<Service>;
const SHELL_POLICY: &str = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const PREVIEW_POLICY: &str = "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'";
const BRIDGE: &str = include_str!("preview-bridge.html");

async fn admission(State(app): State<App>, req: Request, next: Next) -> Response {
    let host = app.owner.host();
    let headers = req.headers();
    if headers.get(header::HOST).and_then(|v| v.to_str().ok()) != Some(&host)
        || headers
            .get_all(header::ORIGIN)
            .iter()
            .any(|v| v.as_bytes() != format!("http://{host}").as_bytes())
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut response = next.run(req).await;
    let headers = response.headers_mut();
    headers.insert("x-content-type-options", "nosniff".parse().unwrap());
    headers.insert("referrer-policy", "no-referrer".parse().unwrap());
    headers.insert("cache-control", "no-store".parse().unwrap());
    headers
        .entry("content-security-policy")
        .or_insert(SHELL_POLICY.parse().unwrap());
    response
}
fn authorized(headers: &HeaderMap, app: &Service) -> bool {
    headers
        .get(header::AUTHORIZATION)
        .is_some_and(|v| v.as_bytes() == format!("Bearer {}", app.owner.token).as_bytes())
}
async fn register(State(app): State<App>, headers: HeaderMap, path: String) -> Response {
    if !authorized(&headers, &app) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let loaded =
        tokio::task::spawn_blocking(move || portable::load(std::path::Path::new(&path))).await;
    let portable::Document {
        source,
        mut html,
        bridge_offset,
    } = match loaded {
        Ok(Ok(input)) => input,
        Ok(Err(error)) => return (StatusCode::BAD_REQUEST, format!("{error:#}")).into_response(),
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    let revision = format!("{:x}", Sha256::digest(html.as_bytes()));
    let mut registry = app.registry.lock().unwrap();
    let id = registry
        .paths
        .entry(source)
        .or_insert_with(|| Uuid::new_v4().to_string())
        .clone();
    let artifact = registry
        .reviews
        .get(&id)
        .map_or_else(|| Uuid::new_v4().to_string(), |r| r.artifact.clone());
    let preview = format!("/preview/{artifact}/{revision}");
    let review = Review {
        review: id.clone(),
        artifact,
        revision,
        preview: preview.clone(),
    };
    registry.previews.entry(preview).or_insert_with(|| {
        html.insert_str(bridge_offset, BRIDGE);
        Arc::from(html)
    });
    registry.reviews.insert(id, review.clone());
    Json(review).into_response()
}
async fn preview(
    State(app): State<App>,
    Path((artifact, revision)): Path<(String, String)>,
    headers: HeaderMap,
) -> Response {
    // The parent shell's frame-src policy constrains the frame's own navigations.
    // A top-level document has no such parent policy.
    if headers.get("sec-fetch-dest").and_then(|h| h.to_str().ok()) != Some("iframe")
        || headers.get("sec-fetch-site").and_then(|h| h.to_str().ok()) != Some("same-origin")
    {
        return (
            StatusCode::FORBIDDEN,
            "Open the review URL to browse this preview.",
        )
            .into_response();
    }
    let Some(html) = app
        .registry
        .lock()
        .unwrap()
        .previews
        .get(&format!("/preview/{artifact}/{revision}"))
        .cloned()
    else {
        return StatusCode::NOT_FOUND.into_response();
    };
    (
        [("content-security-policy", PREVIEW_POLICY)],
        Html(html.to_string()),
    )
        .into_response()
}
async fn review(State(app): State<App>, Path(id): Path<String>) -> Response {
    match app.registry.lock().unwrap().reviews.get(&id) {
        Some(review) => Json(review).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}
async fn asset(Path(path): Path<String>) -> Response {
    let file: Option<(&str, &'static [u8])> = include!(concat!(env!("OUT_DIR"), "/assets.rs"));
    match file {
        Some((mime, data)) => ([(header::CONTENT_TYPE, mime)], data).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}
pub async fn serve(profile: &std::path::Path, detached: bool) -> Result<()> {
    // A detached owner starts while its caller holds the startup lock.
    let startup = if detached {
        None
    } else {
        let startup = lock_file(profile, "start.lock")?;
        startup.lock()?;
        Some(startup)
    };
    let lock = lock_file(profile, "owner.lock")?;
    lock.try_lock().context("owner already running")?;
    let listener = TcpListener::bind(("127.0.0.1", 0)).await?;
    let owner = Owner {
        port: listener.local_addr()?.port(),
        token: Uuid::new_v4().to_string(),
    };
    let (shutdown, mut stopped) = watch::channel(false);
    let app = Arc::new(Service {
        owner,
        registry: Mutex::default(),
        shutdown,
    });
    let routes = Router::new()
        .route(
            "/owner/identity/{nonce}",
            get(async |State(app): State<App>, Path(nonce): Path<String>| app.owner.proof(&nonce)),
        )
        .route("/owner/register", post(register))
        .route(
            "/owner/stop",
            post(async |State(app): State<App>, headers: HeaderMap| {
                if !authorized(&headers, &app) {
                    return StatusCode::UNAUTHORIZED;
                }
                app.shutdown.send_replace(true);
                StatusCode::NO_CONTENT
            }),
        )
        .route(
            "/reviews/{id}",
            get(async || Html(include_str!("../web/dist/index.html"))),
        )
        .route("/assets/{name}", get(asset))
        .route("/api/reviews/{id}", get(review))
        .route("/preview/{artifact}/{revision}", get(preview))
        .layer(DefaultBodyLimit::max(8192))
        .layer(middleware::from_fn_with_state(app.clone(), admission))
        .with_state(app.clone());
    let mut terminate = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
    app.owner.publish(profile)?;
    drop(startup);
    let result = axum::serve(listener, routes)
        .with_graceful_shutdown(async move {
            tokio::select! {
                _ = stopped.changed() => (),
                _ = tokio::signal::ctrl_c() => (),
                _ = terminate.recv() => (),
            }
        })
        .await;
    // Holding owner.lock excludes any successor until this record is gone.
    std::fs::remove_file(profile.join("owner.json"))?;
    Ok(result?)
}
