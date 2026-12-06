# Scena roadmap

The first release should make one review work from start to finish. An author asks their coding agent for a technical proposal, opens it, leaves a comment, and asks the agent to address it. From there, we can bring a peer into the same review and give teams a place to keep reviews online. [Product vision](vision.md)

## 1. Review a proposal locally

Ship one Rust binary that runs the CLI and serves the React review UI. Start with two editable HTML starters. Use the interactive starter for the first end-to-end example, then run the same workflow on an artifact the agent wrote without Scena anchors. [Starter and skill design](artifact-authoring.md)

1. The Scena skill copies a starter into a repo or a temporary folder. The author’s agent edits an ordinary `index.html` with CSS and optional JavaScript.
2. Scena opens the artifact in a sandboxed browser preview. Start by attaching comments to marked elements. Add Inspect to select ordinary rendered elements and text ranges for the local release. SQLite keeps threads across restarts.
3. The author asks the agent to address the thread. The CLI returns the comment, the displayed revision, the anchor, and a source hint.
4. The agent edits the file. The preview updates and leaves the comment panel and any draft in place. A target that moves can keep its thread when its identity carries across the change. An ambiguous or removed target leaves the thread visible with its original context.

This milestone is ready when an author completes that loop on a real proposal using their usual agent, can comment on an unmarked element and a passage, and can copy the resulting HTML and use its main interaction offline. [Review interface](review-ui.md) · [Architecture](../architecture/readme.md)

The local review run is complete. The [implementation record](../delivery/local-review/implementation.md) covers the installed loop and general Inspect. The [architecture tour comments](../delivery/local-review/implementation.md#architecture-tour-comments) record the operator’s feedback.

## 2. Share one review by link

Give the author a revocable invite for a single review. A peer opens the link in their browser, sees the current preview, and can comment. A tunnel forwards a guest listener. The author keeps a private interface for the CLI and sharing controls. Both use the review data on the author’s machine.

This milestone is ready when a peer can comment, see the agent’s next edit, and reopen their thread. The author can revoke the invite. A browser can keep checking for updates over HTTP when the tunnel cannot carry an event stream.

Verify that comments refresh when the HTML stays the same. Test reconnect and conditional polling, invite redemption over HTTPS, and revocation of active sessions and streams. Guest responses must omit the author’s local paths.

## 3. Publish to a team instance

Let a team run the same review service with accounts, workspace roles, and persistent storage. The author publishes an immutable revision from their workspace. The team instance owns the published revisions and shared threads for that review. Start with SQLite and a local volume on one server.

This milestone is ready when peers can open the review and comment with the author offline. The author can publish a new revision to the same review, and the team can export the artifact files.

Decide whether publishing an existing local review imports its threads and original target references. Define access roles, storage quotas, and backup and restore for the database and snapshots.

## Later candidates

A richer library of starters, multi-file artifact bundles, and optional MCP tools can follow real authoring needs. We can also explore mentioning the agent from a review and decide which people can do that. SSO and managed hosting depend on how teams choose to run Scena.
