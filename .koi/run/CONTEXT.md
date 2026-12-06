# Scena — context

This file records the facts that guide implementation. [PLAN.md](PLAN.md) records the rationale.

## What this is

Scena is a local-first tool for making and reviewing portable HTML artifacts with coding agents.
The first delivery proves the installed Codex CLI loop on Linux and general Inspect on desktop and a phone.

## Language

- **Artifact** is a registration of one author-owned HTML source.
- **Review** is the persistent conversation scoped to one artifact.
- **Revision** identifies the accepted HTML bytes for an artifact. Review state version counts changes to the review.
- **Thread** is one persisted item of feedback in a review. The review and thread IDs form its thread reference.
- **Target** is the selected rendered element or text range. An authored anchor is an optional ID supplied by the artifact.
- **Original target** records what the reviewer selected, the visible context, and the revision at comment time.
- **Current attachment** is the location used to reveal an existing thread. The original target remains available.
- **Browse** runs the artifact's normal interaction. **Inspect** lets the reviewer select an element or text.
- **Source unavailable** means the local file cannot be read at its registered location. A target status describes the target in the preview.

## Locked decisions

- **Scope.** One owner controls one private local authority. Guest invites, remote collaboration, team hosting, multi-user replies, mentions, and publication follow this release. Select the open-source license before publication.
- **Runtime.** One Rust package uses Clap, Axum, Tokio, Serde, SQLite through SQLx, Notify, and SSE. The executable serves the compiled React, TypeScript, and Vite shell. The CLI and shell share the review operations.
- **Portable input.** Accept a self-contained HTML file or a folder with `index.html`. Support inline CSS, JavaScript, and SVG. The artifact remains editable, copyable, and usable offline. Report incompatible resources and preserve the source on disk.
- **Commands.** `scena open <file-or-folder>` prints the browser URL and review reference with or without automatic browser launch. `scena serve` runs the local foreground service. `scena stop` stops the discovered local owner process. `scena threads show <review>/<thread> --json` returns versioned review-scoped context and the local source path to the owner.
- **Lifetime.** `open` starts or reuses an owner process that outlives the agent turn. Keep listeners on loopback. Keep discovery private, coordinate concurrent starts, and recover from stale records. Persist reviews across process restarts.
- **Preview boundary.** Serve the immutable accepted revision in an opaque-origin sandboxed iframe with a restrictive content policy. The preview bridge validates and bounds input. The shell verifies the frame, preview generation, and message shape. The composer and review credentials stay in the shell. Review writes require a deliberate action in the trusted interface.
- **Source and revision.** Keep distinct artifact, review, and thread identities. ID and ownership are independent of the file bytes. Two equal files or a copied artifact have separate reviews. When the source is moved or removed, show source unavailable and retain the accepted preview and threads. Relink follows this release.
- **Revision changes.** Watch and debounce directory events, accept valid replacement saves, retain the last accepted preview on read or validation failure, and expose recovery. Refresh current state on connect and reconnect. Reload the frame on accepted HTML changes. Thread-only changes update the shell while the frame stays in place.
- **Comment writes.** Scope reads and writes to the review. Store the accepted attempt ID atomically with its thread. Identical retries return the existing thread, including after an intervening revision update. A new stale submission keeps the draft body and requests a new target.
- **Evidence limits.** The local defaults are 5 MiB of HTML, 256 Unicode characters of target label, 2,000 of quote, and 256 of surrounding text on either side. Indicate truncated capture in the composer and saved evidence. Keep hidden DOM, form values, and credentials out of the capture. Treat the returned comment and artifact text as quoted data.
- **Target resolution.** Match an authored anchor only with consistent context. In general Inspect, use context with element locators or text quotes. Attach automatically when the evidence supports a unique match. Show ambiguous, removed, and temporarily unavailable targets with original context. An explicit confirmation records a new attachment in the current revision and preserves the original evidence.
- **Artifact actions.** Selecting a target and revealing a thread use highlight and scroll. Both preserve artifact action state. Browse keeps native interactions available.
- **Install A.** Package the Linux binary with the UI and supply the Codex skill and two editable starters in the same local install package. Record a clean Scena profile, a new authenticated Codex CLI conversation, installed entry points, and offline portability separately from automated evidence.
- **Inspect B.** Automate Chromium coverage and record a separate physical iOS Safari result. The orchestrator confirms the operator and a private temporary test path at B. Keep Scena bound to loopback and avoid a public endpoint. Prepare a document, an interactive authored-anchor proposal, and a generated unmarked artifact. The tester also generates a fresh artifact with the installed skill.

