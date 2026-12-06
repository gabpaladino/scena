# Phase 01 — Persist reviews and complete the authored-anchor loop

Status: see P1 in [BOARD.json](../BOARD.json).

## Outcome

The browser created, revealed, resolved, and reopened the Cutover thread while Replicate stayed active in the same preview. SQLite preserved the review and original context after owner restart and source loss. The CLI reused the stored review by ID and preserved native Linux path bytes. Replacement saves, SSE recovery, and idempotent retries passed through the production paths.

All five reviewed sensors passed, including one Rust unit test and 15 integration tests. `cargo build --locked`, `node tests/bridge.mjs`, and `python3 tests/browser_smoke.py` exited 0. The browser run used Chromium and ChromeDriver 152.0.7977.82 with the proposal and disposable HTML fixtures. It exercised the document-bound reload timeout, draft recovery, keyboard and touch selection, and private launcher recovery.

The last judge findings were checked in the shipped snapshot. The scaled-ink case omits uncertain text. Bidirectional overrides produce incomplete evidence and require review. The numbered-controls fixture confirms the private startup toggle leaves the authored action state alone and still captures supported decimal labels. P4 owns richer presentation and general selection.

## Recovery checks

The last judge found five concrete cases. Keep the same gate and cover them before sealing.

- Verify Browse and owner writes on the same review after a full restart and source loss. Keep the handoff private. If the original launcher cannot reconnect on its own, it must tell the reviewer to run `scena open <original path> --no-browser` again, and the printed replacement must work. The CLI must continue to print a usable local owner entry without passing a write credential in process arguments.
- Capture only visible evidence. Exclude unreachable offscreen content, preserve visible generated labels on authored controls, and exercise the case where changes to that label make an old attachment uncertain.
- Notify an already-open shell whenever an owner reconciliation accepts new bytes or changes source availability, including updates that the directory watcher did not observe.
- Reject invalid new registrations without leaking their directory watch or disrupting another valid registration in the same directory.

## Recovery checks after iteration 8

- Keep the launcher in persistent owner-private storage. Generate its recovery command from the stored source path. Verify restart after the runtime directory is absent and after the original alias is gone.
- Keep masked source text out of saved evidence. For geometry the browser bridge cannot establish safely, omit uncertain text and make the evidence incomplete. Add a transformed clipping case. Do not reconstruct plaintext hidden by browser presentation.
- Keep unchanged, supported targets attached. Treat unsupported generated CSS forms as incomplete evidence until covered. Test unchanged and changed decimal labels here. Extend richer generated styles under P4. Do not treat matching empty evidence as a match.
- Let keyboard users reach offscreen authored anchors that can be scrolled into view. Verify the target becomes visible and the artifact's action stays unchanged after navigation.

The existing browser, repository and judge gates still apply. This phase ships authored anchors for the installed walkthrough. P4 extends general matching and supports the richer presentation cases on a second artifact.

## Recovery after iteration 16

Make the owner's recovery command identify the persisted review explicitly. For example, `scena open --review <review-id> --no-browser` can recover the same private launcher without reading or inferring the old path. Keep normal file and folder open behavior. Exercise replacement of a file with an empty directory and with a directory containing another artifact. The earlier path-based default remains a separate normal open operation. Keep all existing phase acceptance checks.

For optional automatically captured evidence, support a positive, bounded set of browser-observable presentation conditions. A layout rectangle alone does not qualify. Omit text in presentation with unresolved 3D transforms, backface behavior or other uncertain paint. Mark incomplete evidence before it reaches the shell and keep automatic attachment conservative. A textual generated pseudo-element with a boxless layout must either be captured safely or be reported as incomplete. Keep the supported authored-anchor and decimal counter browser cases passing. If a reviewer needs evidence the bridge cannot establish, let them supply a bounded label or quote explicitly from the shell, without preloading uncertain source text. Rich artifacts remain browsable with normal controls.

## Recovery after iteration 20

Keep source reads bounded even when a file changes type during replacement. Verify the file descriptor before reading any bytes. Exercise a non-regular replacement and verify that a subsequent regular save still refreshes the review.

Opaque rendering needs incomplete evidence when it could conceal text. Cover filter paint outside an element box and closed shadow content, including declarative shadow roots. Conservatively omit the evidence if the bridge cannot establish its composition. Preserve the manual label fallback and ordinary authored-anchor attachment checks.

## Recovery after iteration 28

Evidence requests must leave authored subtrees untouched. In particular, a generated-label measurement must avoid inserting or removing temporary nodes in the live control, so artifact mutation handlers cannot change the active step. Keep read-only supported evidence and the explicit reviewer label fallback for generated paint that cannot be established. Browser coverage must verify both authored control state and the absence of child-list mutations during pick, reveal and lookup.

