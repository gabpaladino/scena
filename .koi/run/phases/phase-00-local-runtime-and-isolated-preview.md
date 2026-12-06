# Phase 00 — Complete the local runtime and isolated preview

Status: see P0 in [BOARD.json](../BOARD.json).

## Outcome

Two concurrent opens reused one owner. A copy of the executable served the shell, its assets, and the accepted revision from a temporary directory. The CLI printed the review reference, URL, and resolved source path.

From the repository root, each command exited 0:

| Command | Result |
| --- | --- |
| `npm --prefix web ci` | Installed the locked dependencies |
| `npm --prefix web run typecheck` | Passed |
| `npm --prefix web run build` | Built the shell and assets |
| `cargo fmt --all -- --check` | Passed |
| `cargo clippy --locked --all-targets -- -D warnings` | Passed |
| `cargo test --locked` | All five integration tests passed with loopback access |
| `python3 tests/browser_smoke.py` | Passed with headless Chromium 152.0.7977.82 and ChromeDriver |

The browser smoke ran `target/debug/scena open --no-browser poc/proposal.html` with absolute paths and a disposable profile. In Browse, **2. Cut over** set its pressed state and showed “Route new traffic to the replacement service.” Selecting **1. Replicate** restored its pressed state and showed “Replicate traffic to the new service.”

The frame inherited the emulated dark preference. Opening the preview URL directly showed the instruction to open the review. A fixture that blocked the bridge showed **Preview did not respond** with Reload and Close. Close removed the frame.

The recovery step sealed P0 after the green sensors and recorded Chromium smoke. The last judge still flagged later frame loads, native Linux source paths, and embedded favicons. The board tracks them in P1 and P2. P5 owns the narrow viewport status wrapping check.

## Goal & scope

An author runs `scena open`, exits the terminal, and uses the printed URL to interact with the artifact in Browse. One private owner process serves both the compiled shell and an isolated preview of the accepted HTML.

**In scope**

- Implement `open <file-or-folder>`, foreground `serve`, and owner-only `stop`. Print the review reference and URL even when automatic browser launch is disabled or fails.
- Coordinate process discovery and startup. Keep registrations and accepted revisions available for the owner's process lifetime.
- Embed the Vite output. Validate portable input, enforce preview isolation, and handle bounded bridge messages and visible failures.

**Explicitly out**

- P1 owns SQLite persistence, review recovery after restart or source loss, file watching, SSE, and replacement saves.
- P1 also owns authored-anchor selection, comment submission, thread lookup, resolve/reopen, retry handling, and draft recovery.
- P2 and P3 own Linux install packaging, the Codex skill, editable starters, and the installed-agent walkthrough.
- P4 through P6 own general element and range selection, reattachment, the full Linen toolbar and panels, and device acceptance.
- Multi-file asset serving, guest listeners, tunnels, and team hosting fall outside this slice.

## Port from / change

- `Cargo.toml:1` defines one dependency-free package. `src/main.rs:1` only prints the version. Extend this executable with the CLI, owner service, input loader, and preview response.
- `web/package.json:8` defines the build scripts. `web/vite.config.ts:4` enables React. Keep the entry point in `web/index.html:9` and replace the heading in `web/src/main.tsx:10` with the Browse shell.
- Use `poc/proposal.html:14` as an interaction fixture. Its buttons update the pressed state and switch the visible migration step.
- Follow the [command and preview contracts](../../../docs/delivery/local-review/DESIGN.md), especially lines 18–28 and 45–68. Apply the [Linen contract](../DESIGN.md) to shell status and recovery controls. Leave artifact styles under author control.
- The accepted decisions cover [portable HTML](../../../docs/architecture/adr/0001-portable-html.md), [the compiled shell](../../../docs/architecture/adr/0002-rust-and-web-stack.md), [the preview boundary](../../../docs/architecture/adr/0003-isolated-preview.md), and [local authority](../../../docs/architecture/adr/0005-deployment-modes.md).

## Approach

