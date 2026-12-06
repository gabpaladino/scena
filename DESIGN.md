---
name: Scena Graphite
description: The Graphite design for the Scena review interface.
colors:
  frame: "#171719"
  panel: "#202023"
  field: "#17171a"
  border: "#3b3b42"
  field-border: "#66666c"
  focus: "#b5b5bb"
  text: "#f1f1f3"
  muted: "#aeafb9"
  action: "#eeeef0"
  on-action: "#19191c"
  hover: "#2c2c2f"
  active: "#363639"
  pressed: "#444447"
  disabled: "#92929f"
  disabled-action: "#b5b5ba"
  on-disabled-action: "#47474b"
  avatar: "#383840"
  avatar-alt: "#2f2f37"
  accent: "#a4aaff"
  accent-ink: "#19192a"
  selection-fill: "#8b91ff24"
  scrim: "#08080b77"
typography:
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    lineHeight: 1.4
  control:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.8125rem"
    lineHeight: 1.42
  conversation:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.875rem"
    lineHeight: 1.43
  excerpt:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.75rem"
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
  control: "2px"
  surface: "3px"
spacing:
  control-gap: "2px"
  toolbar-gap: "6px"
  shell-inset: "10px"
  drawer-padding: "11px"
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
    rounded: "{rounded.surface}"
  thread-panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.surface}"
---

# Design System: Scena Graphite

## Overview

Graphite is the dark shell around the artifact. The artifact controls its own typography, colors, layout, and color scheme. The floating toolbar and drawer leave most of the artifact visible during review.

Use the toolbar to inspect the artifact or open the Inbox. Pins and Inbox rows open the same conversation. [Decision](docs/architecture/adr/0007-neutral-inbox-review-interface.md) · [Review behavior](docs/product/review-ui.md)

## Colors

Use graphite surfaces, near-white primary actions, and gray for active controls. A gray outline marks keyboard focus, with a dark outline on filled primary buttons. Disabled primary buttons use a light gray fill and a dark label. Use the field border token for input edges and the divider token for surfaces and separators.

Reserve violet for Inspect outlines and labels. The Inspect fill uses 14% violet opacity. A violet outer stroke and a dark inset stroke keep the edge readable on light and dark artifacts.

## Typography

Use the platform sans. Set the composer at 15 px on desktop and 16 px on phones and touch devices. Set messages at 14 px and Inbox excerpts at 12 px. Use a smaller size for timestamps and pin numbers.

## Layout

Use a bottom-right drawer on desktop and a bottom drawer at 660 CSS px and below. Keep the artifact visible above it. On phones, offer a drag grip and an accessible size control. Use safe-area insets and size to the visible viewport when the keyboard is open. Keep the composer and its submit action reachable, including when the keyboard reduces the space for messages.

## Elevation & Depth

Give the toolbar, drawer, and menus a thin edge and a short shadow. Pins use a smaller shadow. The display name dialog dims the artifact with a 47% graphite backdrop and a 5 px blur.

## Shapes

Use 2 px corners for controls, fields, labels, and pins. Use 3 px for the preview, toolbar, drawer, menus, and dialog. Keep action targets at least 44 × 44 CSS px.

## Components

### Floating review controls

- The collapsed toolbar shows a small chevron at the bottom edge. The face is 21 px tall inside a 48 × 44 px target. The chevron remains the rightmost control in the expanded bar. Give every icon button an accessible name and a visible focus state. Show its tooltip on fine-pointer hover and keyboard focus. Fade the tooltip over 140 ms.
- **Inspect** toggles between picking a target and using the artifact normally. Hover shows the best available target, its label, and a translucent fill. When the target changes, the highlight moves to the new box over 230 ms. Scroll, resize, and locked selections use the measured box immediately. Click, tap, or activate a focusable target to select it. Prefer a named control or meaningful text or region over a decorative child.
- In Inspect, keep native drag selection on a precise pointer. On touch, try the native selection handles and provide **Pick text** as a fallback. Show **Comment** with a speech bubble and plus icon beside the selected element or passage. Preserve normal activation outside Inspect.
- **Threads** opens the Inbox and shows the number of open threads. Keep the toolbar directly above the drawer while it is open. Move keyboard focus back to a visible control when a surface closes.

### Inbox and pins

Show open threads as numbered pins where their targets are visible. Keep pins clear of the toolbar and drawer. The Inbox provides search, Open and Resolved filters, and a stable way to reach a thread whose pin is off-screen. Close the drawer to read the artifact with pins still visible.

Open the conversation on its messages. Show the source quote when it adds context. Label author and agent messages. Keep the reply composer at the bottom. Stack the field and **Post reply** button. Keep the button in the same position when disabled. Align it to the right on desktop and use the full width on phones. Put **Resolve** or **Reopen** in the conversation header and offer Undo. Put **Show on artifact** and **Copy reference** in the overflow menu.

### Display name

On first use, offer an optional display name. Open the same dialog from **Preview options**. Keep focus in the dialog while open and return it to the toolbar on close. Leave the touch keyboard closed until the reviewer taps the field.

### Motion

Use 180 ms for control feedback and a 70 ms press. Fade in the drawer without moving its bounds. When the reviewer opens a thread or returns to the Inbox, fade in the new content over 160 ms. The header and reply controls stay in place during the fade. Open the display name dialog over 220 ms and close it over 140 ms. The label follows the Inspect box as it moves. Use immediate state changes when the reviewer requests reduced motion.

## Do's and Don'ts

- Do let the artifact choose its own theme.
- Do verify focus and selection against light, dark, and visually dense artifacts.
