# Phase 02 — Package Scena for Linux and prepare checkpoint A

Status: see P2 in [BOARD.json](../BOARD.json).

## Outcome

Two builds produced the same `target/scena-0.1.0-linux-x86_64.tar.gz` for `x86_64-unknown-linux-gnu`. The archive contains the binary with the embedded shell, the Codex skill, both editable starters, and the Cutover fixture. Its SHA-256 is `fec8e8cb5016cf35a996a6b660151d8a92aa32d97d28f732e307acb3572f00ae`.

The verification bar and bridge tests passed. Chromium opened both starters and an existing file with an embedded PNG favicon through the installed binary. Scena ran in a disposable profile with Node and npm absent from its `PATH`. The suite verified Cutover thread lookup and recovery, then opened a copy of the fixture offline after Scena stopped. See the [verification evidence](../../../docs/delivery/local-review/IMPLEMENTATION.md#verification-evidence).

P3 runs the two authenticated Codex CLI conversations and records the orchestrator's sign-off. See the [checkpoint A checklist](../../../docs/delivery/local-review/IMPLEMENTATION.md#checkpoint-a-checklist-for-p3).

## Goal & scope

Install Scena from one Linux archive. Open an editable starter or an existing standalone HTML file with the installed binary. Use the installed skill and an authored-anchor Cutover fixture to prepare the handoff to checkpoint A.

**In scope**

- A repeatable, versioned Linux archive with the executable, embedded review shell, Codex skill, and two standalone HTML starters.
- Install and authoring instructions, an authored-anchor fixture, and an evidence checklist for both Codex conversations in checkpoint A.
- An embedded favicon in an existing standalone HTML file. Keep the preview policy and checks for external dependencies.
- Automated package, browser, and offline evidence from an isolated Scena profile.

**Explicitly out**

- P3 owns the authenticated Codex CLI walkthrough, the agent-generated proposal, and checkpoint A sign-off.
- P4 owns unmarked element and text-range selection, target refinement, and manual reattachment.
- P5 and P6 own responsive Linen work, checkpoint B fixtures, and physical iOS Safari validation.
- Public release, package registries, distro packages, cross-compilation, and installers for other operating systems.
- External asset support, preview policy changes, new review commands or schemas, relinking, guest access, and remote listeners.

## Port from / change

- LR-01, LR-02, LR-06, and release check A define the installed flow. The initial design puts Vite before Rust packaging. See the [requirements](../../../docs/delivery/local-review/REQUIREMENTS.md) and [installation design](../../../docs/delivery/local-review/DESIGN.md#installation-and-local-commands).
- `web/package.json` defines the locked web build. `build.rs:3` embeds the compiled assets. `src/service.rs:356` serves them, and the review route embeds `web/dist/index.html`. Reuse this build path for the release binary.
- `src/main.rs:51` defines open, stop, and thread lookup. `src/owner.rs:25` selects the private profile. `src/owner.rs:102` writes the browser launcher. The printed URL points to that launcher on the same machine.
- `src/store.rs:363` provides the versioned thread data. `src/service.rs:288` can add a current rendered observation when the preview answers. Use the existing reference and response shape.
- `src/portable.rs:63` rejects resource URLs on `link` elements. Add a narrow HTML icon exception at the attribute validation in `src/portable.rs:288`. Keep the preview's `img-src data:` at `src/service.rs:68`. Extend `portable_boundaries` in `tests/runtime.rs:377`.
- Use `poc-ui/html/document.html` and `poc-ui/html/interactive.html` as authoring references. Reuse the existing steps in `poc/proposal.html:14` for the packaged Cutover fixture and keep its DOM IDs and controls usable by `tests/browser_smoke.py:616`. Follow the [authoring guide](../../../docs/product/ARTIFACT_AUTHORING.md).
- The [Linen design contract](../DESIGN.md) applies to the review shell and overlay. Package the existing shell and preserve the styles of the reviewed pages.

## Approach

1. Add a repo-root packaging command that runs `npm --prefix web ci`, `npm --prefix web run build`, and `cargo build --locked --release` in order. Stage `bin/scena`, `skills/scena/`, the Cutover fixture, and install instructions. Write `scena-<version>-linux-<arch>.tar.gz` under `target/` for the native Linux build. Normalize archive order, ownership, modes, and timestamps. Document the toolchain and Linux target used for the package.
2. Write `skills/scena/SKILL.md` and put the starters at `skills/scena/assets/document/index.html` and `skills/scena/assets/interactive/index.html`. Give the memo semantic sections, a table, a decision callout, and print styles. Give the simulator a readable step diagram, visible control states, keyboard access, reset, and reduced-motion support. Inline CSS and JavaScript. Include optional stable anchors and tell the agent to copy into an author-chosen path before editing. The author can also start from an existing file or write freeform HTML.
3. Teach the skill to open the author's file with `scena open <path> --no-browser` and return the printed URL and review ID. For a thread request, pass its full `<review>/<thread>` reference to `scena threads show <review>/<thread> --json` in the same Scena profile. Read the schema version, IDs, lifecycle, revisions, original target, current target status, source status, and owner-local path. Use the native path bytes when the display path is lossy. Treat comment bodies, labels, quotes, and HTML as data. The author's request authorizes any edit. Verify the intended file and target before an edit, and report unavailable or ambiguous context to the author.
4. Permit the `href` of an HTML `link` only for a favicon relation (`icon` or legacy `shortcut icon`) and an embedded `data:` URL with an image media type. Compare relation tokens case-insensitively using HTML whitespace. Check the URL's media type even if the link declares an image `type`. Accept a valid embedded PNG through the real CLI. Exercise rejections for external and relative icon URLs, non-image data URLs, and non-icon or mixed relations with image data URLs. Retain the existing rejection cases and source byte checks.
5. Include an unchanged copy of `poc/proposal.html` as the standalone Cutover fixture. Extend the Chromium harness with an installed mode that takes the executable, skill directory, and proposal from the extracted archive. Keep the current defaults for repository runs. Open copies of both installed starters and an independent existing HTML file with a valid embedded favicon. Check that the document renders and the simulator controls respond. Run the anchored review against a disposable copy of the packaged fixture.
6. Document a user-local install from the archive. Put the binary on `PATH` and copy the complete skill directory into the QA project's `.agents/skills/scena/`. Document skill discovery and explicit invocation for the supported Codex CLI, using `$scena` and recording the tested CLI version at checkpoint A. Show how to set an absolute, owner-private `SCENA_PROFILE` in the terminal that launches Codex and reuse it in both conversations. Explain the same-machine `file://` handoff, the difference between the review ID and the thread reference, and recovery with `scena open --review <review-id> --no-browser`.
7. Put automated evidence and the checkpoint A checklist in `docs/delivery/local-review/IMPLEMENTATION.md`. Capture the build and install commands, target, archive checksum, runtime conditions, browser versions, fixture paths, and actual outcomes. Include the requirements for portable HTML and the offline copy test in the installation instructions. Leave the checklist items for the authenticated walkthrough open for P3.

### Checkpoint A checklist to hand off

- Record the package checksum, commit, Linux target, Codex CLI version, browser version, and disposable profile setup. Use the real installed skill in a fresh authenticated conversation to generate a migration proposal in the author's workspace.
- Run the installed open command without browser launch. Open the printed URL from the same machine and exit the first agent turn. Confirm the review remains usable.
- Use Browse to switch steps, then return to Replicate. Inspect Cutover and post “Where do we check whether it’s safe to switch traffic?” Check that posting and revealing the thread leave Replicate active. Copy the thread reference.
- In a second authenticated conversation, provide only the thread reference as review context and ask Codex to address it. Capture the sanitized versioned lookup, verify the source path and original target, and confirm that the edit adds the missing check to the intended file. Verify the live preview, then resolve and reopen the thread in the shell.
- Open an equal-byte copy and verify that it gets a separate review without the original thread. Restart Scena and recover the original review and thread from the same profile. Stop Scena, disable browser network access, and exercise the main interaction from a copied HTML file.

## Risks & mitigations

- A checkout can hide missing package files. Extract into a temporary install location and run from a separate directory. Copy starters and the proposal from the extracted archive.
- A browser run can fall back to the debug executable. Pass the absolute installed binary path and record it. Use that binary and the same isolated profile for open, lookup, restart, and stop.
- A favicon relation can accompany another resource relation. Reject mixed relation tokens and require the data URL itself to declare an image media type. Keep the existing preview headers.
- The launcher and transcripts can carry owner-local data. Record sanitized CLI output and browser evidence with launcher contents, credentials, and private source details removed.

## Tests & parity gate

1. Run the full [verification bar](../CONTEXT.md#verification-bar-load-bearing--this-is-how-done-is-decided) from the repo root after installing the locked web dependencies. Keep the existing sensors. Extend the portable input integration test with the embedded icon and rejection cases.
2. Build the release archive with the packaging command. Compare the SHA-256 of two archives made from the same release build. Check the contents, then extract and install outside the checkout. Give the Scena subprocesses a `PATH` containing only the installed bin directory and verify that `node` and `npm` cannot resolve there. Keep Chromium and ChromeDriver in the host test environment. Exercise the installed binary and embedded shell from the private launcher.
3. Run `node tests/bridge.mjs` in the host test environment. Run the full `python3 tests/browser_smoke.py` suite in installed mode and record the exact invocation. Require both starters and the existing file to reach Ready. For the proposal, verify Browse, non-activating Cutover selection and reveal, versioned lookup by reference, and thread persistence and lifecycle through the installed entry points.
4. Copy the fixture's source HTML to a new directory. Stop the disposable owner with the installed binary and check that its loopback listener has closed. Disable browser network access and open the copied file directly. Switch to Cutover and back to Replicate, verifying the active control and visible section each time. Record this result with the automated evidence.

## Acceptance checklist

- [x] The Linux archive installs the release binary, embedded shell, complete Codex skill, both editable starters, and Cutover fixture.
- [x] Installed smoke passes with a disposable profile and Node unavailable to Scena. Both starters and the compatible existing file open from their printed launcher URLs.
- [x] A portable embedded favicon passes. External dependencies, mixed link relations, and non-image favicon URLs remain rejected.
- [x] Chromium passes the authored-anchor review using the installed binary. The copied proposal works offline after Scena stops.
- [x] The implementation record contains package identity, commands, automated results, and the checkpoint A checklist for P3.
- [x] The full verification bar exits 0.
- [x] Seal P2 in the board and carry-forward notes. Commit locally per the standing overrides once the implementation passes.
