# Design note for the visual mockups

**Source** [Review mockups](../../../docs/architecture/visual/mockups.html)

## Findings

- The preview is the dominant surface. The floating toolbar is near the bottom and accounts for the safe area.
- On a wide viewport the panel occupies a separate column. On a narrow viewport it occupies a row below the preview.
- The toolbar marks the active mode and indicates whether Threads is expanded. Closing Threads returns focus to its control.
- The mockup uses an inner colored stroke and an outer contrasting stroke. The overlay ignores pointer input and draws each rectangle in a text selection.
- A light document and a dark rollout simulator exercise the same shell.

## Citations

- [Shell and panel layout](../../../docs/architecture/visual/mockups.html#L10) contains the layout styles and media queries.
- [Toolbar controls](../../../docs/architecture/visual/mockups.html#L144) shows the navigation labels and states.
- [Preview overlay](../../../docs/architecture/visual/mockups.html#L393) demonstrates geometry for these fixtures.

## Open gaps

The mockup uses a fixed set of inspectable nodes. Its demonstrations do not establish general element or range coverage.
