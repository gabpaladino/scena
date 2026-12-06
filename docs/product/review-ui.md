# Scena review interface

A reviewer should be able to point to what they mean. A comment keeps the target or quote with its conversation. Opening the thread takes the reviewer back to the same context when Scena can still find it.

The review uses the Graphite shell, a collapsible toolbar, and an Inbox with pins on the artifact. Set an optional display name in the dialog when opening a review. To change it later, open **Preview options**. The browser remembers the choice for the same review origin. [Design system](../../DESIGN.md) · [Decision](../architecture/adr/0007-neutral-inbox-review-interface.md)

## Use the artifact and select a target

With Inspect off, the artifact behaves like an ordinary web page. The reviewer can use its controls, step through a diagram, scroll, or copy text.

1. Turn on **Inspect**. Scena draws a translucent highlight and label on the best visible target under the pointer. The highlight moves between targets, or snaps to each one when reduced motion is on. A heading, paragraph, or diagram shape can be selected inside a larger section. A button's icon selects the button itself.
2. Click or tap to lock the outline. A click on an artifact action now selects the target. Preserve normal scroll gestures. On a keyboard, show focus inside the preview and let Enter select a focusable target.
3. To comment on a passage, drag across the text or use native touch selection handles. Offer **Pick text** on touch if the handles are hard to reach. Keep the quote with the draft. Draw separate outlines for each line of a range when the preview can measure it.
4. Choose **Comment** to open the composer. Return focus to the toolbar when leaving Inspect with Escape. Turning Inspect off restores the artifact’s normal controls.

## Follow a conversation

The toolbar’s **Threads** control shows the number of open threads. When the Inbox opens, show search, Open and Resolved filters, and excerpts that help the reviewer choose a thread. Show numbered pins for visible open threads. Skip pins covered by review chrome. The list still reaches threads below the fold or with missing targets.

Selecting a thread or pin opens the same conversation. Show the original quote when it adds context. Use **Show on artifact** in the thread menu to reveal the location and return to the Inbox. Show **Target removed** when the original anchor is gone. The drawer can close while leaving pins visible.

If evidence is incomplete in the same revision, a dashed pin can mark a unique authored anchor or the exact element selected in the open preview. The marker is approximate. After a revision change, Scena requires corroborating evidence to show a pin. The thread remains available in the Inbox.

Keep the reply field below the messages and the submit button on its own row. The button stays in place while disabled. Use **Resolve** or **Reopen** in the conversation header. Anyone who can read the local review can change its thread status, and Scena offers Undo. **Copy reference** remains in the thread menu. The copied reference gives the agent access to the stored location evidence. Keep draft text when a reviewer leaves a thread and returns.

Replies stay with the conversation across reloads and artifact revisions. Posting on a resolved thread keeps it resolved. The conversation labels author messages **Author** and messages written through the owner CLI **Agent**. Older messages show **Reviewer** when their source is unknown. The CLI includes attribution and replies in the same lookup as the original comment.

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
