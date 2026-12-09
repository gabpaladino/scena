use super::{
    AgentComment, AgentReply, BRIDGE, LifecycleInput, LifecycleResult, Observation,
    ObservationRequest, PREVIEW_POLICY, PreviewQuery, WatchQuery, asset, json_error, protect,
};
use crate::{
    portable,
    store::{Actor, Attachment, Attempt, ReplyAttempt, Store, StoreError},
};
use anyhow::{Context, Result};
use axum::{
    Json, Router,
    body::Bytes,
    extract::rejection::JsonRejection,
    extract::{DefaultBodyLimit, Path, Query, Request, State},
    http::{HeaderMap, Method, StatusCode, header},
    middleware::{self, Next},
    response::{
        Html, IntoResponse, Response, Sse,
        sse::{Event, KeepAlive},
    },
    routing::{delete, get, post},
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{convert::Infallible, path::PathBuf, sync::Arc, time::Duration};
use tokio::{
    net::TcpListener,
    sync::{broadcast, watch},
};
use url::Url;
use uuid::Uuid;

struct HostedService {
    store: Store,
    updates: broadcast::Sender<String>,
    observe: broadcast::Sender<ObservationRequest>,
    observations: broadcast::Sender<(String, String, Observation)>,
    shutdown: watch::Sender<bool>,
    preview_secret: String,
    public_url: Option<String>,
}

type HostedApp = Arc<HostedService>;

impl HostedService {
    fn preview_proof(&self, artifact: &str, revision: &str) -> String {
        format!(
            "{:x}",
            Sha256::digest(format!(
                "scena-preview/{artifact}/{revision}/{}",
                self.preview_secret
            ))
        )
    }
}

fn shell_html() -> Html<String> {
    Html(include_str!("../../web/dist/index.html").replacen(
        "<head>",
        "<head><meta name=\"scena-access\" content=\"hosted\">",
        1,
    ))
}

fn origin_matches_host(origin: &str, host: &str) -> bool {
    let Ok(url) = Url::parse(origin) else {
        return false;
    };
    let Some(origin_host) = url.host_str() else {
        return false;
    };
    let origin_authority = match url.port() {
        Some(port) => format!("{origin_host}:{port}"),
        None => origin_host.to_owned(),
    };
    origin_authority.eq_ignore_ascii_case(host) || origin_host.eq_ignore_ascii_case(host)
}

async fn hosted_admission(req: Request, next: Next) -> Response {
    let headers = req.headers();
    if matches!(*req.method(), Method::POST | Method::DELETE) {
        let mut origins = headers.get_all(header::ORIGIN).iter();
        if let Some(origin) = origins.next() {
            if origins.next().is_some() {
                return StatusCode::FORBIDDEN.into_response();
            }
            let host = headers
                .get("x-forwarded-host")
                .or_else(|| headers.get(header::HOST))
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.split(',').next())
                .map(str::trim);
            let Some(host) = host else {
                return StatusCode::FORBIDDEN.into_response();
            };
            let Ok(origin) = origin.to_str() else {
                return StatusCode::FORBIDDEN.into_response();
            };
            if !origin_matches_host(origin, host) {
                return StatusCode::FORBIDDEN.into_response();
            }
        }
    }
    protect(next.run(req).await)
}

pub async fn serve_hosted(
    listen: &str,
    data_dir: &std::path::Path,
    public_url: Option<String>,
) -> Result<()> {
    let store = Store::open_hosted(data_dir).await?;
    let listener = TcpListener::bind(listen)
        .await
        .with_context(|| format!("binding hosted listener on {listen}"))?;
    let app = build_hosted_app(store, public_url);
    let mut stopped = app.shutdown.subscribe();
    let mut terminate =
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
    let shutdown = app.shutdown.clone();
    let router = hosted_router(app);
    axum::serve(listener, router)
        .with_graceful_shutdown(async move {
            tokio::select! {
                _ = stopped.changed() => (),
                _ = tokio::signal::ctrl_c() => (),
                _ = terminate.recv() => (),
            }
            shutdown.send_replace(true);
        })
        .await?;
    Ok(())
}

fn build_hosted_app(store: Store, public_url: Option<String>) -> HostedApp {
    let (shutdown, _) = watch::channel(false);
    Arc::new(HostedService {
        store,
        updates: broadcast::channel(64).0,
        observe: broadcast::channel(32).0,
        observations: broadcast::channel(32).0,
        shutdown,
        preview_secret: Uuid::new_v4().to_string(),
        public_url,
    })
}

