# Design note for the review interface

**Source** [Scena review interface](../../../docs/product/REVIEW_UI.md)

## Findings

- Desktop uses a compact side panel. On a phone, the bottom panel leaves room above it for the selection.
- The shell uses a platform sans-serif, spacing steps of 8, 12, 16, and 24 px, and touch controls at least 44 by 44 CSS px where space allows.
- Browse preserves ordinary page behavior. Inspect has distinct element and text picking actions. The composer shows the breadcrumb or quote.
- A text range uses native selection and a rectangle for each line. Enter confirms a keyboard target and Escape returns to Browse.

## Citations

- [The review surface](../../../docs/product/REVIEW_UI.md#the-review-surface) defines layout, density, and contrast.
- [Browse and Inspect](../../../docs/product/REVIEW_UI.md#browse-and-inspect) describes selection, keyboard interaction, and focus.
- [Selection coverage](../../../docs/product/REVIEW_UI.md#selection-coverage) describes supported targets and unresolved states.

## Open gaps

The browser tests still need to confirm iOS text handles and focus across the frame boundary.
