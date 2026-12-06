# Implement the Neutral Inbox review interface

Implement the approved review interface on top of PR #1, merged to `main` as `2c095f0`. Use the [runnable reference](index.html), [review interface spec](../../product/review-ui.md), and [design system](../../../DESIGN.md). The reference uses sample comments in browser memory. The implementation uses Scena's stored reviews and existing entry points.

## Scope and checks

1. **Review frame and toolbar.** Use the Neutral light and dark shell tokens and the smaller radii in the reference. Keep the preview large and preserve artifact colors, type, interactions, and scrolling. The toolbar starts as a chevron and expands into icon actions, with its collapse control at the right. Inspect toggles back to browsing. Keep accessible labels and visible focus, 44 px touch targets, and short tooltip fades that respect reduced motion. Keep preview health, reload, and close accessible. Verify keyboard, pointer, and touch at wide and narrow widths.
2. **Inspect and comment.** Highlight the best available rendered target as the reviewer moves across the artifact. Show a short label and open the comment action after a click or tap locks the target. Use native drag selection for text and keep the touch text fallback. Keep Browse interactions live and selection input scoped to Inspect. Test nested controls, touch scrolling, text that wraps, draft retention on revision changes, and Escape. Keep evidence capture, attachment recovery, and the existing sandboxed preview boundary.
3. **Inbox and pins.** Put the floating drawer below its toolbar on desktop and phone. Offer search, open/resolved filters, and compact conversation rows. In review mode, place pins on the artifact for reachable targets. Open a pin or a list row in the same conversation view. Closing the drawer restores the artifact view with pins available. Keep pins positioned through scrolling, resizing, and artifact revisions. Keep original evidence and conversations available for ambiguous or removed targets. Keep reveal, copy reference, replace attachment, and resolve/reopen accessible without crowding the composer. Verify focus returns to the entry point and pins behind overlays stay out of the tab order.
4. **Replies.** Open conversations with the full-width reply field visible and the send action directly below it on phones. Focus the field when the reviewer chooses to type. Keep the composer in view around safe-area insets and the software keyboard. Current stored threads have one message body. Extend the existing store, review snapshot, and write flow for persistent replies. Keep existing records readable with no migration of their message content. Follow the review-scoped write authority and existing retry semantics. Test reopening, refresh notifications, late or repeated submissions, and replies on an updated artifact.

Keep the merged React and TypeScript feature structure, Tailwind styling, and Base UI primitives. The implementation covers the approved Inbox with pins. The other prototype options, artifact theme demo controls, and remembered reviewer names stay outside this pass.

## Forge run

Proposed preset is `heavy` with `plan=session impl=medium`. Use a new worktree from merged `main` and carry the reference and design documents into it. Verify the review through the normal local launcher with a fresh profile. Run the build and test gates from the repository root.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
node tests/bridge.mjs
cargo test --locked --target-dir target
cargo build --locked --target-dir target
npm --prefix web run test:e2e
```

Run desktop and narrow touch QA with light and dark artifacts. Cover keyboard focus and recovery, both thread entry points, the open/resolved filters, the reply workflow, and source revisions that move or remove the target. Check the iPhone Safari keyboard and landscape layout on hardware. Record any hardware checks still awaiting verification in the PR.