Account for active Web Animations and unbounded list marker paint before sending automatic evidence. If their composition cannot be established, omit the uncertain text and keep the evidence incomplete. Preserve the existing checks for straightforward visible labels, ordinary unchanged attachment, and explicit reviewer context. Keep all existing sensors and judge checks.

## Recovery after iteration 32

Keep readiness and highlight setup invisible to authored startup observers. Use shell-owned overlays where possible. If preview instrumentation needs bridge-owned nodes, prepare them before author scripts can observe the document and keep the authored body as the last child. Add a browser fixture with a startup observer and body selector.

A visible fragment can escape a static overflow wrapper if the actual positioning context lives outside it. Include that geometry when capturing authored labels, or report incomplete evidence. When italic or other overhanging text cannot be bounded safely, omit affected evidence and keep the reviewer-label fallback. Preserve all earlier browser and repository checks.

## Goal & scope

The reviewer can comment on **2. Cut over** while **1. Replicate** stays active. A fresh CLI process can read that thread by reference. The reviewer can return after a save or owner restart, compare the target with the original evidence, and resolve or reopen the thread.

**In scope**

- Persist registrations, accepted HTML, reviews, original target evidence, comment attempts, and thread lifecycle. Preserve native Linux path bytes through registration, storage, and watching.
- Watch replacement saves and recover review state after disconnects, invalid saves, and source loss.
- Ship authored-anchor picking, a trusted composer, thread reveal, and review-scoped lookup. Bind preview readiness and selection messages to the current frame document.

**Explicitly out**

- P2 owns Linux packaging, skill installation, editable starters, and embedded favicon support. P3 owns the authenticated Codex walkthrough.
- P4 owns unmarked element picking, text ranges, target refinement, and manual reattachment.
- P5 and P6 own full responsive Linen coverage, mobile status wrapping, the device fixtures, and physical Safari acceptance.
- Source relinking, guest access, replies, remote listeners, and publication remain outside the local thread workflow.

## Port from / change

- `src/main.rs:44` and `src/owner.rs:104` send a UTF-8 registration body. Extend the verified owner connection for native paths and thread lookup.
- `src/service.rs:32` keeps registrations and preview HTML in memory. Keep the host, origin, bearer, and preview checks around the new storage-backed routes. Reuse the validator and bridge insertion offset from `src/portable.rs:196`.
- `src/preview-bridge.html:3`, `web/src/bridge.js:6`, and `web/src/main.tsx:13` implement the current readiness exchange. The timer starts when React mounts the effect. An in-frame reload can reuse both the window and generation.
- `poc/proposal.html:14` marks buttons with a bare `data-scena-anchor` and identifies each by its HTML ID. Use a temporary copy in tests. Extend the process harness in `tests/runtime.rs:19` and the Chromium harness in `tests/browser_smoke.py:23`.
- Apply LR-03 through LR-08 to the authored-anchor slice. Follow the [requirements](../../../docs/delivery/local-review/REQUIREMENTS.md), [review state and updates design](../../../docs/delivery/local-review/DESIGN.md), and [Linen shell contract](../DESIGN.md).
- Use the accepted [runtime](../../../docs/architecture/adr/0002-rust-and-web-stack.md), [preview](../../../docs/architecture/adr/0003-isolated-preview.md), and [identity](../../../docs/architecture/adr/0004-review-identity-and-anchors.md) decisions. The [gap review](../../../docs/researches/architecture-review.md) identifies the POC's click-to-reveal and unscoped storage failures.

## Approach

