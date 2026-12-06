# Scena review interface

A reviewer should be able to point to the thing they mean. Inspect lets them select a visible element or a passage of text in the artifact, including a page written without Scena anchors. An authored anchor improves the odds that the comment finds the same target after an edit.

## The review surface

The artifact gets the largest surface. Scena supplies a floating toolbar, a selection overlay, and a thread panel. Linen gives the workspace warm neutrals and a green selection color. Artifact pages keep their own type, color, dark mode, and layout. The brand can be decided once this interaction feels right. [Linen decision](../architecture/adr/0006-linen-review-interface.md)

```text
Desktop
+----------------------------------------------------------------+
| Artifact title                                                 |
+-----------------------------------------------+----------------+
|                                               | Threads        |
| Artifact in its own styles                    | #3 Cutover     |
|                                               |                |
|        [ highlighted button ]                | Comment        |
|        Diagram > Cutover > Button             | [Post comment]  |
|                                               |                |
+-----------------------------------------------+----------------+
            [ Browse   Inspect   Threads ]

Phone
+----------------------------------+
| Artifact title                   |
+----------------------------------+
| Artifact                         |
| [ highlighted target ]           |
|                                  |
+----------------------------------+
| Selected target         Parent   |
| [Comment]              [Cancel]  |
+----------------------------------+
     [ Browse  Inspect  Threads ]
```

Use a compact thread panel on desktop and a bottom panel on phones. On phones, reserve room to see the selection above the composer and let the reviewer collapse the panel to regain space. The overlay uses contrasting outlines so it stays legible against the artifact’s own colors. Attach a short label and show the selected breadcrumb or quote in the thread panel.

### Initial interface tokens

These values give the layout a starting point. Check them against both a paper-like document and a dark interactive mockup.

| Role | Starting value |
| --- | --- |
| App background and panels | `#EEECE4` and `#FAF8F1` in light mode, with `#20231E` and `#2B3128` in dark mode. |
| Primary and secondary text | `#292B24` and `#555849` in light mode. Use the platform sans for the interface. |
| Selection and focus | `#2C624A` for actions and `#648C65` for a light-mode selection outline. Use a contrasting outer stroke and pair thread states with text or an icon. |
| Spacing and density | 8, 12, 16, and 24 px steps. Keep touch controls at least 44 by 44 CSS px where space allows. |

## Browse and Inspect

**Browse** lets the artifact behave like an ordinary web page. A person can step through a diagram, use controls, scroll, or select and copy text.

**Inspect** is a deliberate switch to picking a comment target. The experience uses Figma’s precision in nested content and the browser inspector’s immediate hover outline. Scena can offer those interactions around an actual running page. [Figma layer selection](https://help.figma.com/hc/en-us/articles/360040449873-Select-layers-and-objects) · [Chrome Inspect mode](https://developer.chrome.com/docs/devtools/inspect-mode/)

### Pick an element

1. Enter Inspect and move the pointer over the artifact. Scena outlines the element, shows a short label such as **Button · Cut over**, and leaves the preview layout in place.
2. Click or tap to lock the outline. In this mode, a click on an artifact action selects the target. Scrolling and gestures that did not finish as a tap leave the selection alone.
3. Use the breadcrumb to move between a label, its control, and its parent section. When elements overlap, offer the candidates under the pointer or touch point. Prefer a meaningful visible container when the deepest node is just an icon or wrapper.
4. Choose **Comment** to open the composer with the target attached. Opening an existing thread highlights its target and scrolls it into view when reachable.

On a phone, tap to show the outline and give the reviewer a chance to refine the target before composing. Keep a visible **Cancel** or **Exit Inspect** action. On a keyboard, provide focusable target navigation, a way to select a parent or child, Enter to confirm, and Escape to return to Browse. Keep focus predictable when it crosses the iframe and returns to the composer.

### Pick text

A reviewer can select a word, sentence, or passage spanning inline elements. Keep native drag selection on desktop and native selection handles on touch. Offer **Comment on selection** for a non-empty range. Show the quote when the composer opens. Highlight each line of a multi-line selection with its own rectangle.

Expose a distinct text-picking action in Inspect so a click meant to lock an element and a drag meant to select text have clear outcomes. Let a reviewer switch from an element to text without losing their draft. Returning to Browse restores the artifact’s normal controls.

## Selection coverage

| Target | Behavior |
| --- | --- |
| Visible HTML elements | Pick by pointer, touch, or keyboard using the rendered page. Optional authored anchors improve reattachment. |
| Text in the preview | Select a browser text range, including words across multiple nodes inside the same document. |
| Inline SVG | Pick visible diagram shapes and text elements the preview exposes in the DOM. |
| Canvas, image, video, or nested frame | Pick the containing element. Fine-grained targets inside drawn pixels or a separate document can use an artifact-specific integration later. |
| Hidden or unmounted content | Show the current state or let the reviewer navigate to the target when the artifact exposes a way to reveal it. |

If an edit moves a target and its evidence still identifies it, keep the thread attached. If the evidence is ambiguous, keep the original label or quote with **Needs review**. If the target disappears, show **Target removed**. A composer that spans a revision change keeps its text and asks the reviewer to pick a target in the current revision. [Selector evidence and resolution](../architecture/README.md#comment-anchors)

## What we need to verify

- Pick a nested icon, its button, and its container without changing the artifact’s state.
- Pick an unmarked element, a multi-line quote, and an SVG diagram node.
- Verify tap, scroll, native selection handles, keyboard focus, and Escape. Test iOS Safari directly alongside Chromium.
- Reopen a thread after moving the same target, duplicating nearby text, removing an element, or changing the viewport.
- Keep drafts and their context through a live reload. Confirm the same artifact still works outside Scena.
