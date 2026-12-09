use crate::store::ReviewSummary;
use anyhow::{Context, Result, ensure};
use reqwest::{Client, StatusCode};
use serde_json::{Value, json};
use std::time::Duration;
use url::Url;
use uuid::Uuid;

#[derive(Clone)]
pub struct Remote {
    base: String,
    client: Client,
}

impl Remote {
    pub fn new(raw: &str) -> Result<Self> {
        #[allow(
            deprecated,
            reason = "ring keeps the build free of CMake and platform TLS SDKs"
        )]
        let _ = rustls::crypto::ring::default_provider().install_default();
        let url = Url::parse(raw.trim()).context("invalid remote URL")?;
        ensure!(
            matches!(url.scheme(), "http" | "https") && url.host_str().is_some(),
            "remote URL must use http:// or https://"
        );
        let base = url.as_str().trim_end_matches('/').to_owned();
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .build()?;
        Ok(Self { base, client })
    }

    pub fn base_url(&self) -> &str {
        &self.base
    }

    fn url(&self, path: &str) -> String {
        format!("{}{}", self.base, path)
    }

    pub async fn publish(
        &self,
        html: &str,
        title: Option<&str>,
        review: Option<Uuid>,
    ) -> Result<Value> {
        let res = self
            .client
            .post(self.url("/api/publish"))
            .json(&json!({
                "html": html,
                "title": title,
                "review": review,
            }))
            .send()
            .await?;
        let text = response_text(res).await?;
        Ok(serde_json::from_str(&text)?)
    }

    pub async fn list(&self) -> Result<Vec<ReviewSummary>> {
        let res = self.client.get(self.url("/api/reviews")).send().await?;
        let text = response_text(res).await?;
        Ok(serde_json::from_str(&text)?)
    }

    pub async fn review_snapshot(&self, review: Uuid) -> Result<String> {
        let res = self
            .client
            .get(self.url(&format!("/api/reviews/{review}")))
            .send()
            .await?;
        response_text(res).await
    }

    pub async fn export(&self, review: Uuid) -> Result<String> {
        let res = self
            .client
            .get(self.url(&format!("/api/reviews/{review}/export")))
            .send()
            .await?;
        response_text(res).await
    }

    pub async fn delete(&self, review: Uuid) -> Result<()> {
        let res = self
            .client
            .delete(self.url(&format!("/api/reviews/{review}")))
            .send()
            .await?;
        response_text(res).await?;
        Ok(())
    }

    pub async fn thread_show(&self, review: Uuid, thread: Uuid) -> Result<String> {
        let res = self
            .client
            .post(self.url(&format!("/api/threads/{review}/{thread}")))
            .send()
            .await?;
        response_text(res).await
    }

    pub async fn thread_watch(
        &self,
        review: Uuid,
        waiting_for_ack: Option<Uuid>,
    ) -> Result<String> {
        let path = match waiting_for_ack {
            Some(thread) => format!("/api/reviews/{review}/threads/watch?waiting_for_ack={thread}"),
            None => format!("/api/reviews/{review}/threads/watch"),
        };
        let res = self.client.post(self.url(&path)).send().await?;
        if res.status() == StatusCode::NO_CONTENT {
            return Ok(String::new());
        }
        response_text(res).await
    }

    pub async fn thread_pending(&self, review: Uuid, thread: Uuid) -> Result<bool> {
        let res = self
            .client
            .post(self.url(&format!("/api/threads/{review}/{thread}/pending")))
            .send()
            .await?;
        let text = response_text(res).await?;
        Ok(serde_json::from_str(&text)?)
    }

    pub async fn thread_ack(&self, review: Uuid, thread: Uuid) -> Result<()> {
        let res = self
            .client
            .post(self.url(&format!("/api/threads/{review}/{thread}/ack")))
            .send()
            .await?;
        response_text(res).await?;
        Ok(())
    }

    pub async fn thread_comment(
        &self,
        review: Uuid,
        attempt: &str,
        anchor: &str,
        body: &str,
    ) -> Result<String> {
        let res = self
            .client
            .post(self.url(&format!("/api/reviews/{review}/agent/threads")))
            .json(&json!({
                "attempt": attempt,
                "anchor": anchor,
                "body": body,
            }))
            .send()
            .await?;
        response_text(res).await
    }

    pub async fn thread_reply(
        &self,
        review: Uuid,
        thread: Uuid,
        attempt: &str,
        body: &str,
        acknowledge: bool,
    ) -> Result<String> {
        let res = self
            .client
            .post(self.url(&format!("/api/threads/{review}/{thread}/agent/replies")))
            .json(&json!({
                "attempt": attempt,
                "body": body,
                "acknowledge": acknowledge,
            }))
            .send()
            .await?;
        response_text(res).await
    }
}

async fn response_text(res: reqwest::Response) -> Result<String> {
    let status = res.status();
    let text = res.text().await?;
    ensure!(status.is_success(), "{status}: {text}");
    Ok(text)
}