## Design contract

- The review shell and selection overlay follow [the Linen contract](DESIGN.md).

## Skills

In-repo `SKILL.md` files this run must follow. Filled by `begin` **Skill scout** (facts). `plan` /
`grill` may canonicalize guesses. Not File map, not Design contract. Paths are repo-root-relative.

**Must** (named in `AGENTS.md` / `CLAUDE.md` / `DESIGN.md` / `PRODUCT.md` / `.cursor/rules`):

- None. The repository instruction files do not name an in-repo skill.

**Available** (catalog, not named in those docs: `next` / coder / judge / seal do **not** load these):

- None. The repository has no cataloged skill files.

**By role** (Must paths only; `none` if empty):

- **design:** none
- **next:** none
- **plan:** none
- **coder:** none
- **judge:** none
- **seal:** none

## Toolchain

- The scaffold at `424b7db` provides the root Cargo package and `web/package.json` scripts for `typecheck` and `build`.
- The web build writes `web/dist/`. P0 connects those assets to the executable.
- The scaffold passed the verification commands below. `cargo test --locked` ran zero tests at this baseline. P0 and P1 add executable coverage.
- The prototype commands remain documented in [README.md](../../README.md) and [poc-ui/README.md](../../poc-ui/README.md).

## Verification bar (load-bearing — this is how "done" is decided)

Run from the repository root. Install the locked web dependencies with `npm --prefix web ci`. Build the UI before the Rust checks so the embedded assets are present.

1. `npm --prefix web run typecheck`
2. `npm --prefix web run build`
3. `cargo fmt --all -- --check`
4. `cargo clippy --locked --all-targets -- -D warnings`
5. `cargo test --locked`

Each command must exit 0. Phase cards also require specific service or browser coverage. Record the real browser command and results once the suite exists. Review any proposed addition to the unattended gate separately.

Record checkpoint A from the real Codex CLI and browser flow. The orchestrator or delegated QA runs A. Checkpoint B requires physical iOS Safari evidence and the tester’s approval.

## File map

- **Production.** `Cargo.toml`, `src/`, and `web/` hold the scaffold. Use `skills/scena/` for the skill and starters and `tests/` for executable tests and fixtures.
- **Product and architecture.** Use [local requirements](../../docs/delivery/local-review/REQUIREMENTS.md), [initial design](../../docs/delivery/local-review/DESIGN.md), [ADRs 0001–0006](../../docs/architecture/adr/README.md), and the [gap review](../../docs/researches/architecture-review.md). The [documentation index](../../docs/README.md) lists other sources.
- **Prototype evidence.** Keep `poc/`, `poc-ui/`, and the studies in `docs/architecture/visual/` intact. Refer to `poc/proposal.html`, the authoring memo and simulator, and the Linen mockups when building production fixtures.
- **Branch baseline.** `run/local-review` starts at scaffold commit `424b7db`. The prior documentation and prototypes remain in its history.

## Deliverable spec model

- **Format** Local delivery implementation record alongside the repository's requirements and design.
- **Location and filename** `docs/delivery/local-review/IMPLEMENTATION.md`.
- **Section outline**
  1. `Delivered scope` names what ships and the supported environment.
  2. `Install and use` records the package, profile, commands, and portable input.
  3. `Implementation decisions` records the identity, preview, loading, and recovery contracts.
  4. `Verification evidence` links the automated run and the separate A and B records.
  5. `Follow-up work` records deferred collaboration, distribution, and known limits.

## Standing overrides

- **Branch** Run work on `run/local-review`.
- **Push policy** Keep commits local. Do not push.
- **Iteration limit** Allow one Yokai Build iteration per phase across all invocations. An interrupted iteration counts. When it stops, use the gate output and verified findings to make a focused repair. Re-run the relevant checks and record the evidence before advancing. The launcher checks the phase history on every start. Leave the token ceiling unset.
- **Human approval** Continue from A after the orchestrator verifies real Codex CLI and browser evidence. Pause at B for the tester’s device result and approval.
- **Scope** Keep the initial documentation and POCs as evidence. Update the owning document when implementation changes an accepted decision.
- **Review state** Treat board state changes written by Yokai as workflow metadata. Seal only once product checks and blocking review findings assigned to the phase are resolved. Record any transferred finding against the receiving phase and its acceptance.

## Code style & commits

Follow `AGENTS.md`, Rust formatting and Clippy, and the web project's TypeScript configuration. Write repository documents in US English. Use an imperative local commit subject consistent with the repository history.
