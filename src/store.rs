use crate::portable::Document;
use anyhow::ensure;
use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::{
    Row, SqliteConnection, SqlitePool,
    sqlite::{SqliteConnectOptions, SqlitePoolOptions, SqliteRow},
};
use std::{
    ffi::OsString,
    fmt,
    fs::{DirBuilder, OpenOptions},
    os::unix::{
        ffi::{OsStrExt, OsStringExt},
        fs::{DirBuilderExt, MetadataExt, OpenOptionsExt},
    },
    path::{Path, PathBuf},
};
use uuid::Uuid;

pub struct Store(SqlitePool);

#[derive(Debug)]
pub enum StoreError {
    NotFound,
    Stale,
    Conflict,
    Invalid,
    Storage(sqlx::Error),
    Data(serde_json::Error),
}
impl fmt::Display for StoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotFound => f.write_str("review or thread not found"),
            Self::Stale => f.write_str("revision changed; select a target again"),
            Self::Conflict => f.write_str("attempt already accepted with different content"),
            Self::Invalid => f.write_str("invalid thread content"),
            Self::Storage(err) => write!(f, "database error: {err}"),
            Self::Data(err) => write!(f, "invalid stored evidence: {err}"),
        }
    }
}
impl std::error::Error for StoreError {}
impl From<sqlx::Error> for StoreError {
    fn from(err: sqlx::Error) -> Self {
        match err {
            sqlx::Error::RowNotFound => Self::NotFound,
            err => Self::Storage(err),
        }
    }
}
impl From<serde_json::Error> for StoreError {
    fn from(err: serde_json::Error) -> Self {
        Self::Data(err)
    }
}
impl IntoResponse for StoreError {
    fn into_response(self) -> Response {
        let code = match self {
            Self::NotFound => StatusCode::NOT_FOUND,
            Self::Stale => StatusCode::CONFLICT,
            Self::Conflict => StatusCode::UNPROCESSABLE_ENTITY,
            Self::Invalid => StatusCode::BAD_REQUEST,
            Self::Storage(_) | Self::Data(_) => {
                return StatusCode::INTERNAL_SERVER_ERROR.into_response();
            }
        };
        (code, self.to_string()).into_response()
    }
}

type Result<T> = std::result::Result<T, StoreError>;

