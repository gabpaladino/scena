---
name: Scena Neutral
description: The design for the Neutral Scena review interface.
colors:
  frame: "#ededed"
  panel: "#fafafa"
  field: "#f1f1f1"
  border: "#d2d2d2"
  text: "#171717"
  muted: "#505050"
  action: "#242424"
  active: "#e5e5e5"
  on-action: "#ffffff"
  avatar: "#dedede"
  avatar-alt: "#e9e9e9"
  selection-dark: "#111111"
  selection-light: "#fcfcfc"
typography:
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    lineHeight: 1.4
  control:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.875rem"
    lineHeight: 1.42
  conversation:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.9375rem"
    lineHeight: 1.43
  excerpt:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.8125rem"
    lineHeight: 1.35
  quote:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.8rem"
  tooltip:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.75rem"
    lineHeight: 1.25
  metadata:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.6875rem"
rounded:
  pin-tip: "3px"
  label: "4px"
  control: "6px"
  pin: "7px"
  popover: "8px"
  viewport: "9px"
  panel: "11px"
spacing:
  control-gap: "2px"
  toolbar-gap: "8px"
  shell-inset: "10px"
  drawer-padding: "13px"
components:
  button:
    textColor: "{colors.action}"
    rounded: "{rounded.control}"
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.control}"
  comment-field:
    backgroundColor: "{colors.field}"
    rounded: "{rounded.control}"
  review-toolbar:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
  thread-panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
---

# Design System: Scena Neutral

## Overview

The approved review interface uses a grayscale Scena shell around the artifact. Let the artifact keep its own typography, colors, and layout. Give it the largest area on the screen. The floating toolbar and thread drawer should leave enough of the artifact visible to follow the conversation.

The review frame gives the artifact the full viewport. The floating icon toolbar opens Inspect and the Inbox. Pins and Inbox rows open the same conversation. [Decision](docs/architecture/adr/0007-neutral-inbox-review-interface.md) · [Review behavior](docs/product/review-ui.md) · [Prototype](docs/design/neutral-inbox/readme.md)

## Colors

Use the system color scheme for Scena and let the artifact choose its own theme. Use grayscale fills for hover and pressed states. Add visible keyboard focus and use text or an icon for status. Draw both a dark and a light stroke around a selected target so the outline remains visible across artifact colors. The prototype reverses their order for its dark artifact.

| Role | Light | Dark |
| --- | --- | --- |
| Frame | `#ededed` | `#1a1a1a` |
| Toolbar and drawer | `#fafafa` | `#242424` |
| Fields | `#f1f1f1` | `#2c2c2c` |
| Dividers | `#d2d2d2` | `#545454` |
| Text | `#171717` | `#f2f2f2` |
| Secondary text | `#505050` | `#c2c2c2` |
| Action and focus | `#242424` | `#ebebeb` |
| Hover and pressed fill | `#e5e5e5` | `#3c3c3c` |
| Text on primary action | `#ffffff` | `#181818` |
| Author initials | `#dedede` | `#444444` |
| Alternate initials | `#e9e9e9` | `#383838` |

## Typography

Use the platform sans. Set the composer at 16 px, desktop messages at 15 px, and inbox excerpts at 13 px. Use a smaller size for timestamps, pin numbers, and tooltips.

## Layout

Use a bottom-right drawer on desktop and a bottom drawer at 660 CSS px and below. Keep the artifact visible above it. On phones, offer a drag grip and an accessible size control. Use safe-area insets and size to the visible viewport when the keyboard is open. Keep the composer and its submit action reachable, including when the keyboard reduces the space for messages.

## Elevation & Depth

Use a soft neutral shadow where the toolbar or drawer floats over the artifact. Pins use a tighter shadow so their numbers stay readable near the target.

## Shapes

Use 11 px corners on the toolbar and drawer, 9 px on the viewport, 8 px on popovers, 6 px on controls and fields, and 4 px on short target labels. Round the pins at 7 px with a 3 px corner at their tail. Keep action targets at least 44 × 44 CSS px.

## Components

### Floating review controls

- The collapsed toolbar shows a small chevron at the bottom edge. The face is 21 px tall inside a 48 × 44 px target. The chevron remains the rightmost control in the expanded bar. Give every icon button an accessible name and a visible focus state. Show its tooltip on fine-pointer hover and keyboard focus. Use a subtle 110 ms transition in both directions and skip motion when the reviewer requests reduced motion.
- **Inspect** toggles between picking a target and using the artifact normally. With a mouse, hover shows the best available target and its label. Click, tap, or activate a focusable target to select it. Prefer a named control or meaningful text or region over a decorative child.
- In Inspect, keep native drag selection on a precise pointer. On touch, try the native selection handles and provide **Pick text** as a fallback. Show **Comment** beside the selected element or passage. Preserve normal activation outside Inspect.
- **Threads** opens the Inbox and shows the number of open threads. Keep the toolbar directly above the drawer while it is open. Move keyboard focus back to a visible control when a surface closes.

### Inbox and pins

Show open threads as numbered pins where their targets are visible. Keep pins clear of the toolbar and drawer. The Inbox provides search, Open and Resolved filters, and a stable way to reach a thread whose pin is off-screen. Close the drawer to read the artifact with pins still visible.

Open the conversation on its messages. Show the source quote when it adds context. Label author and agent messages. Keep the reply composer at the bottom. Stack the field and **Post reply** button. Keep the button in the same position when disabled. Align it to the right on desktop and use the full width on phones. Put **Resolve** or **Reopen** in the conversation header and offer Undo. Put **Show on artifact** and **Copy reference** in the overflow menu.

## Do's and Don'ts

- Do let the artifact choose its own theme.
- Do verify focus and selection against light, dark, and visually dense artifacts.
