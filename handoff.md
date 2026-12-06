---
date: 2026-07-05
type: notes
---

# Scena handoff

## Next steps

1. Check `git status -sb` and read the [documentation index](docs/README.md), the [local release requirements](docs/delivery/local-review/REQUIREMENTS.md), the [initial design](docs/delivery/local-review/DESIGN.md), and the [ADRs](docs/architecture/adr/README.md).
2. Check `koi --version` before the first Junji board operation. `koi` was missing from PATH during this handoff. Follow the Junji skill’s install guidance if it is still missing. The local `yokai --version` reported 0.1.0.
3. Start with `/junji begin` from this repo after the prerequisite is in place. Bring in the scope, two release checks, and visual contract from the docs. Then plan and refine the phases. Prepare Yokai checks against the actual commands and browser evidence as the run takes shape.

## Decisions to carry forward

- Build Scena around author-controlled, portable HTML with CSS and optional JavaScript. Ship two freely editable starters and use the author’s existing agent.
- Use one Rust binary with Axum, Tokio, Clap, SQLite, and SQLx. Serve the static React, TypeScript, and Vite review UI. Browser previews run in a sandbox with a narrow message bridge.
- Validate the installed skill-to-CLI loop with an explicit anchor first. General Inspect for normal elements and text is part of completing the local release.
- A thread preserves the reviewer’s original context. Scope its identity to a review. Inspecting or reopening a thread leaves artifact actions untouched.
- Linen is the selected shell palette. Use floating review controls, a compact thread panel, and the artifact’s own styles. Branding follows the interface work.
- Peer links and the team instance follow the local release. Keep one server responsible for each review’s state.

## Running

No Junji or Yokai run is active. The model reviews are complete. The three Rex demo tabs and their forwards on ports 8098 through 8100 are closed. See the [project README](README.md#prototypes) to restart the Rust POC or the visual docs, and the [UI POC notes](poc-ui/README.md#open-the-examples) to restart the authoring gallery.

## PRs

The baseline is on local `main`. GitHub remote and pull request information can be added when the project is published.

## Waiting on Marcos

- Choose the open-source license before public distribution.
- Confirm the first install target during planning. The requirements assume Codex CLI on Linux for the initial end-to-end test.
- Arrange a real iOS Safari check for the general Inspect checkpoint. Chromium evidence exists for the POCs and visual mockup.

## Local state

The committed Rust and UI POCs are evidence. The first release code starts in the run. [Astra’s review](docs/researches/architecture-review.md) documents the POC risks around action replay, overlapping review data, changing view state, and the unproven install-to-agent workflow.
