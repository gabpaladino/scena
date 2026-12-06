# Phase 04 — Extend Inspect to rendered elements and text ranges

Status: see P4 in [BOARD.json](../BOARD.json).

## Outcome

Inspect selects ordinary HTML and SVG elements and native text ranges across inline markup. Reveal uses visible evidence to corroborate an attachment. The shell preserves original evidence when the reviewer confirms a new target. The old anchor-only database upgrades in place.

Yokai ran one Build iteration. A focused correction resolved its six findings. Chromium verified changed context at the same path, orphaned duplicate text, offscreen ranges in visible containers, inert form controls, omitted private values, and failed reveal with no scroll side effects. The five reviewed sensors passed with 18 Rust tests. The bridge check and the full Chromium suite passed. See the [implementation record](../../../docs/delivery/local-review/IMPLEMENTATION.md#phase-04--rendered-elements-and-text-ranges).

## Goal & scope

A reviewer can comment on an ordinary HTML element, an SVG shape, or a passage spanning inline elements. Reopening the thread shows what the reviewer originally saw. Scena highlights a current target only when evidence identifies one match.

**In scope**

- Element and text Inspect modes, target refinement, keyboard navigation, native range selection, and selection feedback.
- Bounded rendered evidence, conservative resolution, and an explicit shell action to confirm a replacement attachment.
- Draft recovery across replacement saves. Chromium coverage for an unmarked artifact and the authored Cutover regression from checkpoint A.

**Explicitly out**

- P5's responsive shell layout, zoom and theme matrix, mobile status wrapping, and three-artifact tester bundle.
- P6's physical iOS Safari walkthrough, software keyboard validation, and tester sign-off.
- Picking pixels inside images, canvas, or video. Traversing nested documents or relaxing the portable input policy to load them.
- Rewriting author HTML to insert identifiers, synthesizing clicks to expose hidden controls, or building a general CSS renderer.
- Packaging changes, another installed Codex walkthrough, and changes to reviewed sensors or phase assessments.

## Port from / change

Paths below start at the repository root.

| Source | What to carry forward |
| --- | --- |
| `docs/delivery/local-review/REQUIREMENTS.md` (LR-03, LR-04, LR-07), `docs/architecture/adr/0003-isolated-preview.md`, `0004-review-identity-and-anchors.md` | Keep review writes in the shell. Separate the original observation from the current attachment. |
| `docs/product/REVIEW_UI.md` (Pick an element, Pick text), [.koi/run/DESIGN.md](../DESIGN.md) | Use the Linen selection outline, a short breadcrumb or quote, visible focus, and an exit to Browse. |
| `src/preview-bridge.html:91`, `:531`, `:802`, `:921`, `:1025` | Clipping, visible-text capture, generated content, presentation checks, and the existing authored-only reveal and input paths. |
| `web/src/bridge.js:7`, `web/src/main.tsx:93`, `:157`, `:201`, `web/src/shell.css` | The validator expects an anchor and a single highlight box. Both reveal and live CLI observation currently use the original target. |
| `src/store.rs:92`, `:146`, `:290`, `:363`, `src/service.rs:183`, `:288` | Existing target JSON, SQLite thread reads, atomic attempt handling, owner lookup, and revision-scoped observation replies. |
| `tests/bridge.mjs`, `tests/runtime.rs:708`, `tests/browser_smoke.py:142` and `:622` | Extend the admission checks, persisted review flow, and real Chromium harness with disposable state. |

## Approach

1. Extend the target contract across the bridge, shell, and store. Read existing anchor-only JSON as authored targets. For elements, carry a bounded structural locator, element kind, and corroborating rendered context. For ranges, carry the selected quote, prefix, suffix, and enclosing element evidence. Validate each shape at both boundaries. Limit labels to 256 Unicode characters, quotes to 2,000, and each context side to 256. Bound locator depth and rectangle count within the existing message limit.
2. Generalize element picking in the preview. Start from a visible hit, prefer a meaningful control, and expose parent, child, and overlapping candidates. Include rendered SVG shapes and text. Select the host for images, canvas, video, and embedded frames. Use shell controls and keyboard navigation for refinement. Enter confirms and Escape restores Browse focus. A completed tap locks the candidate. Scroll, drag, and cancellation preserve the previous pick.
3. Give text Inspect its own input handling. Preserve native drag and touch handles. Offer **Comment on selection** for a nonempty range. Capture rendered text across inline boundaries and draw the visible line fragments in the shell. Refresh geometry on scroll and resize. Changing Inspect mode retains the draft body.
4. Reuse the bridge's bounded paint checks for all target kinds. Exclude hidden text, form values, credentials, and bridge UI. Distinguish truncation from unverifiable presentation in the composer and saved thread. Reproduce the original Cutover font before changing capture. Recover its visible label while preserving incomplete evidence for unsupported paint.
5. Share one resolver between reveal and live observation. Check current rendered context even when the revision digest matches. Corroborate an authored ID or structural locator with visible evidence. Find text candidates using quote, surrounding text, and container evidence across inline nodes. Treat a path, offset, or truncated common prefix alone as insufficient. Scroll and outline a unique match on reveal. Keep observation passive and preserve scroll positions after an unsuccessful reveal.
6. Add a reviewer-confirmed attachment flow. Let the reviewer inspect a replacement, see its breadcrumb or quote, then confirm or cancel in the shell. Persist the current target and its revision separately from the original. Scope the write by review and thread, authorize it, check the revision, and update the review version atomically. Use the confirmed target for subsequent reveal and observation. Keep original evidence and its revision accessible in the panel and CLI after restart.
7. Tie pending picks and replacement confirmations to the active preview generation. Clear stale picks on accepted source replacement and show the fresh-pick prompt. Retain the comment body and existing attempt retry semantics. A thread-only update keeps the running iframe and its control state.
8. Extend the existing Chromium harness with a second self-contained fixture containing zero authored anchors. Exercise it through the URL printed by `scena open --no-browser`. Keep the authored proposal as a separate regression case. Record the command, browser version, fixtures, and observed outcomes in `docs/delivery/local-review/IMPLEMENTATION.md`.

## Risks & mitigations

- A reused ID or duplicated passage can point to the wrong control. Evaluate competing candidates before highlighting. Keep the original context beside **Needs review** when evidence conflicts or measurement is uncertain.
- A control can change its label without a file save. Re-read the live document on reveal and lookup. Return unavailable when no active document can answer.
- Measurement can trigger authored listeners or disturb scroll. Check action counters and control values before and after picking, measuring, observing, and reopening. Keep overlays outside the document and preserve native Browse behavior.
- Existing SQLite profiles contain only original targets. Exercise an old-format thread and an identical attempt retry after upgrade. A manual reattachment must leave the original retry payload intact.

## Tests & parity gate

Use the existing Chromium and matching ChromeDriver with local loopback access. Run from the repository root during Build.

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

| Exercise | Required observation |
| --- | --- |
| Pointer, touch-like tap and scroll, keyboard, and native text drag | Browse activates the control. Inspect outlines a nested control, refines to parent, child, and overlap, and picks SVG or a media host. A canceled gesture preserves the pick. A wrapped range across inline nodes shows its quote and separate line highlights. |
| Move, remove, hide, duplicate, reuse an ID, or change visible text in place | A uniquely corroborated move attaches. A removed target shows **Target removed**. A hidden target reports hidden or temporarily unavailable. Competing candidates, reused IDs with conflicting evidence, and changed quotes show **Needs review**. Check both reveal and CLI observation. |
| Generated content and geometry | Exercise authored and unmarked controls with upper-Roman markers, nested scrolling, and transformed clipping. Assert the displayed evidence or the incomplete fallback, original context, and unchanged action state. Reproduce P3's exact `body { font: 1rem/1.5 system-ui, sans-serif; margin: 2rem; }` and assert the visible Cutover label. |
| Attachment and revision changes | Cancel a replacement, then confirm another and restart. Read both targets and revisions through the normal review paths. Reject stale and cross-review writes. Replace the file during a draft, confirm the body survives, then submit once after a fresh pick. |
| Validation and parity | Reject malformed, oversized, wrong-frame, and stale-generation messages for the new shapes. Check Unicode truncation, exclude hidden and sensitive values, and retain authored selection, retry, and offline lookup coverage. |

## Acceptance checklist

- [x] The unmarked fixture passes element, text, keyboard, scroll, and control-state checks through the production shell.
- [x] Chromium covers every resolution outcome, confirmed reattachment, original evidence, and stale-draft recovery.
- [x] The Cutover font, generated marker, nested scroll, and transformed clipping cases have recorded results.
- [x] The repository verification bar, bridge checks, and Chromium suite exit 0. The implementation record names the commands and evidence.
- [x] At Seal, record the verified outcome, update P4 and carry-forward notes, and commit locally under the standing overrides.
