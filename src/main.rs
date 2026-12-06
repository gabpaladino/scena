mod owner;
mod portable;
mod service;
mod sources;
mod store;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use std::os::unix::ffi::{OsStrExt, OsStringExt};
use std::{
    io::Write,
    path::PathBuf,
    process::{Command, Stdio},
};

#[derive(Parser)]
#[command(version, about = "Browse portable HTML in a private local review")]
struct Cli {
    #[command(subcommand)]
    command: Operation,
}

#[derive(Subcommand)]
enum Operation {
    Open {
        #[arg(required_unless_present = "review", conflicts_with = "review")]
        file_or_folder: Option<PathBuf>,
        #[arg(long)]
        review: Option<uuid::Uuid>,
        #[arg(long)]
        no_browser: bool,
    },
    Threads {
        #[command(subcommand)]
        command: ThreadCommand,
    },
    Serve,
    Stop,
}

#[derive(Subcommand)]
enum ThreadCommand {
    Show {
        reference: String,
        #[arg(long)]
        json: bool,
    },
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<()> {
    let command = Cli::parse().command;
    let profile = owner::profile()?;
    match command {
        Operation::Serve => {
            let detached = std::env::var_os("SCENA_DETACH").is_some();
            if detached {
                rustix::process::setsid()?;
            }
            service::serve(&profile, detached).await?
        }
        Operation::Threads {
            command: ThreadCommand::Show { reference, json: _ },
        } => {
            let (review, thread) = reference
                .split_once('/')
                .context("expected <review>/<thread>")?;
            let review = uuid::Uuid::parse_str(review).context("invalid review ID")?;
            let thread = uuid::Uuid::parse_str(thread).context("invalid thread ID")?;
            let owner = owner::start(&profile).await?;
            println!(
                "{}",
                owner
                    .operation(&format!("threads/{review}/{thread}"), b"")
                    .await?
            );
        }
        Operation::Stop => owner::stop(&profile).await?,
        Operation::Open {
            file_or_folder,
            review,
            no_browser,
        } => {
            let owner = owner::start(&profile).await?;
            let body = if let Some(id) = review {
                owner.operation(&format!("reviews/{id}"), b"").await?
            } else {
                let path = std::path::absolute(file_or_folder.context("missing source path")?)?;
                owner
                    .operation("register", path.as_os_str().as_bytes())
                    .await?
            };
            #[derive(serde::Deserialize)]
            struct Registration {
                review: String,
                launcher: Vec<u8>,
                source: String,
            }
            let review: Registration = serde_json::from_str(&body)?;
            let id = uuid::Uuid::parse_str(&review.review)?;
            let handoff = PathBuf::from(std::ffi::OsString::from_vec(review.launcher));
            let browser_url = url::Url::from_file_path(&handoff)
                .map_err(|_| anyhow::anyhow!("invalid browser handoff path"))?;
            let mut display = String::new();
            for ch in review.source.chars() {
                if ch.is_control() {
                    display.extend(ch.escape_default());
                } else {
                    display.push(ch);
                }
            }
            println!("Review {id}\n{browser_url}\nSource {display}");
            std::io::stdout().flush()?;
            if !no_browser && std::env::var_os("SCENA_NO_BROWSER").is_none() {
                let result = Command::new("xdg-open")
                    .arg(&handoff)
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn();
                if let Err(error) = result {
                    eprintln!("Browser launch failed: {error}");
                }
            }
        }
    }
    Ok(())
}
