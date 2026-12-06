---
date: 2026-12-06
type: notes
---

# Scena handoff

## Next steps

1. Check `git status -sb` and `koi board status` on `run/local-review`. Read the [plan](.koi/run/PLAN.md), [board](.koi/run/BOARD.json), and [verification bar](.koi/run/CONTEXT.md#verification-bar-load-bearing--this-is-how-done-is-decided). The [local requirements](docs/delivery/local-review/REQUIREMENTS.md) and [ADRs](docs/architecture/adr/README.md) define the delivery.
2. P0 through P5 are complete. Use the [Safari checklist](docs/delivery/local-review/IMPLEMENTATION.md#physical-ios-safari-checklist-for-p6) for the human gate. Confirm the iPhone operator and the private device route.
3. Use the three prepared artifacts in `~/.local/state/scena/yokai/preview-kit/` or `scena-checkpoint-b-artifacts.zip` in the parent directory. Install `scena-checkpoint-b-linux-x86_64.tar.gz` from that same directory. The tester also generates a fresh artifact with the installed skill.

## Decisions to carry forward

- Build Scena around author-controlled, portable HTML with CSS and optional JavaScript. Ship two freely editable starters and use the author’s existing agent.
- Use one Rust binary with Axum, Tokio, Clap, SQLite, and SQLx. Serve the static React, TypeScript, and Vite review UI. Browser previews run in a sandbox with a narrow message bridge.
- Validate the installed skill-to-CLI loop with an explicit anchor first. General Inspect for normal elements and text is part of completing the local release.
- A thread preserves the reviewer’s original context. Scope its identity to a review. Inspecting or reopening a thread leaves artifact actions untouched.
- Linen is the selected shell palette. Use floating review controls, a compact thread panel, and the artifact’s own styles. Branding follows the interface work.
- Peer links and the team instance follow the local release. Keep one server responsible for each review’s state.

## Running

The old P1 session started 36 Build iterations before it was stopped. The run now allows one Build iteration per phase, with no token ceiling. The orchestrator verifies focused repairs against the same acceptance criteria before advancing.

The headless log is `~/.local/state/scena/yokai/local-review.log`. The monitor log is `~/.local/state/scena/yokai/local-review-monitor.log`. Use `koi board status` and the logs for live progress.

The Linux install and authenticated Codex walkthrough passed. General Inspect, text ranges, and the responsive Linen shell passed the repository gate and Chromium. Focused checks resolved the remaining P4 and P5 findings. Use `koi board status` for the current position. The decision log is `~/.local/state/scena/yokai/local-review-decisions.md`.

## PRs

Local `main` includes the Rust and SPA scaffold at `424b7db`. The Junji working files live on `run/local-review`. This repo has no remote or PR.

## Waiting on Marcos

- At P6, check the prepared artifacts on iOS Safari and generate one fresh artifact.
- Choose the open-source license before public distribution.
- Identify an operator with a physical iOS Safari device when checkpoint B is ready.

## Local state

Koi, Yokai, and their skills are at `1.0.0-alpha.9`. Codex ACP passed its auth probe and all five reviewed sensors passed on the host. The first install target is Codex CLI on Linux.

The Rust and SPA scaffold build independently. Run `npm --prefix web ci` to install the locked web dependencies. The browser build writes `web/dist`. The run adds the local server and packages those assets with the Rust binary.

The committed POCs provide fixtures and evidence for the run. [Astra’s review](docs/researches/architecture-review.md) records the POC risks around action replay, review isolation, changing view state, and clean installs.

The private preview kit at `~/.local/state/scena/yokai/preview-kit/` has three HTML files with open commands and comment targets. The decision brief and rollout simulator come from the prototypes. An authenticated Codex CLI session used the installed Scena skill to generate Tidal Lab with no authored anchors. Chromium verified all three offline.