fn hosted_router(app: HostedApp) -> Router {
    let publish_route = Router::new()
        .route("/api/publish", post(publish))
        .layer(DefaultBodyLimit::max(6 * 1024 * 1024))
        .with_state(app.clone());

    Router::new()
        .route("/healthz", get(async || "ok"))
        .route("/", get(async || shell_html()))
        .route("/reviews/{id}", get(async || shell_html()))
        .route("/assets/{name}", get(asset))
        .route("/preview/{artifact}/{revision}", get(preview))
        .route("/api/reviews", get(list_reviews))
        .route("/api/reviews/{id}", get(review).delete(delete_review))
        .route("/api/reviews/{id}/export", get(export_review))
        .route("/api/reviews/{id}/events", get(events))
        .route("/api/reviews/{id}/observations/{request}", post(observed))
        .route("/api/reviews/{id}/threads", post(create))
        .route("/api/reviews/{id}/threads/{thread}/attach", post(attach))
        .route("/api/reviews/{id}/threads/{thread}/replies", post(reply))
        .route(
            "/api/reviews/{id}/threads/{thread}/{action}",
            post(lifecycle),
        )
        // Remote CLI / agent routes
        .route("/api/reviews/{id}/threads/watch", post(watch_agent_requests))
        .route("/api/reviews/{id}/agent/threads", post(comment_as_agent))
        .route("/api/threads/{id}/{thread}", post(lookup).get(lookup))
        .route(
            "/api/threads/{id}/{thread}/pending",
            post(agent_request_pending),
        )
        .route(
            "/api/threads/{id}/{thread}/ack",
            post(acknowledge_agent_request),
        )
        .route(
            "/api/threads/{id}/{thread}/agent/replies",
            post(reply_as_agent),
        )
        .route("/api/reviews/{id}/delete", delete(delete_review))
        .layer(DefaultBodyLimit::max(128 * 1024))
        .with_state(app)
        .merge(publish_route)
        .layer(middleware::from_fn(hosted_admission))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PublishInput {
    html: String,
    title: Option<String>,
    review: Option<Uuid>,
}

#[derive(Serialize)]
struct PublishResponse {
    schema_version: u8,
    review_id: String,
    revision: String,
    version: i64,
    title: String,
    review_url: String,
}

async fn publish(
    State(app): State<HostedApp>,
    headers: HeaderMap,
    input: Result<Json<PublishInput>, JsonRejection>,
) -> Response {
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return json_error(e),
    };
    let doc = match portable::validate_html(input.html.into_bytes(), PathBuf::from("published.html"))
    {
        Ok(doc) => doc,
        Err(e) => return (StatusCode::BAD_REQUEST, format!("{e:#}")).into_response(),
    };
    let review_arg = input.review.map(|id| id.to_string());
    let (review_id, revision, version, title, changed) = match app
        .store
        .publish(doc, review_arg.as_deref(), input.title.as_deref())
        .await
    {
        Ok(res) => res,
        Err(e) => return e.into_response(),
    };
    if changed {
        let _ = app.updates.send(review_id.clone());
    }
    let review_url = if let Some(base) = &app.public_url {
        format!("{}/reviews/{review_id}", base.trim_end_matches('/'))
    } else {
        let proto = headers
            .get("x-forwarded-proto")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.split(',').next())
            .map(str::trim)
            .unwrap_or("http");
        let host = headers
            .get("x-forwarded-host")
            .or_else(|| headers.get(header::HOST))
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.split(',').next())
            .map(str::trim)
            .unwrap_or("localhost");
        format!("{proto}://{host}/reviews/{review_id}")
    };
    Json(PublishResponse {
        schema_version: 1,
        review_id,
        revision,
        version,
        title,
        review_url,
    })
    .into_response()
}

async fn list_reviews(State(app): State<HostedApp>) -> Response {
    match app.store.list_reviews().await {
        Ok(list) => Json(list).into_response(),
        Err(e) => e.into_response(),
    }
}

