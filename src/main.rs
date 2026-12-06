mod owner;
mod portable;
mod service;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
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
        file_or_folder: PathBuf,
        #[arg(long)]
        no_browser: bool,
    },
    Serve,
    Stop,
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
        Operation::Stop => owner::stop(&profile).await?,
        Operation::Open {
            file_or_folder,
            no_browser,
        } => {
            let source = portable::resolve(&file_or_folder)?;
            let owner = owner::start(&profile).await?;
            let path = source.to_str().context("source path must be UTF-8")?;
            let body = owner.operation("register", path).await?;
            let review: service::Review = serde_json::from_str(&body)?;
            let url = format!("http://{}/reviews/{}", owner.host(), review.review);
            println!("Review {}\n{}\nSource {path}", review.review, url);
            std::io::stdout().flush()?;
            if !no_browser && std::env::var_os("SCENA_NO_BROWSER").is_none() {
                let result = Command::new("xdg-open")
                    .arg(&url)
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