1. Build the existing web project first. Embed its generated index and referenced assets in the Rust binary. Serve each with its correct media type. Keep the trusted shell, owner operations, and preview on distinct routes.
2. Give the Clap commands a shared owner service on Axum and Tokio. Bind to loopback. Protect discovery state with owner-only permissions. Serialize startup, recheck discovery under the lock, and publish the record atomically after the service is ready. Have `open` start a detached owner or reuse the verified live one, including a foreground `serve`.
3. Authenticate private operations, including registration and shutdown. Check the expected HTTP host and browser origin where applicable. Verify the discovered instance before reuse or stop. Recover stale discovery under the same lock. Remove only the exiting instance's record.
4. Resolve a file or the directory's `index.html`. Read at most the 5 MiB limit plus one byte to detect overflow. Validate self-contained HTML with inline CSS, JavaScript, and SVG. Identify unsupported dependencies in the error. Register accepted bytes in memory with separate artifact and review identities and a revision derived from those bytes. Print the usable review URL before attempting browser launch.
5. Render a separate preview response from those accepted bytes. Add the bridge only to the response. Permit scripts inside an opaque-origin iframe. Enforce the sandbox and restrictive content policy on direct preview loads too. Limit network loads, form submission, and navigation. Keep owner credentials out of preview URLs, markup, and messages.
6. Start the frame in Browse. Let its native controls and scrolling handle input. Use a small readiness envelope tied to the current frame and generation. Check the sender window, generation, message type, shape, and size before updating shell state. Keep the shell usable if loading fails or readiness never arrives. Provide reload or close in the shell.
7. Exercise the production binary in disposable profiles. Record the browser smoke and gate results for sealing after implementation.

## Risks & mitigations

- Two callers can both see an empty discovery record. Test simultaneous cold starts and verify both URLs use the same live owner.
- A stale record can refer to a reused port or PID. Verify owner identity before sending privileged requests. Never terminate a process based on a stored PID alone.
- A build can pass while serving files from the checkout. Launch the compiled binary from an unrelated directory and fetch the assets named by its served index.
- Artifact scripts share the preview with the bridge. Treat valid messages as untrusted status input. A message can never authorize an owner operation.

## Tests & parity gate

Add Rust integration tests under `tests/` that launch the real executable, isolate discovery per test, and clean up each child. Cover these cases:

| Case | Passing evidence |
| --- | --- |
| Lifecycle | Two concurrent opens return working URLs from one owner. A later open reuses it after the first callers exit. A foreground owner supports the same handoff. Stale discovery recovers. Authenticated stop closes the listener. |
| Embedded delivery | Follow the printed URL with browser launch unavailable. Fetch the shell and its generated assets, then fetch the distinct preview for the registered revision. |
| Portable input | Open both a file and a folder index. Exercise inline CSS, JS, and SVG. Accept a valid 5 MiB document. Reject one byte over, a missing index, and an unsupported external asset with actionable errors. Compare source bytes before and after. |
| Isolation and admission | Check sandbox attributes and preview response headers. Confirm an admitted local owner can operate the service. Reject unauthorized owner operations and unexpected hosts or browser origins without changing state. |
| Bridge | Exercise the production receiver with a current readiness message. Feed it a different sender, stale generation, malformed shape, and oversized payload. Only the valid message updates readiness. |

For the browser smoke, open `poc/proposal.html` through the binary. Click **2. Cut over** in Browse. Verify its pressed state and the visible text “Route new traffic to the replacement service.” Switch back to Replicate. Record the command, browser, and observed result. Also check that a preview readiness failure exposes the shell recovery control.

Run the [verification bar](../CONTEXT.md#verification-bar-load-bearing--this-is-how-done-is-decided) from the repository root. Install locked web dependencies first. Every command must exit zero.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

## Acceptance checklist

- [ ] Real CLI tests cover concurrent start, reuse, foreground service, stale recovery, headless handoff, and stop.
- [ ] A binary outside the checkout serves its embedded assets and the isolated preview.
- [ ] Input tests verify both entry paths, portable content, size limits, visible errors, and source preservation.
- [ ] Owner admission, preview policy, and bridge validation pass their positive and negative checks.
- [ ] Recorded browser evidence shows Browse switching migration steps and the shell offering preview recovery.
- [ ] The full repository verification bar exits zero.
- [ ] At sealing, record the verified outcome, update P0 and carry-forward notes, and commit locally per the standing overrides.