#[derive(Serialize, Deserialize, Clone)]
pub struct Review {
    pub artifact: String,
    pub review: String,
    pub revision: String,
    pub version: i64,
    pub source_status: String,
    pub preview: String,
    pub threads: Vec<Thread>,
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Target {
    pub anchor: String,
    pub label: String,
    pub quote: String,
    pub before: String,
    pub after: String,
    pub truncated: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub incomplete: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Attempt {
    pub attempt: String,
    pub revision: String,
    pub body: String,
    pub target: Target,
}

impl Attempt {
    fn validate(&self) -> Result<()> {
        let target = &self.target;
        if self.attempt.trim().is_empty()
            || self.attempt.len() > 128
            || self.revision.len() != 64
            || !self.revision.bytes().all(|c| c.is_ascii_hexdigit())
            || self.body.trim().is_empty()
            || self.body.chars().count() > 8192
            || target.anchor.is_empty()
            || target.anchor.chars().count() > 256
            || target.label.chars().count() > 256
            || target.quote.chars().count() > 2000
            || target.before.chars().count() > 256
            || target.after.chars().count() > 256
        {
            return Err(StoreError::Invalid);
        }
        Ok(())
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Thread {
    pub thread: String,
    pub lifecycle: String,
    pub revision: String,
    pub original_target: Target,
    pub body: String,
    pub created_at: String,
    pub updated_at: String,
}

fn thread_from(row: &SqliteRow) -> Result<Thread> {
    Ok(Thread {
        thread: row.try_get("thread")?,
        lifecycle: row.try_get("lifecycle")?,
        revision: row.try_get("revision")?,
        original_target: serde_json::from_str(row.try_get("target")?)?,
        body: row.try_get("body")?,
        created_at: row.try_get("created_at")?,
        updated_at: row.try_get("updated_at")?,
    })
}

// The review and artifact are one-to-one for the local workflow. Source bytes live
// separately so thread updates and review snapshots never fetch a 5 MiB document.
const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS registrations (
    artifact TEXT PRIMARY KEY, review TEXT NOT NULL UNIQUE, path BLOB NOT NULL UNIQUE,
    revision TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
    source_status TEXT NOT NULL DEFAULT 'available'
);
CREATE TABLE IF NOT EXISTS revisions (
    artifact TEXT NOT NULL REFERENCES registrations(artifact), digest TEXT NOT NULL,
    html BLOB NOT NULL, bridge_offset INTEGER NOT NULL, PRIMARY KEY (artifact, digest)
);
CREATE TABLE IF NOT EXISTS threads (
    review TEXT NOT NULL REFERENCES registrations(review), thread TEXT NOT NULL,
    attempt TEXT NOT NULL, revision TEXT NOT NULL, target TEXT NOT NULL, body TEXT NOT NULL,
    lifecycle TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (review, thread), UNIQUE(review, attempt)
);";

impl Store {
    pub(super) async fn open_directory(directory: &Path) -> anyhow::Result<Self> {
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(directory)?;
        let metadata = directory.symlink_metadata()?;
        ensure!(
            metadata.is_dir()
                && metadata.mode() & 0o077 == 0
                && metadata.uid() == rustix::process::geteuid().as_raw(),
            "review storage requires a private directory"
        );
        let path = directory.join("reviews.sqlite3");
        let database = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .open(&path)?;
        let metadata = database.metadata()?;
        ensure!(
            path.symlink_metadata()?.is_file()
                && metadata.is_file()
                && metadata.nlink() == 1
                && metadata.mode() & 0o077 == 0
                && metadata.uid() == rustix::process::geteuid().as_raw(),
            "review database must be a private, owner-owned regular file"
        );
        let options = SqliteConnectOptions::new()
            .filename(path)
            .foreign_keys(true);
        // A single owner connection serializes read/modify/write transactions.
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await?;
        let mut tx = pool.begin().await?;
        sqlx::raw_sql(SCHEMA).execute(&mut *tx).await?;
        tx.commit().await?;
        Ok(Self(pool))
    }

    pub async fn paths(&self) -> Result<Vec<(String, PathBuf)>> {
        let rows: Vec<(String, Vec<u8>)> = sqlx::query_as("SELECT review,path FROM registrations")
            .fetch_all(&self.0)
            .await?;
        Ok(rows
            .into_iter()
            .map(|(id, bytes)| (id, OsString::from_vec(bytes).into()))
            .collect())
    }

    pub async fn register(&self, doc: Document) -> Result<(String, bool)> {
        let revision = format!("{:x}", Sha256::digest(doc.html.as_bytes()));
        let path = doc.source.as_os_str().as_bytes();
        let mut tx = self.0.begin().await?;
        let changed = sqlx::query(
            "INSERT INTO registrations(artifact,review,path,revision) VALUES(?,?,?,?)
            ON CONFLICT(path) DO UPDATE SET revision=excluded.revision,source_status='available',
            version=version+1 WHERE revision!=excluded.revision OR source_status!='available'",
        )
        .bind(Uuid::new_v4().to_string())
        .bind(Uuid::new_v4().to_string())
        .bind(path)
        .bind(&revision)
        .execute(&mut *tx)
        .await?;
        let (artifact, id): (String, String) =
            sqlx::query_as("SELECT artifact,review FROM registrations WHERE path=?")
                .bind(path)
                .fetch_one(&mut *tx)
                .await?;
        sqlx::query(
            "INSERT INTO revisions VALUES(?,?,?,?) ON CONFLICT(artifact,digest) DO NOTHING",
        )
        .bind(artifact)
        .bind(revision)
        .bind(doc.html.as_bytes())
        .bind(doc.bridge_offset as i64)
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        Ok((id, changed.rows_affected() != 0))
    }

    pub async fn status(&self, review: &str, status: &str) -> Result<bool> {
        let changed = sqlx::query("UPDATE registrations SET source_status=?,version=version+1 WHERE review=? AND source_status!=?")
            .bind(status).bind(review).bind(status).execute(&self.0).await?;
        Ok(changed.rows_affected() != 0)
    }

    pub async fn snapshot(&self, id: &str) -> Result<Review> {
        let mut tx = self.0.begin().await?;
        let review = snapshot_in(&mut tx, id).await?;
        tx.commit().await?;
        Ok(review)
    }

    pub async fn preview(&self, artifact: &str, revision: &str) -> Result<(String, usize)> {
        let (html, offset): (String, i64) = sqlx::query_as(
            "SELECT CAST(html AS TEXT),bridge_offset FROM revisions WHERE artifact=? AND digest=?",
        )
        .bind(artifact)
        .bind(revision)
        .fetch_one(&self.0)
        .await?;
        Ok((html, offset as usize))
    }

    pub async fn create(&self, review: &str, input: Attempt) -> Result<Thread> {
        input.validate()?;
        let mut tx = self.0.begin().await?;
        if let Some(row) = sqlx::query("SELECT * FROM threads WHERE review=? AND attempt=?")
            .bind(review)
            .bind(&input.attempt)
            .fetch_optional(&mut *tx)
            .await?
        {
            let previous = thread_from(&row)?;
            if previous.revision != input.revision
                || previous.body != input.body
                || previous.original_target != input.target
            {
                return Err(StoreError::Conflict);
            }
            tx.commit().await?;
            return Ok(previous);
        }
        let revision: String =
            sqlx::query_scalar("SELECT revision FROM registrations WHERE review=?")
                .bind(review)
                .fetch_one(&mut *tx)
                .await?;
        if revision != input.revision {
            return Err(StoreError::Stale);
        }
        let row = sqlx::query(
            "INSERT INTO threads(review,thread,attempt,revision,target,body)
            VALUES(?,?,?,?,?,?) RETURNING *",
        )
        .bind(review)
        .bind(Uuid::new_v4().to_string())
        .bind(input.attempt)
        .bind(input.revision)
        .bind(serde_json::to_string(&input.target)?)
        .bind(input.body)
        .fetch_one(&mut *tx)
        .await?;
        let thread = thread_from(&row)?;
        bump_version(&mut tx, review).await?;
        tx.commit().await?;
        Ok(thread)
    }

    pub async fn lifecycle(&self, review: &str, id: &str, state: &str) -> Result<Thread> {
        if !matches!(state, "open" | "resolved") {
            return Err(StoreError::Invalid);
        }
        let mut tx = self.0.begin().await?;
        let updated = sqlx::query(
            "UPDATE threads SET lifecycle=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE review=? AND thread=? AND lifecycle!=?",
        )
        .bind(state)
        .bind(review)
        .bind(id)
        .bind(state)
        .execute(&mut *tx)
        .await?;
        if updated.rows_affected() != 0 {
            bump_version(&mut tx, review).await?;
        }
        let row = sqlx::query("SELECT * FROM threads WHERE review=? AND thread=?")
            .bind(review)
            .bind(id)
            .fetch_one(&mut *tx)
            .await?;
        let thread = thread_from(&row)?;
        tx.commit().await?;
        Ok(thread)
    }

    pub async fn lookup(&self, review: &str, id: &str) -> Result<Value> {
        let row = sqlx::query(
            "SELECT t.*,r.path,r.source_status,r.revision AS current_revision
            FROM threads t JOIN registrations r USING (review) WHERE t.review=? AND thread=?",
        )
        .bind(review)
        .bind(id)
        .fetch_one(&self.0)
        .await?;
        let thread = thread_from(&row)?;
        let path: Vec<u8> = row.try_get("path")?;
        Ok(json!({
            "schema_version":1,"review":review,"thread":id,"lifecycle":thread.lifecycle,
            "quoted_content":{"body":thread.body},"original_target":thread.original_target,
            "revision":thread.revision,"created_at":thread.created_at,"updated_at":thread.updated_at,
            "current_target_status":"unavailable","current_revision":row.try_get::<String,_>("current_revision")?,
            "source_status":row.try_get::<String,_>("source_status")?,
            "source_path":String::from_utf8_lossy(&path),"source_path_bytes":path
        }))
    }
}

async fn bump_version(conn: &mut SqliteConnection, review: &str) -> Result<()> {
    sqlx::query("UPDATE registrations SET version=version+1 WHERE review=?")
        .bind(review)
        .execute(conn)
        .await?;
    Ok(())
}

async fn snapshot_in(conn: &mut SqliteConnection, id: &str) -> Result<Review> {
    let row = sqlx::query(
        "SELECT artifact,revision,source_status,version FROM registrations WHERE review=?",
    )
    .bind(id)
    .fetch_one(&mut *conn)
    .await?;
    let artifact: String = row.try_get("artifact")?;
    let revision: String = row.try_get("revision")?;
    let rows = sqlx::query("SELECT * FROM threads WHERE review=? ORDER BY rowid")
        .bind(id)
        .fetch_all(conn)
        .await?;
    Ok(Review {
        preview: format!("/preview/{artifact}/{revision}"),
        artifact,
        review: id.to_owned(),
        revision,
        source_status: row.try_get("source_status")?,
        version: row.try_get("version")?,
        threads: rows.iter().map(thread_from).collect::<Result<_>>()?,
    })
}
