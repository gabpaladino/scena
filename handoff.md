---
date: 2026-12-06
type: notes
---

# Scena handoff

## Next steps

1. Check `git status -sb` and `koi board status` on `run/local-review`. Read the [plan](.koi/run/PLAN.md), [board](.koi/run/BOARD.json), and [verification bar](.koi/run/CONTEXT.md#verification-bar-load-bearing--this-is-how-done-is-decided). The [local requirements](docs/delivery/local-review/REQUIREMENTS.md) and [ADRs](docs/architecture/adr/README.md) define the delivery.
2. Review the proposed Yokai commands and phase tiers with Marcos. Smoke-test the approved sensors, save the gate if they all pass, and check readiness with `yokai doctor --probe`.
3. Start the run after Marcos authorizes it. Keep the installed Codex loop and physical Safari acceptance checks separate from the automated gate.

## Decisions to carry forward

- Build Scena around author-controlled, portable HTML with CSS and optional JavaScript. Ship two freely editable starters and use the author’s existing agent.
- Use one Rust binary with Axum, Tokio, Clap, SQLite, and SQLx. Serve the static React, TypeScript, and Vite review UI. Browser previews run in a sandbox with a narrow message bridge.
- Validate the installed skill-to-CLI loop with an explicit anchor first. General Inspect for normal elements and text is part of completing the local release.
- A thread preserves the reviewer’s original context. Scope its identity to a review. Inspecting or reopening a thread leaves artifact actions untouched.
- Linen is the selected shell palette. Use floating review controls, a compact thread panel, and the artifact’s own styles. Branding follows the interface work.
- Peer links and the team instance follow the local release. Keep one server responsible for each review’s state.

## Running

Yokai execution has not started. The Rex demo tabs and their forwards on ports 8098 through 8100 are closed. See the [project README](README.md#prototypes) to restart a POC or the visual docs.

## PRs

Local `main` includes the Rust and SPA scaffold at `424b7db`. The Junji working files live on `run/local-review`. This repo has no remote or PR.

## Waiting on Marcos

- Review the proposed Yokai sensors and phase tiers before we save them.
- Choose the open-source license before public distribution.
- Identify an operator with a physical iOS Safari device when checkpoint B is ready.

## Local state

Koi, Yokai, and their skills are at `1.0.0-alpha.9`. Codex ACP passed its auth probe. The first install target is Codex CLI on Linux.

The Rust and SPA scaffold build independently. Run `npm --prefix web ci` to install the locked web dependencies. The browser build writes `web/dist`. The run adds the local server and packages those assets with the Rust binary.

The committed POCs provide fixtures and evidence for the run. [Astra’s review](docs/researches/architecture-review.md) records the POC risks around action replay, review isolation, changing view state, and clean installs.