1. Open a private, persistent SQLite store through SQLx before publishing owner discovery. Honor the disposable profile override. Keep the default database across runtime-directory cleanup. Store canonical Linux path bytes as a unique registration key. Send them losslessly over the owner connection and derive a readable display path separately.
2. Register or reuse an artifact and its review in a transaction. Give each an independent ID. Store validated source bytes under the artifact and their digest. Inject the bridge only into the served preview. Restore the accepted revision, review state version, and source status on startup, including when the source is missing.
3. Route browser and CLI operations through the same review-scoped store. Persist thread ID, lifecycle, timestamps, body, observed revision, and immutable original evidence. Implement `scena threads show <review>/<thread> --json` with a schema version, both IDs, lifecycle, quoted content, original target, current target status, and owner-only source hints. Report unavailable target evidence honestly when no current observation exists.
4. Give the trusted shell review-scoped write authority. Keep the owner bearer and filesystem path out of the frame. Require a deliberate shell action for create, resolve, and reopen. Check review membership on each operation. Within one transaction, check for an accepted identical attempt before checking the observed revision. Reject conflicting reuse. For a fresh attempt, validate the revision and commit the thread, attempt, and review version together.
5. Watch the registered parent directory with Notify. Restore watches on startup, debounce events for the native source path, and serialize acceptance per artifact. Validate a candidate before replacing the accepted revision. On duplicate bytes, keep the revision. On read or validation failure, retain the accepted preview and threads, report source status, and recover on the next valid save.
6. Publish review-scoped SSE updates after commit. Fetch an authoritative snapshot on connect and reconnect, covering changes during subscription setup. Apply snapshots in version order. Update thread and source status in place. Replace the iframe only when accepted bytes change or the reviewer requests recovery.
7. Establish a fresh readiness exchange for each full document load, including artifact-initiated reloads. Expire the previous document's messages and arm a new timeout. Accept only bounded messages matching the current frame, document, and expected shape. Preserve hash navigation within a document. Show Reload and Close when the current document stops responding.
8. Enable Inspect for visible authored anchors. Capture the pick before the control acts. Keep a bounded snapshot of the visible label and context with the ID and revision. Apply the limits in [CONTEXT.md](../CONTEXT.md), indicate truncation, and exclude hidden content and form values. On reveal, scroll and outline a unique, context-consistent match. Preserve original evidence when the target is missing, hidden, or ambiguous.
9. Keep the composer and thread panel in the Linen shell. Preserve the body on a failed write or revision change. Retry an uncertain submission with its original attempt and payload. When a fresh submission is stale, keep the text and request a new pick before resubmission. Give the reviewer a copyable review/thread reference and controls to resolve and reopen.

## Risks & mitigations

- A replacement save can invalidate a file watch or finish validating out of order. Watch the directory and verify the final accepted bytes after a burst of saves.
- A lost response can make a committed write look stale. Replay the original attempt after advancing the revision and verify the same thread ID and count.
- A thread refresh can reset interactive controls if the iframe key includes the review state version. Key frame replacement to the accepted preview and explicit reload. Check the same live document across thread updates.

## Tests & parity gate

Run from the repository root during implementation. Use temporary sources and an isolated Scena profile.

1. Exercise the executable against real SQLite. Open equal-byte files with the same basename in different directories, reopen the first path, then open a copy. Verify independent reviews, stable reopen IDs, and rejection of cross-review reads and mutations. Reject writes without valid authority. Resolve and reopen through the service and verify the CLI output after restart.
2. Open valid UTF-8 HTML under a non-UTF-8 directory name. Restart, atomically replace the source, and verify the new revision and useful display path through the owner protocol. Move or delete the source and verify that the accepted bytes and original thread remain readable after restart.
3. Cover duplicate saves, invalid replacements, recovery, and SSE disconnect during an update. Verify that reconnect retrieves the latest state. Race identical submissions, simulate a lost response, and retry after a revision change. Expect one thread. Reject a new stale attempt without creating a row.
4. Extend and run `python3 tests/browser_smoke.py` with the built debug binary, Chromium, and matching ChromeDriver. Use Browse to switch steps and return to Replicate. Pick Cutover, submit, reveal, resolve, and reopen. Assert the highlight, pressed states, visible step, and frame identity across thread-only updates. Exercise a failed submit and an atomic save with an open draft. Verify the retained text, fresh pick, and successful retry.
5. In Chromium, start from Ready, trigger a full in-frame reload whose new document stays silent, and wait for the actual timeout. Verify recovery through Reload and Close. Exercise a same-document hash change separately. Check that messages from a superseded document cannot mark the new one ready or supply a target.
6. Run the full repository gate in order. Install with `npm --prefix web ci`, then run `npm --prefix web run typecheck`, `npm --prefix web run build`, `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings`, and `cargo test --locked`. Build the debug executable before the browser run. At sealing, record actual commands, fixtures, browser version, and results in Outcome.

## Acceptance checklist

- [x] The browser creates, reveals, resolves, and reopens an authored-anchor thread without activating its control.
- [x] Owner-only writes, review isolation, copy identity, restart recovery, and versioned CLI lookup pass through production paths.
- [x] Native path bytes survive open, restart, and replacement. Source loss preserves the accepted preview and original evidence.
- [x] Replacement, reconnect, failure recovery, retry deduplication, and stale-draft cases pass.
- [x] Chromium demonstrates document-bound readiness, timeout recovery, working hash navigation, and stable controls across thread updates.
- [x] The full verification bar and browser cases pass. Outcome records the evidence.
- [x] At sealing, compact P1, record carry-forward facts, and commit locally under the standing overrides.
