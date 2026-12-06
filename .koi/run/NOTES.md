## Carry-forward decisions

_Non-obvious facts later phases depend on: populated as phases land. Keep this current; it is the memory a
fresh window inherits. Examples of what belongs here:_

- _Environment gotchas that cost real time (toolchain/PATH quirks, shell/CLI traps, where a tool writes its
  output)._
- _Architectural facts discovered mid-flight (asymmetries between the old and new paths, hidden coupling)._
- _Chosen versions / crates / library API quirks._
- _Standing overrides (also mirrored in CONTEXT)._

_(empty at begin)_

## P1

- Use the production private launcher from `scena open --no-browser` for browser QA. A persisted review can be reopened with `scena open --review <id> --no-browser` after source loss. Use disposable XDG paths in tests.
- Automatic evidence covers a bounded presentation subset. Authored anchors with uncertain paint need reviewer context and stay in Needs review. P4 extends selection and attachment while preserving that fallback and the original evidence.

## P2

- Build the x86-64 Linux package with `./package-linux.sh`. Install the binary and copy the complete skill into `.agents/skills/scena/` in a clean QA project. See the [installation guide](../../INSTALL.md).
- For checkpoint A, launch both authenticated Codex conversations from the QA project with the same absolute, private `SCENA_PROFILE`. Give the second conversation the full `<review>/<thread>` reference as its review context. The orchestrator verifies the walkthrough before the run continues. See the [checkpoint A checklist](../../docs/delivery/local-review/IMPLEMENTATION.md#checkpoint-a-checklist-for-p3).
- The installed Chromium suite passed with Node and npm absent from Scena's `PATH`. It opened both starters and an existing file with an embedded PNG favicon. It also exercised the copied Cutover fixture offline after Scena stopped. See the [installed smoke results](../../docs/delivery/local-review/IMPLEMENTATION.md#archive-and-installed-browser-smoke).

## P3

- Checkpoint A passed with two fresh authenticated Codex CLI conversations, the installed Linux archive, and local Playwright. Codex and Chromium needed shared host loopback with a disposable writable QA environment. See the implementation record for commands and evidence.
- P4 carries a capture regression. A generated proposal with `body { font: 1rem/1.5 system-ui, sans-serif; margin: 2rem; }` showed incomplete evidence on the visible Cutover button. Changing only the font to `16px system-ui` captured the label. Cover the original font in Chromium and retain the incomplete-evidence fallback for presentation the bridge cannot verify.

## P5 fixture preparation

- The orchestrator prepared the three disposable fixtures under `~/.local/state/scena/yokai/preview-kit/` before P5. `README.md` has open commands, Browse actions, and comment targets. Reuse the brief, rollout simulator, and `tidal-lab.html` during P5 QA.
- An authenticated Codex CLI session used the installed P2 skill and passed `scena open tidal-lab.html --no-browser`. The private transcript lives under the directory named by `~/.local/state/scena/yokai/qa-generated-current`. The fixture has no authored anchors. Chromium 152 verified the SVG, nested range text, and tap from Low tide (0.4 m) to High tide (2.8 m) offline at 390 × 844. Verify the review shell with the P5 binary before checkpoint B.

## P5

- Chromium passed desktop and phone sizes, 200% page zoom, reduced motion, safe scroll restoration after panel toggles, and draft recovery. The three-artifact QA bundle passed at phone width with reviewer labels where automatic capture was incomplete.
- P6 remains gated. Use the physical Safari checklist in the implementation record. Scena requires an exact loopback host and the normal launcher is local to the owner's machine. Confirm the device and private route before opening the review there.
