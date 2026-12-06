# ADR 0003 — Isolated browser preview and bridge

**Status** Accepted

## Context

Artifacts can include active JavaScript. Review actions need a trusted surface, and opening a thread must leave the artifact’s state intact. The first review prototype used a synthetic click to reveal a target. Reopening a thread could run the same action as clicking the artifact’s control.

## Decision

The browser renders a revision as a separate HTML document in an iframe with an opaque origin and a restrictive content policy. Rust adds a small bridge to the preview response. The author’s files remain the editable source and the browser can open them standalone.

The bridge measures and highlights targets, captures bounded visible context, and scrolls to matches. Picking and jumping never activate the artifact’s controls. The SPA validates the frame, preview session, and message shape. It owns comment submission and review credentials. Keep artifact network and navigation limits separate from the permission checks on review writes.

## Consequences

The artifact keeps its own layout and interaction in Browse. Scena can offer Inspect without rendering the document inside React. A published application that handles arbitrary uploads needs a dedicated content origin and corresponding access policy.
