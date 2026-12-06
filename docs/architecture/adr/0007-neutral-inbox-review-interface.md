# ADR 0007 — Neutral Inbox review interface

**Status** Accepted. Supersedes [ADR 0006](0006-linen-review-interface.md).

## Context

The Linen release put review modes and target refinement in the toolbar. During review, the artifact competed with the colored shell, the extra Inspect actions were hard to understand, and the thread panel was hard to scan. We compared toolbar and thread prototypes before choosing the next design.

## Decision

Use a grayscale shell and preserve the artifact’s own appearance. Use a collapsible icon toolbar with one Inspect toggle, then let the reviewer select a target directly. Pair a searchable Inbox with numbered pins on the artifact. Place the drawer under the toolbar and keep replies available at the bottom of the conversation.

Graphite uses dark surfaces, near-square corners, and gray focus and active states. Violet marks the Inspect target and its label. Hover moves the Inspect highlight between targets. The display name opens in a modal dialog. The artifact still sets its own color scheme.

## Consequences

The [design system](../../../DESIGN.md), [review behavior](../../product/review-ui.md), and [Neutral Inbox prototype](../../design/neutral-inbox/readme.md) document the current interface and the original layout decision. Local replies use the same review authority as comments. Preview isolation and review authority follow [ADR 0003](0003-isolated-preview.md) and [ADR 0005](0005-deployment-modes.md).