async fn delete_review(State(app): State<HostedApp>, Path(id): Path<String>) -> Response {
    match app.store.delete_review(&id).await {
        Ok(()) => {
            let _ = app.updates.send(id);
            StatusCode::NO_CONTENT.into_response()
        }
        Err(e) => e.into_response(),
    }
}

fn sanitize_filename(title: &str) -> String {
    let mut out = String::new();
    for ch in title.chars() {
        if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
            out.push(ch);
        } else if (ch.is_whitespace() || ch == '.') && !out.ends_with('-') && !out.is_empty() {
            out.push('-');
        }
        if out.len() >= 64 {
            break;
        }
    }
    let trimmed = out.trim_matches('-');
    if trimmed.is_empty() {
        "artifact".to_owned()
    } else {
        trimmed.to_owned()
    }
}

async fn export_review(State(app): State<HostedApp>, Path(id): Path<String>) -> Response {
    match app.store.export_html(&id).await {
        Ok((title, html)) => {
            let filename = sanitize_filename(&title);
            (
                [
                    (header::CONTENT_TYPE, "text/html; charset=utf-8".to_owned()),
                    (
                        header::CONTENT_DISPOSITION,
                        format!("attachment; filename=\"{filename}.html\""),
                    ),
                ],
                html,
            )
                .into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn preview(
    State(app): State<HostedApp>,
    Path((artifact, revision)): Path<(String, String)>,
    Query(query): Query<PreviewQuery>,
    headers: HeaderMap,
) -> Response {
    let site = headers
        .get("sec-fetch-site")
        .and_then(|value| value.to_str().ok());
    let destination = headers.get("sec-fetch-dest").and_then(|h| h.to_str().ok());
    let valid_proof = query
        .reload
        .as_deref()
        .is_some_and(|value| value == app.preview_proof(&artifact, &revision));
    let allowed =
        valid_proof || (destination == Some("iframe") && site == Some("same-origin"));
    if !allowed {
        return (
            StatusCode::FORBIDDEN,
            "Open the review URL to browse this preview.",
        )
            .into_response();
    }
    match app.store.preview(&artifact, &revision).await {
        Ok((mut html, offset)) => {
            if portable::has_declarative_shadow(&html) {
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

async fn review(State(app): State<HostedApp>, Path(id): Path<String>) -> Response {
    match app.store.snapshot(&id).await {
        Ok(mut review) => {
            let proof = app.preview_proof(&review.artifact, &review.revision);
            review.preview.push_str(&format!("?reload={proof}"));
            Json(review).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn events(State(app): State<HostedApp>, Path(id): Path<String>) -> Response {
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
    State(app): State<HostedApp>,
    Path(id): Path<String>,
    input: Result<Json<Attempt>, JsonRejection>,
) -> Response {
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return e.into_response(),
    };
    match app.store.create(&id, input, None).await {
        Ok(thread) => {
            let _ = app.updates.send(id);
            Json(thread).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn attach(
    State(app): State<HostedApp>,
    Path((id, thread)): Path<(String, String)>,
    Json(input): Json<Attachment>,
) -> Response {
    match app.store.attach(&id, &thread, input).await {
        Ok(thread) => {
            let _ = app.updates.send(id);
            Json(thread).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn reply(
    State(app): State<HostedApp>,
    Path((id, thread)): Path<(String, String)>,
    input: Result<Json<ReplyAttempt>, JsonRejection>,
) -> Response {
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return json_error(e),
    };
    let actor = match Actor::author(input.name) {
        Ok(actor) => actor,
        Err(e) => return e.into_response(),
    };
    match app
        .store
        .reply(&id, &thread, &input.attempt, &input.body, actor, false)
        .await
    {
        Ok((reply, added)) => {
            if added {
                let _ = app.updates.send(id);
            }
            Json(reply).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn lifecycle(
    State(app): State<HostedApp>,
    Path((id, thread, action)): Path<(String, String, String)>,
    body: Bytes,
) -> Response {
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
    let actor = match Actor::author(input.name) {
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

async fn observed(
    State(app): State<HostedApp>,
    Path((id, request)): Path<(String, String)>,
    Json(observation): Json<Observation>,
) -> StatusCode {
    if Uuid::parse_str(&request).is_err() || observation.revision.len() != 64 {
        return StatusCode::BAD_REQUEST;
    }
    let _ = app.observations.send((id, request, observation));
    StatusCode::NO_CONTENT
}

async fn watch_agent_requests(
    State(app): State<HostedApp>,
    Path(id): Path<String>,
    Query(query): Query<WatchQuery>,
) -> Response {
    let mut updates = app.updates.subscribe();
    let mut stopped = app.shutdown.subscribe();
    if *stopped.borrow_and_update() {
        return (StatusCode::SERVICE_UNAVAILABLE, "server is stopping").into_response();
    }
    let wait = tokio::time::timeout(Duration::from_secs(5), async {
        loop {
            if let Some(thread) = app.store.next_agent_request(&id).await?
                && query.waiting_for_ack.as_ref() != Some(&thread)
            {
                return Ok::<_, StoreError>(Some(thread));
            }
            loop {
                match updates.recv().await {
                    Ok(review) if review != id => continue,
                    Err(broadcast::error::RecvError::Closed) => return Ok(None),
                    _ => break,
                }
            }
        }
    });
    tokio::select! {
        _ = stopped.changed() => (StatusCode::SERVICE_UNAVAILABLE, "server is stopping").into_response(),
        result = wait => match result {
            Ok(Ok(Some(thread))) => Json(serde_json::json!({
                "schema_version": 1, "thread": format!("{id}/{thread}"),
            })).into_response(),
            Ok(Err(error)) => error.into_response(),
            _ => StatusCode::NO_CONTENT.into_response(),
        }
    }
}

async fn agent_request_pending(
    State(app): State<HostedApp>,
    Path((id, thread)): Path<(String, String)>,
) -> Response {
    match app.store.agent_request_pending(&id, &thread).await {
        Ok(pending) => Json(pending).into_response(),
        Err(error) => error.into_response(),
    }
}

async fn acknowledge_agent_request(
    State(app): State<HostedApp>,
    Path((id, thread)): Path<(String, String)>,
) -> Response {
    match app.store.acknowledge_agent_request(&id, &thread).await {
        Ok(()) => {
            let _ = app.updates.send(id);
            StatusCode::NO_CONTENT.into_response()
        }
        Err(error) => error.into_response(),
    }
}

async fn comment_as_agent(
    State(app): State<HostedApp>,
    Path(id): Path<String>,
    input: Result<Json<AgentComment>, JsonRejection>,
) -> Response {
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return json_error(e),
    };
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

async fn reply_as_agent(
    State(app): State<HostedApp>,
    Path((id, thread)): Path<(String, String)>,
    input: Result<Json<AgentReply>, JsonRejection>,
) -> Response {
    let input = match input {
        Ok(Json(input)) => input,
        Err(e) => return json_error(e),
    };
    match app
        .store
        .reply(
            &id,
            &thread,
            &input.attempt,
            &input.body,
            Actor::agent(),
            input.acknowledge,
        )
        .await
    {
        Ok((reply, added)) => {
            if added || input.acknowledge {
                let _ = app.updates.send(id);
            }
            Json(reply).into_response()
        }
        Err(e) => e.into_response(),
    }
}

async fn lookup(
    State(app): State<HostedApp>,
    Path((id, thread)): Path<(String, String)>,
) -> Response {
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::remote::Remote;
    use sha2::{Digest, Sha256};

    #[tokio::test]
    async fn hosted_lifecycle_publish_threads_export_delete() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open_hosted(dir.path()).await.unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let base_url = format!("http://{addr}");
        let app = build_hosted_app(store, Some(base_url.clone()));
        let shutdown = app.shutdown.clone();
        let mut stopped = app.shutdown.subscribe();
        let router = hosted_router(app);
        let server = tokio::spawn(async move {
            axum::serve(listener, router)
                .with_graceful_shutdown(async move {
                    let _ = stopped.changed().await;
                })
                .await
                .unwrap();
        });

        let remote = Remote::new(&base_url).unwrap();
        let http = reqwest::Client::new();
        let res = http.get(format!("{base_url}/healthz")).send().await.unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let html = "<!doctype html><html><head><title>Test Doc</title></head><body><h1 data-scena-anchor=\"hero\">Hi</h1></body></html>";
        let published = remote.publish(html, None, None).await.unwrap();
        let review_id = published["review_id"].as_str().unwrap().to_owned();
        let review_uuid = Uuid::parse_str(&review_id).unwrap();
        let revision = published["revision"].as_str().unwrap().to_owned();
        assert_eq!(published["title"], "Test Doc");
        assert_eq!(published["version"], 1);
        assert_eq!(
            published["review_url"],
            format!("{base_url}/reviews/{review_id}")
        );

        let list = remote.list().await.unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].review, review_id);

        let exported = remote.export(review_uuid).await.unwrap();
        assert_eq!(exported, html);

        let page = http
            .get(format!("{base_url}/reviews/{review_id}"))
            .send()
            .await
            .unwrap()
            .text()
            .await
            .unwrap();
        assert!(page.contains("<meta name=\"scena-access\" content=\"hosted\">"));

        let snapshot: serde_json::Value = http
            .get(format!("{base_url}/api/reviews/{review_id}"))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        let preview_path = snapshot["preview"].as_str().unwrap();
        let preview_res = http
            .get(format!("{base_url}{preview_path}"))
            .send()
            .await
            .unwrap();
        assert_eq!(preview_res.status(), StatusCode::OK);
        assert_eq!(
            preview_res
                .headers()
                .get("content-security-policy")
                .unwrap()
                .to_str()
                .unwrap(),
            PREVIEW_POLICY
        );
        let preview_html = preview_res.text().await.unwrap();
        assert!(preview_html.contains("data:text/javascript") || preview_html.contains("<script"));

        // Browser-like thread creation with send_to_agent=true
        let attempt_id = Uuid::new_v4().to_string();
        let thread_res = http
            .post(format!("{base_url}/api/reviews/{review_id}/threads"))
            .header("origin", &base_url)
            .json(&serde_json::json!({
                "attempt": attempt_id,
                "revision": revision,
                "body": "Please refine the hero",
                "send_to_agent": true,
                "target": {
                    "anchor": "hero",
                    "label": "Hero",
                    "quote": "Hi",
                    "before": "",
                    "after": "",
                    "truncated": false
                }
            }))
            .send()
            .await
            .unwrap();
        assert_eq!(thread_res.status(), StatusCode::OK);
        let created_thread: serde_json::Value = thread_res.json().await.unwrap();
        let thread_id = Uuid::parse_str(created_thread["thread"].as_str().unwrap()).unwrap();

        // Remote CLI flow: watch -> show -> reply -> ack
        let watched = remote.thread_watch(review_uuid, None).await.unwrap();
        let watched_json: serde_json::Value = serde_json::from_str(&watched).unwrap();
        assert_eq!(watched_json["thread"], format!("{review_id}/{thread_id}"));

        let shown = remote.thread_show(review_uuid, thread_id).await.unwrap();
        let shown_json: serde_json::Value = serde_json::from_str(&shown).unwrap();
        assert_eq!(shown_json["quoted_content"]["body"], "Please refine the hero");

        let reply_attempt = Uuid::new_v4().to_string();
        remote
            .thread_reply(review_uuid, thread_id, &reply_attempt, "Updated!", false)
            .await
            .unwrap();
        assert!(remote.thread_pending(review_uuid, thread_id).await.unwrap());
        remote.thread_ack(review_uuid, thread_id).await.unwrap();
        assert!(!remote.thread_pending(review_uuid, thread_id).await.unwrap());

        // Re-publish new revision to same review
        let html_v2 = "<!doctype html><html><head><title>Test Doc</title></head><body><h1 data-scena-anchor=\"hero\">Updated</h1></body></html>";
        let expected_rev2 = format!("{:x}", Sha256::digest(html_v2.as_bytes()));
        let republished = remote.publish(html_v2, None, Some(review_uuid)).await.unwrap();
        assert_eq!(republished["review_id"], review_id);
        assert_eq!(republished["version"], 4); // 1 -> thread (2) -> reply (3) -> republish (4)
        assert_eq!(republished["revision"], expected_rev2);

        let snap_v2: serde_json::Value = serde_json::from_str(
            &remote.review_snapshot(review_uuid).await.unwrap(),
        )
        .unwrap();
        assert_eq!(snap_v2["threads"].as_array().unwrap().len(), 1);

        // Delete review
        remote.delete(review_uuid).await.unwrap();
        let missing = http
            .get(format!("{base_url}/api/reviews/{review_id}"))
            .send()
            .await
            .unwrap();
        assert_eq!(missing.status(), StatusCode::NOT_FOUND);

        shutdown.send_replace(true);
        server.await.unwrap();
    }
}
