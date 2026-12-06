# Phase 03 — Checkpoint A: installed Codex CLI walkthrough

Status: see P3 in [BOARD.json](../BOARD.json).

## Outcome

Checkpoint A passed on the Linux archive sealed in `8e0d561`. Two authenticated Codex CLI sessions used the installed skill and binary in a clean project. The fresh session received only the thread reference and made the intended source edit. Playwright observed the new revision in the original tab, verified lifecycle and recovery, and exercised a separate copy offline after stopping Scena. All five reviewed sensors passed.

The orchestrator checked both completed session records and browser events. The earlier generated font case produced incomplete evidence while preserving the original action state. P4 carries the reproduction. See the [checkpoint A result](../../../docs/delivery/local-review/IMPLEMENTATION.md#checkpoint-a-result).

## Goal & scope

**In scope**

- Install the P2 Linux package in a clean QA project. Use its skill in two fresh authenticated Codex CLI conversations with the same private Scena profile.
- Review an agent-generated migration proposal. Use its authored Cutover anchor to test feedback, a source edit from the thread reference, live preview, and thread lifecycle.
- Verify owner lifetime, review isolation, restart and source-unavailable recovery, and offline use of the edited proposal. Record checkpoint A in the implementation record.

**Explicitly out**

- Changes to product code, CLI or JSON contracts, the packaged skill, starters, packaging scripts, or browser harness. Record defects for orchestrator diagnosis.
- A packaged fixture, mock agent, or simulated transcript as the checkpoint A walkthrough. P2's fixture and smoke results are comparison evidence.
- P4 unmarked element and text-range selection, target refinement, and manual reattachment.
- P5 Linen work and checkpoint B automation, and P6 physical iOS Safari and the fresh artifact walkthrough.
- Public distribution, remote listeners, guest access, collaboration, and source relinking.
- Changes to reviewed phase assessments, sensors, or `gate_review` metadata. Scope changes require interactive assessment before a later launch.

## Port from / change

- Use the P2 archive and [installation guide](../../../INSTALL.md). The [checkpoint A checklist](../../../docs/delivery/local-review/IMPLEMENTATION.md#checkpoint-a-checklist-for-p3) defines the evidence record. The [release requirements](../../../docs/delivery/local-review/REQUIREMENTS.md#two-release-checks) and [run plan](../PLAN.md#success-criteria) define the acceptance cases.
- Use the archive copies of `skills/scena/SKILL.md` and `skills/scena/assets/interactive/index.html`. See the repository copies at `skills/scena/SKILL.md:6` and `skills/scena/assets/interactive/index.html:52`. The starter has a generic rollout simulator. Ask Codex to author the Replicate and Cutover controls in a new file. `poc/proposal.html:14` shows the reference step pattern.
- `src/main.rs:62` handles versioned thread lookup. `src/main.rs:79` prints the launcher and review ID, including for review recovery. `src/owner.rs:25` selects the profile and `src/owner.rs:191` starts or reuses the owner. `src/store.rs:363` defines the version 1 payload.
- Use the existing Browse, Inspect, Reveal, reference, and lifecycle controls in `web/src/main.tsx`. Follow the [Linen design contract](../DESIGN.md). The installed browser smoke in `tests/browser_smoke.py:800`, `:922`, `:1027`, and `:1210` provides comparison checks for click state, lookup, recovery, and offline operation.

## Approach

1. Set up the clean Linux install. Record the archive SHA-256, source revision, target, and Scena, Codex CLI, and browser versions. Prefer the P2 archive when its checksum matches the implementation record. Extract it outside the checkout. Install the binary in a temporary bin directory at the front of `PATH` and copy the full skill directory into `.agents/skills/scena/` in a clean QA project. Confirm `command -v scena` resolves there. Create a fresh absolute `SCENA_PROFILE` with mode `0700` and pass it to both conversations and all Scena commands.
2. Author the proposal in a fresh authenticated Codex CLI conversation from the QA project. Invoke `$scena` and ask it to copy the installed interactive starter into a new `migration/index.html`. Ask for a standalone service migration proposal with working Replicate and Cutover controls and a stable authored anchor on the Cutover control. Leave the explicit traffic-switch safety check for review. Have the skill run `scena open migration/index.html --no-browser` and return the source path, printed URL, and review ID. Confirm that the command leaves browser launch to the reviewer. Open the printed `file://` launcher on the same machine, exit the first Codex session, and verify that the review remains usable in the browser. Keep that review tab open.
3. Exercise the browser review. In Browse, switch to Cutover and back to Replicate. Confirm the active control and visible content each time. In Inspect, select the Cutover control and submit “Where do we check whether it’s safe to switch traffic?” Reveal the thread and check that selection, posting, and reveal all keep Replicate active. Copy the full `<review>/<thread>` reference from the shell.
4. Hand off the change in a second fresh authenticated Codex CLI conversation with the same project, installed skill, and profile. Invoke `$scena` and ask it to address the comment using only the thread reference as review context. Keep the prior chat, source path, target description, and comment text out of the prompt. Capture the agent's actual `scena threads show <review>/<thread> --json` call. Check `schema_version` 1, IDs, open lifecycle, original Cutover anchor and label, quoted comment, thread and current revisions, current target status, source availability, and the owner-local path. Verify that the path resolves to the generated proposal and that the edit adds the missing safety check there while preserving the Cutover anchor.
5. Verify the update in the original review tab. Confirm the changed preview appears without a manual reload and that the current revision advances while the thread keeps its original evidence. Reveal the thread, then resolve and reopen it in the shell. Check the displayed lifecycle and confirm `resolved` and `open` with the installed lookup command.
6. Check review identity and recovery. Open an equal-byte, same-name copy from another directory and verify its distinct review ID and empty thread list. Stop the disposable owner with `scena stop`. Reopen the original with `scena open --review <review-id> --no-browser` in the same profile and verify the retained revision, reference, and lifecycle. Temporarily move the original QA source aside and check that the browser reports the source unavailable while retaining the last accepted preview and thread. Restore the source after the check.
7. Check offline portability with a separate copy of the edited proposal. Stop the disposable owner and confirm its loopback listener closes. Disable network access in Chromium and open the copied HTML directly via `file://`. Verify Cutover and Replicate both change the active control and visible section. Record how browser network access was disabled and how the stopped listener was checked.
8. Record the result under checkpoint A in `docs/delivery/local-review/IMPLEMENTATION.md`. Include install commands, package identity, sanitized excerpts from both real CLI conversations, the source diff or a sanitized excerpt, and browser evidence of the observed states. Identify the browser and how it was driven. Keep launcher contents, credentials, and private paths out of the retained evidence. The orchestrator verifies the result and records sign-off. If a required case fails, record the failing step and observed result for orchestrator diagnosis before P4.

## Risks & mitigations

- An existing install can mask a missing binary or skill. Run from the clean QA project and record the resolved binary and installed skill location in sanitized form.
- A nonempty profile or reused chat can hide a broken handoff. Use a new profile for the walkthrough and a fresh second conversation with the reference alone as review context.
- The generated page can start with the requested safety check or lack a selectable Cutover control. Confirm the first version has working controls, an authored Cutover anchor, and a gap the comment can address. Record any generation retry.
- A successful lookup alone leaves the edit and the live update unverified. Compare the intended file before and after, then check the changed passage in the original tab.
- A launcher or raw transcript can expose owner-local data. Keep raw evidence private and preserve matching IDs and revisions consistently in sanitized excerpts.

## Tests & parity gate

1. Run the [full verification bar](../CONTEXT.md#verification-bar-load-bearing--this-is-how-done-is-decided) from the repository root. Run `npm --prefix web ci` before the web checks, then run typecheck, web build, Rust format, Clippy, and Cargo tests in the documented order. Require exit 0 for each and keep the reviewed gate as configured.
2. Run the installed walkthrough with two real authenticated Codex CLI conversations and Chromium. Use Playwright MCP when connected or local Playwright with Chromium. Record the actual browser invocation or session procedure. Require the observable results in Approach steps 2–7.
3. Record the verification bar and checkpoint A evidence in the implementation record. The orchestrator can delegate execution to QA and owns acceptance. Continue automatically after the orchestrator verifies the real CLI and browser evidence and the gate passes.

## Acceptance checklist

- [x] Record the clean install, package identity, private profile setup, and versions. The real packaged skill authors and opens the proposal in the first authenticated conversation.
- [x] The no-browser command prints a working launcher, and the same review survives the first agent session exit. Browse works, and Inspect, posting, and reveal preserve the Replicate state.
- [x] The second authenticated conversation uses only the thread reference as review context. Version 1 lookup matches the review, thread, target, revision, and source. The intended safety check appears live in the same review, and resolve and reopen persist.
- [x] An equal-byte copy gets its own review. Restart recovers the original review and thread. Source-unavailable recovery retains the preview and thread. The edited copy remains interactive offline with Scena stopped.
- [x] The implementation record contains sanitized CLI and browser evidence and the orchestrator's checkpoint A sign-off.
- [x] Every command in the existing verification bar exits 0.
- [x] At seal, fill the outcome, compact P3 on the board, update carry-forward notes, and commit locally per the standing overrides.
