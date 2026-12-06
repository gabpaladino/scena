# ADR 0002 — One Rust binary with a React review UI

**Status** Accepted

## Context

The same application should open a browser locally, give a coding agent structured thread data, and later handle shared reviews. A simple install matters for the first release.

## Decision

Use one Rust binary with Clap for its CLI, Axum on Tokio for HTTP, and Serde for structured input and output. The CLI and browser use the same review operations. Use React, TypeScript, Vite, and CSS for the review UI. Serve its compiled static files from the Rust release.

Keep threads and review metadata in SQLite through SQLx. Watch the workspace directory with Notify, debounce related saves, and send revision updates over SSE. A read endpoint exposes current state so the browser can recover after reconnecting and a later tunnel can use conditional polling.

## Consequences

The runtime is the binary plus local state. Node runs during the UI build. SQLite starts with one writable database on a local volume. The HTTP contract can outlive choices about agent discovery, packaging, and multi-instance storage. MCP can wrap the CLI’s review operations when a use case calls for it.
