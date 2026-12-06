# Phase 05 - Complete Linen and the automated checkpoint B cases

Status: see P5 in [BOARD.json](../BOARD.json).

## Outcome

The Linen review tools and panels passed desktop, phone, 200% Chromium zoom, and reduced-motion checks. A focused repair after the single Build iteration kept an offscreen pick from pulling the viewport back and kept visible elements and multiline ranges in view across panel toggles and nested scrolling.

All five sensors passed with 18 Rust tests. The bridge assertions, full Chromium suite, and the three-artifact bundle check passed. The bundle preserved artifact action state and used reviewer-supplied labels when automatic evidence was incomplete. See the [implementation record](../../../docs/delivery/local-review/IMPLEMENTATION.md#phase-05-linen-and-automated-checkpoint-b). P6 owns physical Safari and the tester's fresh artifact.

## Goal & scope

### In scope

Complete the Linen shell after P4. Keep Browse, Inspect, and Threads reachable on desktop and phone.
Leave enough space for the selected target and composer when the panel opens. Make focus, target
states, and draft recovery visible. Verify the production shell in Chromium, reuse the three prepared
QA artifacts, and leave a runnable physical-device checklist for P6.

### Explicitly out

- P6's physical iOS Safari run, operator selection, temporary device connection, fresh artifact walkthrough, and tester approval.
- A new selector, anchoring, or evidence model. Pixel-level targeting inside media and selection inside nested documents.
- Review schema, write semantics, preview admission policy, and listener changes.
- Branding, a new theme picker, changes to artifact styling, and changes to the installed skill or package format.
- Remote collaboration, invitations, public hosting, and public release.
- New unattended gate commands or changes to the approved P5 assessment and gate review metadata.

## Port from / change

- Follow the [Linen design contract](../DESIGN.md), [LR-09 and checkpoint B](../../../docs/delivery/local-review/REQUIREMENTS.md#required-behavior), [local delivery design](../../../docs/delivery/local-review/DESIGN.md#visual-contract), and [review UI guidance](../../../docs/product/REVIEW_UI.md). Use [ADR 0006](../../../docs/architecture/adr/0006-linen-review-interface.md), the [Linen tokens](../../../docs/architecture/visual/tokens.css), and the [mockup](../../../docs/architecture/visual/mockups.html) as references.
- [web/src/main.tsx](../../../web/src/main.tsx), lines 121–235 and 293–407, owns preview lifecycle, mode, overlay, thread reveal, composer, and recovery controls. The footer currently puts status text and review actions in one flex row. A long resource name can force that row wider than the viewport.
- [web/src/shell.css](../../../web/src/shell.css), lines 1–44, already supplies some Linen colors, a two-stroke outline, and a mobile panel breakpoint. [web/index.html](../../../web/index.html) sets the shell viewport. The current outline uses iframe-relative rectangles.
- [src/preview-bridge.html](../../../src/preview-bridge.html), lines 1353–1469 and 1583–1660, updates outline geometry during resize and scroll, reveals targets, and handles keyboard and touch. The bridge reports blocked resources through the [validated envelope](../../../web/src/bridge.js#L40), with a 180-character limit.
- [tests/browser_smoke.py](../../../tests/browser_smoke.py), lines 695–837 and 1064 onward, has WebDriver and touch input, temporary profiles, and the production launcher. It already exercises drafts and blocked resources. Extend those paths and retain the [P4 regressions](../../../docs/delivery/local-review/IMPLEMENTATION.md#phase-04--rendered-elements-and-text-ranges).

## Approach

1. Complete the light and dark Linen tokens in the shell. Put the floating review tools near the bottom of the artifact area. Reserve space for the tools, their wrapped rows, and the device safe areas. Keep status and recovery controls reachable when an uninterrupted resource name uses the full bridge limit. Preserve browser zoom and the artifact's own colors, fonts, and controls.
2. Keep the desktop side panel compact and give the phone a collapsible bottom panel. Bound panel height, allow its contents to scroll, and reserve visible artifact space. Keep the selected target, editor, and final actions reachable at narrow widths, at 200% zoom, and when the visible viewport shrinks. Preserve the iframe across panel toggles so its interaction state survives.
3. Use the existing iframe-relative geometry for the hover label, locked outline, and separate line highlights. Retain a contrasting outer stroke and wrap long hints, labels, breadcrumbs, and quotes. Check that the pick and a revealed thread remain visible when the panel resizes the frame. Use the existing reveal and geometry paths, with immediate feedback and reduced-motion support for shell movement.
4. Keep element and text controls distinct. Make parent, child, overlap, and the return to Browse reachable with visible focus. Preserve keyboard navigation and Enter confirmation. Test Escape from both the preview and shell and return focus to Browse. Return focus to Threads when the panel closes. Preserve native text selection and keep touch scroll and canceled taps from replacing the pick.
5. Show readable attachment states and retain the original evidence when a match is uncertain or unavailable. Keep the draft through mode changes, panel collapse, and accepted source saves. Invalidate a stale pick and request a fresh target before posting. Keep the existing retry identity and the preview Reload and Close actions.
6. Extend the existing Chromium suite using checked-in light and dark starters plus the P4 fixtures. Exercise the same production entry point at each viewport. Use the prepared bundle for additional QA with the P5 binary and keep the default suite independent of files under the user's home directory.
7. Add a P5 entry to the [implementation record](../../../docs/delivery/local-review/IMPLEMENTATION.md). Include the real commands, tool versions, fixture paths, viewport and zoom setup, and results. Record the launch and fixture actions below and give P6 a physical Safari checklist. Include tap, scroll without a pick, nested refinement, a wrapped quote with native handles, opening and collapsing Threads, safe areas, focus with the software keyboard, Browse exit, and preserved simulator state. Give the tester the [install instructions](../../../INSTALL.md) and [installed skill workflow](../../../skills/scena/SKILL.md) for generating a new artifact.

## Risks & mitigations

- A panel resize changes the preview viewport and can move the target. Check the outline against the live target after opening and collapsing the panel. Keep the iframe mounted and use the bridge's fresh rectangles.
- A long status can consume the space reserved for the artifact and recovery controls. Reproduce a blocked startup fetch with an unbroken resource token near the 180-character limit. Check wrapping and activate Reload and Close at the narrow viewport.
- Preview focus and shell focus use separate keyboard paths. Drive real input in each and assert the resulting focused control. Keep Safari native selection handles and software keyboard behavior in the physical checklist.
- QA bundle files live outside the repo. Use checked-in starters and P4 fixtures for the repeatable suite. Use disposable copies of the prepared bundle and record the source paths in the implementation record.

## Tests & parity gate

Run from the repository root during Build. The browser suite uses Python 3, `/usr/bin/chromium`,
a matching `chromedriver` on `PATH`, and loopback access. Use its temporary owner profile and open
the launcher printed by `scena open --no-browser`.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
node tests/bridge.mjs
cargo build --locked
python3 -u tests/browser_smoke.py
```

| Case | Pass condition |
| --- | --- |
| Light document and dark simulator at desktop and narrow widths | Start at 1280 × 800 and 390 × 844. Check artifact appearance, visible two-stroke outlines, readable focus and status text, and no horizontal shell overflow. The expanded panel leaves the outline and composer visible or reachable by normal scrolling. |
| 200% zoom and reduced motion | Check reflow and control reachability with the panel open. Verify real Chromium browser zoom if the harness uses an equivalent reduced viewport for its automated check. Record the method used. Exercise reduced-motion preference and confirm the shell and reveal introduce no smooth motion in that mode. |
| Keyboard and touch-like input | Tab reaches the toolbar and panel controls. Enter confirms an Inspect pick. Escape focuses Browse from the shell and iframe. Closing the panel focuses Threads. A tap picks, a scroll or canceled tap preserves the pick, and the simulator state survives selection and reveal. |
| Text and target states | Drag a wrapped range across inline nodes and check the separate line rectangles and composer quote. Reveal a thread and check its original evidence with attached, hidden, ambiguous, or removed status as applicable. |
| Draft and recovery | Switch modes, collapse and reopen the panel, then replace the source during the draft. The same body survives, a stale pick cannot post, and a fresh pick posts once. In a separate blocked-resource case, the full displayed name wraps and both recovery actions work at phone width. |

Use the existing [bundle reference](../NOTES.md#p5-fixture-preparation). Copy the HTML into a
disposable directory for edits and keep the original files. Use a private, disposable
`SCENA_PROFILE` and the P5 binary for these launches.

| Source under `~/.local/state/scena/yokai/preview-kit/` | Open command from the copied bundle | Browse action | Comment target |
| --- | --- | --- | --- |
| `northstar-decision.html` | `scena open --no-browser ./northstar-decision.html` | Use **Review the open decision** to jump to the rollback decision. | **Open decision** in the `rollback-owner` section. |
| `northstar-rollout.html` | `scena open --no-browser ./northstar-rollout.html` | Select **Degraded**. The advance button disables and p95 latency reads **310 ms**. | **Health gates** in the `health-gates` section. Reveal the thread and check that Degraded remains active. |
| `tidal-lab.html` | `scena open --no-browser ./tidal-lab.html` | Select **High tide**. The plot marker moves and the water level changes from **0.4 m** to **2.8 m**. | Pick the unmarked **High tide** label or a wrapped quote around **same survey marker**. |

The carry-forward notes record that an authenticated invocation of the installed Scena skill generated
Tidal Lab. Use that provenance for the fixture record. Verify its review flow with the P5 binary.

## Acceptance checklist

- [x] The Linen shell meets desktop and phone layout checks for both artifact styles, including 200% zoom and reduced motion.
- [x] Chromium verifies focus return, keyboard and touch-like Inspect, selection visibility, target states, and preserved artifact action state.
- [x] Chromium verifies draft recovery and a wrapped long resource name with working Reload and Close actions.
- [x] The three prepared artifacts open with the P5 binary. The implementation record includes their Browse actions, targets, and the checklist for P6.
- [x] The full repository bar, bridge checks, and extended Chromium suite exit 0. The implementation record lists the commands, dependencies, fixtures, and results.
- [x] At Seal, record the outcome, compact P5 and carry-forward notes, and commit locally under the standing overrides.
