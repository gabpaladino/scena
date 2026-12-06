use crate::{
    owner::{Owner, lock_file},
    sources::Sources,
    store::{Actor, Attachment, Attempt, ReplyAttempt, Store, Thread},
};
use anyhow::{Context, Result};
use axum::{
    Json, Router,
    body::Bytes,
    extract::rejection::JsonRejection,
    extract::{DefaultBodyLimit, Path, Query, Request, State},
    http::{HeaderMap, StatusCode, header},
    middleware::{self, Next},
    response::{
        Html, IntoResponse, Response, Sse,
        sse::{Event, KeepAlive},
    },
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use std::{
    convert::Infallible, ffi::OsStr, os::unix::ffi::OsStrExt, path::PathBuf, sync::Arc,
    time::Duration,
};
use tokio::{
    net::TcpListener,
    sync::{broadcast, watch},
};
use uuid::Uuid;

#[derive(Clone, Serialize)]
struct ObservationRequest {
    version: i64,
    review: String,
    thread: String,
    revision: String,
    request: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum TargetStatus {
    Attached,
    Hidden,
    Ambiguous,
    Removed,
    Unavailable,
}

#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
struct Observation {
    revision: String,
    status: TargetStatus,
}

struct Service {
    directory: PathBuf,
    owner: Owner,
    store: Store,
    sources: Sources,
    updates: broadcast::Sender<String>,
    observe: broadcast::Sender<ObservationRequest>,
    observations: broadcast::Sender<(String, String, Observation)>,
    shutdown: watch::Sender<bool>,
}

type App = Arc<Service>;
const SHELL_POLICY: &str = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const PREVIEW_POLICY: &str = "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'";
const BRIDGE: &str = include_str!("preview-bridge.html");

async fn admission(State(app): State<App>, req: Request, next: Next) -> Response {
    let host = app.owner.host();
    let origin = app.owner.origin();
    let headers = req.headers();
    let local_handoff =
        req.method() == axum::http::Method::GET && req.uri().path().starts_with("/owner/identity/");
    if headers.get(header::HOST).and_then(|v| v.to_str().ok()) != Some(&host)
        || headers
            .get_all(header::ORIGIN)
            .iter()
            .any(|v| v.as_bytes() != origin.as_bytes() && !(local_handoff && v == "null"))
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut response = next.run(req).await;
    let headers = response.headers_mut();
    if local_handoff {
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, "null".parse().unwrap());
    }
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
async fn register(State(app): State<App>, headers: HeaderMap, body: Bytes) -> Response {
    if !authorized(&headers, &app) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let path = PathBuf::from(OsStr::from_bytes(&body));
    if !path.is_absolute() {
        return StatusCode::BAD_REQUEST.into_response();
    }
    match app.sources.register(&app.store, path).await {
        Ok((id, path)) => handoff(&app, &id, &path),
        Err(e) => (StatusCode::BAD_REQUEST, format!("{e:#}")).into_response(),
    }
}

async fn recover(State(app): State<App>, Path(id): Path<String>, headers: HeaderMap) -> Response {
    if !authorized(&headers, &app) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    match app.sources.reconcile(&app.store, &id, true).await {
        Ok(Some(path)) => handoff(&app, &id, &path),
        Ok(None) => StatusCode::NOT_FOUND.into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

fn handoff(app: &Service, id: &str, path: &std::path::Path) -> Response {
    match app.owner.publish_handoff(&app.directory, id) {
            Ok(launcher) => Json(serde_json::json!({
                "review": id, "launcher": launcher.as_os_str().as_bytes(), "source": path.display().to_string()
            })).into_response(),
            Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
        }
}

#[derive(Deserialize)]
struct PreviewQuery {
    reload: Option<String>,
}

async fn preview(
    State(app): State<App>,
    Path((artifact, revision)): Path<(String, String)>,
    Query(query): Query<PreviewQuery>,
    headers: HeaderMap,
) -> Response {
    // The parent shell's frame-src policy constrains the frame's own navigations.
    // A top-level document has no such parent policy.
    // Reloads initiated inside the opaque frame arrive as cross-site navigations.
    // The shell supplies a read-only proof bound to this owner and preview.
    let site = headers
        .get("sec-fetch-site")
        .and_then(|value| value.to_str().ok());
    let allowed = site == Some("same-origin")
        || (site == Some("cross-site")
            && query
                .reload
                .is_some_and(|value| value == app.owner.preview_proof(&artifact, &revision)));
    if headers.get("sec-fetch-dest").and_then(|h| h.to_str().ok()) != Some("iframe") || !allowed {
        return (
            StatusCode::FORBIDDEN,
            "Open the review URL to browse this preview.",
        )
            .into_response();
    }
    match app.store.preview(&artifact, &revision).await {
        Ok((mut html, offset)) => {
            // Declarative roots can be closed before the bridge can inspect
            // their hosts. Preserve the artifact and flag uncertain evidence.
            if crate::portable::has_declarative_shadow(&html) {
                html.insert_str(
                    offset,
                    &BRIDGE.replacen("<script>", "<script data-opaque-composition>", 1),
                );
            } else {
                html.insert_str(offset, BRIDGE);
            }
            ([("content-security-policy", PREVIEW_POLICY)], Html(html)).into_response()
        }
        Err(e) => e.into_response(),
    }
}

fn can_write(app: &Service, id: &str, headers: &HeaderMap) -> bool {
    headers.get(header::AUTHORIZATION).is_some_and(|h| {
        h.as_bytes() == format!("Bearer {}", app.owner.review_authority(id)).as_bytes()
    })
}

async fn review(State(app): State<App>, Path(id): Path<String>) -> Response {
    if app.sources.reconcile(&app.store, &id, false).await.is_err() {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }
    match app.store.snapshot(&id).await {
        Ok(mut review) => {
            let proof = app.owner.preview_proof(&review.artifact, &review.revision);
            review.preview.push_str(&format!("?reload={proof}"));
            Json(review).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn events(State(app): State<App>, Path(id): Path<String>) -> Response {
    let rx = app.updates.subscribe();
    let queries = app.observe.subscribe();
    let stopped = app.shutdown.subscribe();
    if let Err(e) = app.store.snapshot(&id).await {
        return e.into_response();
    }
    let stream = futures_util::stream::unfold(
        (rx, queries, stopped, id, true),
        |(mut rx, mut queries, mut stopped, id, first)| async move {
            if *stopped.borrow() {
                return None;
            }
            let mut message = Event::default().data("refresh");
            if !first {
                loop {
                    tokio::select! {
                        _ = stopped.changed() => return None,
                        query = queries.recv() => match query {
                            Ok(query) if query.review == id => {
                                message = Event::default().event("observe").json_data(query).ok()?;
                                break;
                            }
                            Err(broadcast::error::RecvError::Closed) => return None,
                            _ => continue,
                        },
                        event = rx.recv() => match event {
                            Ok(updated) if updated != id => continue,
                            Err(broadcast::error::RecvError::Closed) => return None,
                            _ => break,
                        }
                    }
                }
            }
            Some((
                Ok::<_, Infallible>(message),
                (rx, queries, stopped, id, false),
            ))
        },
    );
    Sse::new(stream)
        .keep_alive(KeepAlive::default())
        .into_response()
}

async fn create(
    State(app): State<App>,
    Path(id): Path<String>,
    headers: HeaderMap,
    input: Result<Json<Attempt>, JsonRejection>,
) -> Response {
    if !can_write(&app, &id, &headers) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return e.into_response(),
    };
    match app.store.create(&id, input).await {
        Ok(thread) => {
            let _ = app.updates.send(id);
            Json(thread).into_response()
        }
        Err(e) => e.into_response(),
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct AgentComment {
    attempt: String,
    anchor: String,
    body: String,
}

async fn comment_as_agent(
    State(app): State<App>,
    Path(id): Path<String>,
    headers: HeaderMap,
    input: Result<Json<AgentComment>, JsonRejection>,
) -> Response {
    if !authorized(&headers, &app) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return json_error(e),
    };
    if app.sources.reconcile(&app.store, &id, true).await.is_err() {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }
    match app
        .store
        .comment(&id, &input.attempt, input.anchor, &input.body)
        .await
    {
        Ok(thread) => {
            let _ = app.updates.send(id);
            Json(thread).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn attach(
    State(app): State<App>,
    Path((id, thread)): Path<(String, String)>,
    headers: HeaderMap,
    Json(input): Json<Attachment>,
) -> Response {
    if !can_write(&app, &id, &headers) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    match app.store.attach(&id, &thread, input).await {
        Ok(thread) => {
            let _ = app.updates.send(id);
            Json(thread).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn reply(
    State(app): State<App>,
    Path((id, thread)): Path<(String, String)>,
    headers: HeaderMap,
    input: Result<Json<ReplyAttempt>, JsonRejection>,
) -> Response {
    if !can_write(&app, &id, &headers) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return json_error(e),
    };
    let actor = match Actor::author(input.name) {
        Ok(actor) => actor,
        Err(e) => return e.into_response(),
    };
    save_reply(&app, id, &thread, &input.attempt, &input.body, actor).await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct AgentReply {
    attempt: String,
    body: String,
}

async fn reply_as_agent(
    State(app): State<App>,
    Path((id, thread)): Path<(String, String)>,
    headers: HeaderMap,
    input: Result<Json<AgentReply>, JsonRejection>,
) -> Response {
    if !authorized(&headers, &app) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return json_error(e),
    };
    save_reply(
        &app,
        id,
        &thread,
        &input.attempt,
        &input.body,
        Actor::agent(),
    )
    .await
}

fn json_error(error: JsonRejection) -> Response {
    match error {
        JsonRejection::JsonDataError(e) => (StatusCode::BAD_REQUEST, e.body_text()).into_response(),
        e => e.into_response(),
    }
}

async fn save_reply(
    app: &Service,
    id: String,
    thread: &str,
    attempt: &str,
    body: &str,
    actor: Actor,
) -> Response {
    match app.store.reply(&id, thread, attempt, body, actor).await {
        Ok((reply, added)) => {
            if added {
                let _ = app.updates.send(id);
            }
            Json(reply).into_response()
        }
        Err(e) => e.into_response(),
    }
}

#[derive(Deserialize, Default)]
#[serde(deny_unknown_fields)]
struct LifecycleInput {
    name: Option<String>,
    if_status_version: Option<i64>,
}

#[derive(Serialize)]
struct LifecycleResult {
    #[serde(flatten)]
    thread: Thread,
    changed: bool,
}

async fn lifecycle(
    State(app): State<App>,
    Path((id, thread, action)): Path<(String, String, String)>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let bearer_count = headers.get_all(header::AUTHORIZATION).iter().count();
    let author = bearer_count == 1 && can_write(&app, &id, &headers);
    let mut origins = headers.get_all(header::ORIGIN).iter();
    let same_origin = origins
        .next()
        .is_some_and(|origin| origin == app.owner.origin().as_str())
        && origins.next().is_none();
    if !author && (bearer_count != 0 || !same_origin) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let state = match action.as_str() {
        "resolve" => "resolved",
        "reopen" => "open",
        _ => return StatusCode::NOT_FOUND.into_response(),
    };
    let input = if body.is_empty() {
        LifecycleInput::default()
    } else {
        match serde_json::from_slice::<LifecycleInput>(&body) {
            Ok(input) => input,
            Err(_) => return StatusCode::BAD_REQUEST.into_response(),
        }
    };
    let actor = if author {
        Actor::author(input.name)
    } else {
        Actor::reviewer(input.name)
    };
    let actor = match actor {
        Ok(actor) => actor,
        Err(e) => return e.into_response(),
    };
    match app
        .store
        .lifecycle(&id, &thread, state, actor, input.if_status_version)
        .await
    {
        Ok((thread, changed)) => {
            if changed {
                let _ = app.updates.send(id);
            }
            Json(LifecycleResult { thread, changed }).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn lookup(
    State(app): State<App>,
    Path((id, thread)): Path<(String, String)>,
    headers: HeaderMap,
) -> Response {
    if !authorized(&headers, &app) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    if app.sources.reconcile(&app.store, &id, true).await.is_err() {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }
    let mut value = match app.store.lookup(&id, &thread).await {
        Ok(value) => value,
        Err(e) => return e.into_response(),
    };
    let revision = value["current_revision"].as_str().unwrap().to_owned();
    let version = value["review_version"].as_i64().unwrap();
    let request = Uuid::new_v4().to_string();
    let mut replies = app.observations.subscribe();
    if app
        .observe
        .send(ObservationRequest {
            version,
            review: id.clone(),
            thread: thread.clone(),
            revision: revision.clone(),
            request: request.clone(),
        })
        .is_ok()
    {
        // Only a connected document can describe its current rendered state.
        // A missing or suspended tab must never block owner lookup.
        let answer = tokio::time::timeout(Duration::from_millis(800), async {
            while let Ok((review, nonce, observed)) = replies.recv().await {
                if review == id && nonce == request && observed.revision == revision {
                    return Some(observed.status);
                }
            }
            None
        })
        .await;
        if let Ok(Some(status)) = answer {
            value = match app.store.lookup(&id, &thread).await {
                Ok(v) => v,
                Err(e) => return e.into_response(),
            };
            if value["current_revision"] == revision && value["review_version"] == version {
                value["current_target_status"] = serde_json::json!(status);
            }
        }
    }
    Json(value).into_response()
}

async fn observed(
    State(app): State<App>,
    Path((id, request)): Path<(String, String)>,
    headers: HeaderMap,
    Json(observation): Json<Observation>,
) -> StatusCode {
    if !can_write(&app, &id, &headers) {
        return StatusCode::UNAUTHORIZED;
    }
    if Uuid::parse_str(&request).is_err() || observation.revision.len() != 64 {
        return StatusCode::BAD_REQUEST;
    }
    let _ = app.observations.send((id, request, observation));
    StatusCode::NO_CONTENT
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
    let directory = profile.to_owned();
    let store = Store::open_directory(&directory).await?;
    let updates = broadcast::channel(64).0;
    let (sources, source_events) = Sources::new(updates.clone());
    let registrations = store.paths().await?;
    for (review, _) in &registrations {
        owner.publish_handoff(&directory, review)?;
    }
    sources.restore(registrations).await;
    let app = Arc::new(Service {
        owner,
        store,
        sources,
        directory,
        updates,
        observe: broadcast::channel(32).0,
        observations: broadcast::channel(32).0,
        shutdown,
    });
    let watcher = app.clone();
    tokio::spawn(async move { watcher.sources.run(&watcher.store, source_events).await });
    let routes = Router::new()
        .route(
            "/owner/identity/{nonce}",
            get(async |State(app): State<App>, Path(nonce): Path<String>| app.owner.proof(&nonce)),
        )
        .route("/owner/register", post(register))
        .route("/owner/reviews/{id}", post(recover))
        .route("/owner/reviews/{id}/threads", post(comment_as_agent))
        .route("/owner/threads/{id}/{thread}", post(lookup))
        .route("/owner/threads/{id}/{thread}/replies", post(reply_as_agent))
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
        .route("/api/reviews/{id}/events", get(events))
        .route("/api/reviews/{id}/observations/{request}", post(observed))
        .route("/api/reviews/{id}/threads", post(create))
        .route("/api/reviews/{id}/threads/{thread}/attach", post(attach))
        .route("/api/reviews/{id}/threads/{thread}/replies", post(reply))
        .route(
            "/api/reviews/{id}/threads/{thread}/{action}",
            post(lifecycle),
        )
        .route("/preview/{artifact}/{revision}", get(preview))
        .layer(DefaultBodyLimit::max(128 * 1024))
        .layer(middleware::from_fn_with_state(app.clone(), admission))
        .with_state(app.clone());
    let mut terminate = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
    app.owner.publish(profile)?;
    drop(startup);
    let shutdown = app.shutdown.clone();
    let result = axum::serve(listener, routes)
        .with_graceful_shutdown(async move {
            tokio::select! {
                _ = stopped.changed() => (),
                _ = tokio::signal::ctrl_c() => (),
                _ = terminate.recv() => (),
            }
            shutdown.send_replace(true);
        })
        .await;
    // Holding owner.lock excludes any successor until this record is gone.
    std::fs::remove_file(profile.join("owner.json"))?;
    Ok(result?)
}
