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
    collections::HashMap,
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
    pub threads: Vec<SnapshotThread>,
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[serde(untagged)]
pub enum Target {
    Authored {
        anchor: String,
        #[serde(flatten)]
        evidence: Evidence,
    },
    Rendered {
        kind: RenderedKind,
        tag: String,
        path: Vec<u16>,
        #[serde(
            default,
            deserialize_with = "deserialize_range_context",
            skip_serializing_if = "Option::is_none"
        )]
        context: Option<RangeContext>,
        #[serde(flatten)]
        evidence: Evidence,
    },
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RenderedKind {
    Element,
    Range,
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RangeContext {
    before: String,
    after: String,
}

fn deserialize_range_context<'de, D>(
    deserializer: D,
) -> std::result::Result<Option<RangeContext>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    RangeContext::deserialize(deserializer).map(Some)
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
pub struct Evidence {
    pub label: String,
    pub quote: String,
    pub before: String,
    pub after: String,
    pub truncated: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub incomplete: bool,
}

impl Target {
    fn validate(&self) -> Result<()> {
        let evidence = match self {
            Self::Authored { anchor, evidence }
                if !anchor.is_empty() && anchor.chars().count() <= 256 =>
            {
                evidence
            }
            Self::Rendered {
                kind,
                tag,
                path,
                context,
                evidence,
            } if (1..=64).contains(&tag.len())
                && tag.as_bytes()[0].is_ascii_alphabetic()
                && tag.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
                && (1..=32).contains(&path.len())
                && !path.contains(&0)
                && (*kind != RenderedKind::Range || !evidence.quote.trim().is_empty())
                && context.as_ref().is_none_or(|context| {
                    *kind == RenderedKind::Range
                        && (!context.before.is_empty() || !context.after.is_empty())
                        && context.before.chars().count() <= 256
                        && context.after.chars().count() <= 256
                }) =>
            {
                evidence
            }
            _ => return Err(StoreError::Invalid),
        };
        if evidence.label.chars().count() > 256
            || evidence.quote.chars().count() > 2000
            || evidence.before.chars().count() > 256
            || evidence.after.chars().count() > 256
        {
            return Err(StoreError::Invalid);
        }
        Ok(())
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Attachment {
    pub revision: String,
    pub target: Target,
}

fn valid_revision(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|c| c.is_ascii_hexdigit())
}

fn valid_body(value: &str) -> bool {
    !value.trim().is_empty() && value.chars().count() <= 8192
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
        if self.attempt.trim().is_empty()
            || self.attempt.len() > 128
            || !valid_revision(&self.revision)
            || !valid_body(&self.body)
        {
            return Err(StoreError::Invalid);
        }
        self.target.validate()
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReplyAttempt {
    pub attempt: String,
    pub body: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Reply {
    pub id: String,
    pub body: String,
    pub created_at: String,
}

fn reply_from(row: &SqliteRow) -> Result<Reply> {
    Ok(Reply {
        id: row.try_get("id")?,
        body: row.try_get("body")?,
        created_at: row.try_get("created_at")?,
    })
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Thread {
    pub thread: String,
    pub lifecycle: String,
    pub revision: String,
    pub original_target: Target,
    pub original_revision: String,
    pub current_target: Target,
    pub current_revision: String,
    pub body: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct SnapshotThread {
    #[serde(flatten)]
    thread: Thread,
    replies: Vec<Reply>,
}

fn thread_from(row: &SqliteRow) -> Result<Thread> {
    let original: Target = serde_json::from_str(row.try_get("target")?)?;
    let revision: String = row.try_get("revision")?;
    let replacement: Option<&str> = row.try_get("attachment_target")?;
    Ok(Thread {
        thread: row.try_get("thread")?,
        lifecycle: row.try_get("lifecycle")?,
        original_revision: revision.clone(),
        current_revision: row
            .try_get::<Option<String>, _>("attachment_revision")?
            .unwrap_or_else(|| revision.clone()),
        revision,
        current_target: match replacement {
            Some(json) => serde_json::from_str(json)?,
            None => original.clone(),
        },
        original_target: original,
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
);
CREATE TABLE IF NOT EXISTS replies (
    sequence INTEGER PRIMARY KEY, review TEXT NOT NULL, thread TEXT NOT NULL,
    id TEXT NOT NULL UNIQUE, attempt TEXT NOT NULL, body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    FOREIGN KEY (review, thread) REFERENCES threads(review, thread),
    UNIQUE(review, thread, attempt)
);
CREATE INDEX IF NOT EXISTS replies_in_thread_order ON replies(review, thread, sequence);";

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
        // Pre-Inspect databases keep their original attempt payload untouched.
        let upgraded: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('threads') WHERE name='attachment_revision')"
        ).fetch_one(&mut *tx).await?;
        if !upgraded {
            sqlx::raw_sql(
                "ALTER TABLE threads ADD COLUMN attachment_target TEXT;
                           ALTER TABLE threads ADD COLUMN attachment_revision TEXT;",
            )
            .execute(&mut *tx)
            .await?;
        }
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

    pub async fn reply(
        &self,
        review: &str,
        id: &str,
        input: ReplyAttempt,
    ) -> Result<(Reply, bool)> {
        let attempt = Uuid::parse_str(&input.attempt)
            .map_err(|_| StoreError::Invalid)?
            .to_string();
        if !valid_body(&input.body) {
            return Err(StoreError::Invalid);
        }
        let mut tx = self.0.begin().await?;
        let inserted = sqlx::query(
            "INSERT INTO replies(review,thread,id,attempt,body)
            SELECT review,thread,?,?,? FROM threads WHERE review=? AND thread=?
            ON CONFLICT(review,thread,attempt) DO NOTHING RETURNING id,body,created_at",
        )
        .bind(Uuid::new_v4().to_string())
        .bind(&attempt)
        .bind(&input.body)
        .bind(review)
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?;
        let (reply, added) = if let Some(row) = inserted {
            bump_version(&mut tx, review).await?;
            (reply_from(&row)?, true)
        } else {
            let row = sqlx::query(
                "SELECT id,body,created_at FROM replies WHERE review=? AND thread=? AND attempt=?",
            )
            .bind(review)
            .bind(id)
            .bind(attempt)
            .fetch_one(&mut *tx)
            .await?;
            let previous = reply_from(&row)?;
            if previous.body != input.body {
                return Err(StoreError::Conflict);
            }
            (previous, false)
        };
        tx.commit().await?;
        Ok((reply, added))
    }

    pub async fn attach(&self, review: &str, id: &str, input: Attachment) -> Result<Thread> {
        input.target.validate()?;
        if !valid_revision(&input.revision) {
            return Err(StoreError::Invalid);
        }
        let mut tx = self.0.begin().await?;
        let revision: String = sqlx::query_scalar(
            "SELECT r.revision FROM registrations r JOIN threads t USING (review)
             WHERE r.review=? AND t.thread=?",
        )
        .bind(review)
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;
        if revision != input.revision {
            return Err(StoreError::Stale);
        }
        let row = sqlx::query(
            "UPDATE threads SET attachment_target=?,attachment_revision=?,
             updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
             WHERE review=? AND thread=? RETURNING *",
        )
        .bind(serde_json::to_string(&input.target)?)
        .bind(revision)
        .bind(review)
        .bind(id)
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
        let mut tx = self.0.begin().await?;
        let row = sqlx::query(
            "SELECT t.*,r.path,r.source_status,r.version AS review_version,r.revision AS current_revision
            FROM threads t JOIN registrations r USING (review) WHERE t.review=? AND thread=?",
        )
        .bind(review)
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;
        let thread = thread_from(&row)?;
        let rows = sqlx::query(
            "SELECT id,body,created_at FROM replies WHERE review=? AND thread=? ORDER BY sequence",
        )
        .bind(review)
        .bind(id)
        .fetch_all(&mut *tx)
        .await?;
        let replies = rows.iter().map(reply_from).collect::<Result<Vec<_>>>()?;
        tx.commit().await?;
        let path: Vec<u8> = row.try_get("path")?;
        Ok(json!({
            "schema_version":1,"review":review,"thread":id,"lifecycle":thread.lifecycle,
            "quoted_content":{"body":thread.body,"replies":replies},"original_target":thread.original_target,
            "original_revision":thread.original_revision,"attachment_revision":thread.current_revision,
            "current_target":thread.current_target,"review_version":row.try_get::<i64,_>("review_version")?,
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
        .fetch_all(&mut *conn)
        .await?;
    let reply_rows = sqlx::query(
        "SELECT thread,id,body,created_at FROM replies WHERE review=? ORDER BY thread,sequence",
    )
    .bind(id)
    .fetch_all(conn)
    .await?;
    let mut replies = HashMap::<String, Vec<Reply>>::new();
    for row in &reply_rows {
        replies
            .entry(row.try_get("thread")?)
            .or_default()
            .push(reply_from(row)?);
    }
    let threads = rows
        .iter()
        .map(|row| {
            let thread = thread_from(row)?;
            Ok(SnapshotThread {
                replies: replies.remove(&thread.thread).unwrap_or_default(),
                thread,
            })
        })
        .collect::<Result<_>>()?;
    Ok(Review {
        preview: format!("/preview/{artifact}/{revision}"),
        artifact,
        review: id.to_owned(),
        revision,
        source_status: row.try_get("source_status")?,
        version: row.try_get("version")?,
        threads,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounds_rendered_targets_and_rejects_mixed_shapes() {
        fn valid(json: Value) -> bool {
            serde_json::from_value::<Target>(json).is_ok_and(|target| target.validate().is_ok())
        }
        let element = json!({"kind":"element","tag":"rect","path":[1,65535],
            "label":"🦀".repeat(256),"quote":"","before":"","after":"","truncated":false});
        assert!(valid(element.clone()));
        for (key, field) in [
            ("kind", json!("unknown")),
            ("kind", json!("range")),
            ("anchor", json!("a")),
            ("path", json!([])),
            ("path", json!([65536])),
            ("path", json!([0])),
            ("path", json!(vec![1; 33])),
            ("path", json!([1.5])),
            ("tag", json!("a b")),
            ("label", json!("🦀".repeat(257))),
            ("quote", json!("a".repeat(2001))),
            ("after", json!("a".repeat(257))),
            ("before", json!("a".repeat(257))),
            ("context", json!({"before":"Heading","after":""})),
        ] {
            let mut bad = element.clone();
            bad[key] = field;
            assert!(!valid(bad), "{key}");
        }
        let mut range = element;
        range["kind"] = json!("range");
        range["quote"] = json!("Release complete");
        assert!(valid(range.clone()));
        range["context"] = json!({"before":"Heading","after":""});
        assert!(valid(range.clone()));
        for context in [
            json!(null),
            json!({"before":"","after":""}),
            json!({"before":"a".repeat(257),"after":""}),
            json!({"before":"Heading","after":"","extra":true}),
        ] {
            range["context"] = context;
            assert!(!valid(range.clone()));
        }
    }

    #[tokio::test]
    async fn migrate_anchor_only_database_and_replay_original_attempt() {
        use sqlx::Connection;
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path().join("private");
        DirBuilder::new().mode(0o700).create(&directory).unwrap();
        let path = directory.join("reviews.sqlite3");
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&path)
            .unwrap();
        drop(file);
        let mut conn = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(&path))
            .await
            .unwrap();
        sqlx::raw_sql(SCHEMA).execute(&mut conn).await.unwrap();
        let revision = "a".repeat(64);
        sqlx::query(
            "INSERT INTO registrations(artifact,review,path,revision) VALUES('a','r',X'2F',?)",
        )
        .bind(&revision)
        .execute(&mut conn)
        .await
        .unwrap();
        let target = json!({"anchor":"old","label":"Old","quote":"Old","before":"","after":"","truncated":false});
        sqlx::query("INSERT INTO threads(review,thread,attempt,revision,target,body) VALUES('r','t','existing',?,?,'body')")
            .bind(&revision).bind(target.to_string()).execute(&mut conn).await.unwrap();
        conn.close().await.unwrap();
        let store = Store::open_directory(&directory).await.unwrap();
        let retried = store
            .create(
                "r",
                serde_json::from_value(json!({"revision":revision,"target":target,
            "body":"body","attempt":"existing"}))
                .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(retried.thread, "t");
        assert_eq!(
            serde_json::to_value(retried.current_target).unwrap(),
            target
        );
        assert_eq!(store.snapshot("r").await.unwrap().version, 1);
    }
}
