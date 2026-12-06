# Scena review interface

A reviewer should be able to point to what they mean. A comment keeps the target or quote with its conversation. Opening the thread takes the reviewer back to the same context when Scena can still find it.

The next interface uses a grayscale shell, a collapsible toolbar, and an Inbox with pins on the artifact. The shipped local review still uses Linen, separate Browse and Inspect controls, and a compact Threads panel. [Design system](../../DESIGN.md) · [Decision](../architecture/adr/0007-neutral-inbox-review-interface.md) · [Runnable prototype](../design/neutral-inbox/readme.md)

## Use the artifact and select a target

With Inspect off, the artifact behaves like an ordinary web page. The reviewer can use its controls, step through a diagram, scroll, or copy text.

1. Turn on **Inspect**. With a mouse, Scena outlines the best visible target under the pointer and shows its label. Prefer the named button over an icon inside it. Use a text block or meaningful region when it is the better target.
2. Click or tap to lock the outline. A click on an artifact action now selects the target. Preserve normal scroll gestures. On a keyboard, show focus inside the preview and let Enter select a focusable target.
3. To comment on a passage, drag across the text or use native touch selection handles. Offer **Pick text** on touch if the handles are hard to reach. Keep the quote with the draft. Draw separate outlines for each line of a range when the preview can measure it.
4. Choose **Comment** to open the composer. Return focus to the toolbar when leaving Inspect with Escape. Turning Inspect off restores the artifact’s normal controls.

Use one Inspect toggle. The approved toolbar leaves target choice to the picker. The shipped toolbar still exposes **Parent**, **Child**, and **Overlap**.

## Follow a conversation

The toolbar’s **Threads** control shows the number of open threads. When the Inbox opens, show search, Open and Resolved filters, and excerpts that help the reviewer choose a thread. Show numbered pins for visible open threads. Skip pins covered by review chrome. The list still reaches threads below the fold or with missing targets.

Selecting a thread or pin opens the same conversation. Show the attached quote or target above messages. The target link reveals the artifact at that position and provides a way back to the Inbox. Show **Target removed** when the original anchor is gone. The drawer can close while leaving pins visible.

Keep the reply field below the messages and the submit button on its own row. Disable posting while the field is empty. Put Resolve, Reopen, and Copy reference in the thread menu. Offer Undo after a status change. Keep draft text when a reviewer leaves a thread and returns.

Use a bottom-right drawer on desktop. On phones, keep the drawer at the bottom and the toolbar directly above it. Let the reviewer change drawer height with a grip or a labeled button. When the software keyboard opens, keep the reply and submit controls within the visible viewport. Preserve the safe-area insets and avoid moving focus into a field just because the reviewer opened a thread.

## Selection coverage

| Target | Behavior |
| --- | --- |
| Visible HTML elements | Pick using a pointer, touch, or keyboard. Optional authored anchors improve reattachment. |
| Text in the preview | Keep the native range, including text across multiple nodes in the same document. |
| Inline SVG | Pick visible diagram shapes and text exposed in the preview DOM. |
| Canvas, image, video, or nested frame | Pick the containing element. |
| Hidden or unmounted content | Show the current state. Let the reviewer navigate to the target when the artifact can reveal it. |

Keep a thread attached when the revised artifact still provides enough evidence for its target. If several targets match, preserve the original label or quote and show **Needs review**. If the target disappears, show **Target removed**. Keep the draft text through revisions and ask the reviewer to pick a target in the current revision when necessary. [Selector evidence and resolution](../architecture/readme.md#comment-anchors)

## What we need to verify in the implementation

- Pick a nested control, unmarked element, multiline passage, and SVG node without activating the artifact.
- Verify tap, scroll, native selection handles, keyboard focus, and Escape in Chromium and on iOS Safari.
- Open Inbox, pin, and target links after moving, duplicating, or removing the target. Test both palette extremes and a visually dense artifact.
- Keep drafts and their context through live reload. Check the drawer with the phone keyboard open and beside the artifact on desktop.
- Confirm the artifact still works outside Scena.
