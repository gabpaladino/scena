use crate::tailnet::is_machine_name;
use anyhow::{Context, Result, ensure};
use reqwest::{Client, ClientBuilder, StatusCode, redirect};
use serde::{Deserialize, Serialize};
use std::{net::SocketAddr, time::Duration};
use tokio::time::{sleep, timeout};
use url::Url;
use uuid::Uuid;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "snake_case", tag = "kind", content = "value")]
pub enum StartupEvent {
    Progress(String),
    Ready(String),
    Failed(String),
}

pub fn valid_hostname(host: &str) -> bool {
    host.strip_suffix(".trycloudflare.com")
        .is_some_and(is_machine_name)
}

pub async fn wait_for_shell(origin: &str, review: Uuid) -> Result<()> {
    let origin = Url::parse(origin).context("owner returned an invalid Quick Tunnel URL")?;
    let host = origin
        .host_str()
        .filter(|host| valid_hostname(host))
        .context("owner returned an invalid Quick Tunnel hostname")?;
    ensure!(
        origin.as_str() == format!("https://{host}/"),
        "invalid Quick Tunnel origin"
    );

    // Restrict both requests to HTTPS and use explicit addresses for both hosts.
    // The system resolver must never see a lookup for the new hostname here.
    #[allow(
        deprecated,
        reason = "ring keeps the build free of CMake and platform TLS SDKs"
    )]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let shell = origin.join(&format!("reviews/{review}"))?;
    let dns = client().build()?;
    let wait = until_ready(
        Duration::from_secs(30),
        Duration::from_secs(2),
        async || {
            timeout(Duration::from_secs(2), shell_probe(&dns, host, &shell))
                .await
                .is_ok_and(|result| result.unwrap_or(false))
        },
    );
    tokio::pin!(wait);
    let ready = tokio::select! {
        ready = &mut wait => ready,
        _ = sleep(Duration::from_secs(4)) => {
            eprintln!("Waiting for the Quick Tunnel address to become reachable…");
            wait.await
        }
    };
    if !ready {
        eprintln!(
            "The tunnel is up, but its address isn't reachable yet. It usually takes under a minute. Wait before opening the link: an early visit can make your system cache a failed lookup."
        );
    }
    Ok(())
}

fn client() -> ClientBuilder {
    Client::builder()
        .no_proxy()
        .redirect(redirect::Policy::none())
        .https_only(true)
}

async fn until_ready(
    deadline: Duration,
    interval: Duration,
    mut probe: impl AsyncFnMut() -> bool,
) -> bool {
    timeout(deadline, async {
        while !probe().await {
            sleep(interval).await;
        }
    })
    .await
    .is_ok()
}

#[derive(Deserialize)]
struct DnsResponse {
    #[serde(rename = "Status")]
    status: u16,
    #[serde(rename = "Answer", default)]
    answers: Vec<DnsAnswer>,
}

#[derive(Deserialize)]
struct DnsAnswer {
    #[serde(rename = "type")]
    record_type: u16,
    data: String,
}

async fn shell_probe(dns: &Client, host: &str, shell: &Url) -> Result<bool> {
    let answer: DnsResponse = dns
        .get(format!("https://1.1.1.1/dns-query?name={host}&type=A"))
        .header("Accept", "application/dns-json")
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    let addresses: Vec<SocketAddr> = answer
        .answers
        .into_iter()
        .filter(|answer| answer.record_type == 1)
        .filter_map(|answer| answer.data.parse::<std::net::Ipv4Addr>().ok())
        .map(|address| (address, 443).into())
        .collect();
    if answer.status != 0 || addresses.is_empty() {
        return Ok(false);
    }
    let edge = client().resolve_to_addrs(host, &addresses).build()?;
    let response = edge.get(shell.clone()).send().await?;
    Ok(response.status() == StatusCode::OK)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn retries_absent_dns_and_non_ready_edge_before_accepting_ok() {
        let mut attempts = [None, Some(StatusCode::BAD_GATEWAY), Some(StatusCode::OK)].into_iter();
        assert!(
            until_ready(
                Duration::from_secs(1),
                Duration::from_millis(1),
                async || { attempts.next().flatten() == Some(StatusCode::OK) }
            )
            .await
        );
        assert!(attempts.next().is_none());
    }

    #[tokio::test]
    async fn deadline_stops_a_pending_probe() {
        assert!(
            !until_ready(
                Duration::from_millis(10),
                Duration::from_secs(1),
                async || { std::future::pending::<bool>().await }
            )
            .await
        );
    }
}
