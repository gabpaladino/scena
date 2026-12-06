# Design note for the Linen tokens

**Source** [Visual tokens](../../../docs/architecture/visual/tokens.css)

## Findings

- The Linen light frame is `#EEECE4`, the surface is `#FAF8F1`, and the action and selection colors differ.
- Dark Linen uses frame `#20231E`, surface `#2B3128`, action `#B6D8AC`, and selection `#92C28D`.
- The styles define platform sans-serif type and a focus-visible outline tied to the theme's action color.

## Citations

- [Light Linen](../../../docs/architecture/visual/tokens.css#L35) and [dark Linen](../../../docs/architecture/visual/tokens.css#L84) define the color pairs.
- [Shared styles](../../../docs/architecture/visual/tokens.css#L101) apply the focus ring and inherited control type.

## Open gaps

The CSS defines colors. Contrast still needs checks against the implemented shell and both fixture surfaces.
