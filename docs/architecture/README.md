# Scena architecture

We’re starting with a Rust application that serves a browser review UI and previews ordinary HTML. The author’s coding agent edits the artifact in a repo or a temporary folder. The same review service can run locally, share one review through a tunnel, or store published artifacts on a team server.

```text
Author and agent
  | edits index.html      | opens review or reads a thread
  v                       v
Workspace ------------> Rust review service <----> SQLite
            file watch       |                       threads
                             |
                   +---------+----------+
                   |                    |
              React review UI     sandboxed preview
                   |                    |
                   +---- message bridge-+
```

## Stack

| Part | Choice | Why |
| --- | --- | --- |
| CLI | Clap and Serde | One binary can expose commands such as `scena open` and `scena threads show --json`. The skill can use stable JSON responses. |
| HTTP server | Axum and Tokio | Serve the SPA, preview, JSON API, and revision events in one process. The CLI and browser use the same review operations. |
| Review UI | React, TypeScript, Vite, and CSS | The SPA owns navigation, the composer, and review state. Vite builds static assets for the Rust release to serve. |
| Persistence | SQLite and SQLx | Store threads and review metadata locally and apply schema migrations. The first single-node team instance can use the same database engine. |
| Changes | Notify, a short debounce, and SSE | Watch the directory to catch file replacement on save. Tell open reviews about the new revision and let them fetch the current state. |
| Preview response | HTML rewriting with `lol_html` | Add the browser bridge to the response while preserving the original artifact bytes on disk. |

The local artifact is one self-contained `index.html` with CSS and optional JavaScript. The runtime contract is web output. Authoring tools can produce that output as long as the result runs on its own. [Authoring contract](../product/ARTIFACT_AUTHORING.md)

## Preview and revision

Rust serves the accepted revision at a preview URL. The SPA loads it in an iframe with scripts allowed and an opaque origin. The response also applies a restrictive content policy, including the sandbox on direct navigation. The browser renders the page and executes its JavaScript in that document.

The bridge runs inside the preview and sends selection and focus messages. The SPA checks the frame, preview generation, and message shape. It owns the composer and performs authenticated API calls after the user acts. Treat everything the artifact sends as display or selection data. Keep review credentials and comment bodies in the outer app.

The file watcher reads a new snapshot and compares its bytes with the current revision. SSE signals a change. The SPA refreshes state on connect or reconnect, and reloads the iframe when the artifact revision changes. It keeps the composer and its draft mounted. A conditional HTTP read can refresh the same state when a proxy or tunnel cannot carry SSE.

## Comment anchors

An artifact ID identifies the editable artifact or published artifact record. A review ID identifies the conversation about it. A revision identifies the accepted bytes. The local app keeps a registry that can reopen the same review after a restart. A copied HTML file can open as a new artifact with its own review.

Store the original target with the thread so we can always show what the reviewer saw. A target has a review ID, artifact ID, observed revision, kind, short label or quote, and a source hint where available. Its selector evidence depends on the kind.

| Kind | Evidence to capture |
| --- | --- |
| Element with an authored anchor | The stable anchor ID and a bounded context snapshot. Scope the ID to the artifact. Require uniqueness. Preserve the ID for the same target through edits, and retire it when that target goes away. |
| Element picked in Inspect | A DOM locator plus corroborating evidence such as the role, name, text, or containing section. Use the locator as a hint across revisions. |
| Text range | The selected quote, nearby prefix and suffix, and the containing element or section. Positions can speed up a lookup within a known revision. |

Resolve against the new revision when the preview reloads. A unique authored ID is the strongest hint, backed by the rule that authors and agents keep its meaning. For generic elements and text, only attach to a unique, supported match. Duplicate matches or conflicting context leave the thread visible with its original target and a status that asks for review. A target hidden by current interactive state can remain available when the user opens that part of the artifact. A missing target keeps its thread and context. The POC verified exact-ID moves and deletion. Generic target matching and text ranges are implementation work. [Inspect UX](../product/REVIEW_UI.md) · [W3C selectors](https://www.w3.org/TR/annotation-model/#selectors)

When a submit arrives from an older preview revision, keep the draft and ask the author to select the target in the current version. For agent lookup, return the thread, the original target and revision, the current target status, and enough source context to find it. Use an artifact-relative path where known. A runtime element can have useful visible context even when we have no precise source location.

## Deployment

| Mode | What runs | Where the review lives |
| --- | --- | --- |
| **Local** | The author starts Scena on their computer and opens the review in a browser. File saves drive preview updates. | Editable files in the workspace. Threads and review metadata in local app data. |
| **Peer link** | The same process adds a guest listener for a specific review. A tunnel forwards that listener. A revocable invite grants view and comment access while the author’s instance runs. The owner session and CLI stay on the private interface. | The author’s machine remains responsible for the review and its comments. |
| **Team instance** | One server runs behind HTTPS with workspace accounts and roles. The CLI explicitly publishes an immutable artifact revision. The team instance keeps serving it with the author offline. | The author keeps the editable source. The team instance owns the published revisions and shared threads. Start with SQLite and a persistent file volume. |

Treat a review as having one server responsible for its state. The same preview, revision, and thread operations carry across the modes. Add a dedicated content origin for remote artifacts before serving arbitrary executable uploads.

## Evidence and open work

The Rust POC demonstrated live file updates, draft preservation, comment storage, agent-readable JSON, moved and removed explicit anchors, and offline copies. Port forwarding let a reviewer reach that prototype from another device. The [authoring POCs](../../poc-ui/README.md) exercised direct HTML and generated HTML against the same preview.

The next slice should exercise the installed skill and CLI with a real coding agent. The review release also needs general element and text picking, including Safari touch behavior. Invite redemption, remote publishing, and team permissions belong to the later milestones. [Roadmap](../product/ROADMAP.md)

See the [accepted decisions](adr/README.md) and the [local release design](../delivery/local-review/DESIGN.md) for the implementation baseline.
