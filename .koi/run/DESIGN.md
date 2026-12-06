# Scena local review design contract

The first local release follows the [local review design](../../docs/delivery/local-review/DESIGN.md#visual-contract), the [review interface](../../docs/product/REVIEW_UI.md), and [ADR 0006](../../docs/architecture/adr/0006-linen-review-interface.md). This contract applies to the review shell and its selection overlay.

## Atmosphere

Linen frames the artifact with warm, neutral surfaces and compact controls. The artifact takes the largest available area and keeps its own type, colors, layout, and theme.

## Color

Use the Linen values in the [visual tokens](../../docs/architecture/visual/tokens.css).

| Role | Light | Dark |
| --- | --- | --- |
| Frame | `#EEECE4` | `#20231E` |
| Panel | `#FAF8F1` | `#2B3128` |
| Canvas | `#FFFFFF` | `#171D17` |
| Border | `#D3CDBF` | `#535C4C` |
| Text | `#292B24` | `#F4F5ED` |
| Muted text | `#555849` | `#C2CBBD` |
| Action and focus | `#2C624A` | `#B6D8AC` |
| Action background | `#E1EEE5` | `#3B523B` |
| Text on action | `#FFFFFF` | `#162819` |
| Selection | `#648C65` | `#92C28D` |
| Success | `#296044` | `#B3D6AD` |
| Warning | `#855023` | `#F0C38B` |

Use a contrasting outer stroke on the selection outline. Show thread and target states with text or an icon as well as color.

## Typography

Use the platform sans-serif for shell text, controls, and the composer. Keep labels short. Allow long titles, breadcrumbs, and quotes to wrap within their surfaces.

## Layout principles

- Float Browse, Inspect, and Threads near the bottom of the artifact area. Keep the footer clear of device safe areas.
- Put threads in a compact side panel on desktop and a collapsible bottom panel on phones. Reserve space for the panel and keep the target visible above the composer.
- Use spacing steps of 8, 12, 16, and 24 CSS px. Keep touch controls at least 44 by 44 CSS px where space allows.
- At 200% zoom and with the phone keyboard open, keep the composer and its actions reachable. Let the reviewer collapse threads to regain preview space.

## Component feel

- Browse preserves native interaction and scrolling. Inspect offers distinct element and text controls and a visible return to Browse.
- On hover, show the element outline and a short label without shifting the preview layout. Click or tap locks the pick without executing the artifact action. A scroll or unfinished tap keeps the selection unchanged.
- Make parent, child, and overlapping targets reachable. Offer keyboard target navigation and visible focus. Enter confirms a target and Escape returns to Browse. Return focus to the relevant shell control when the panel closes.
- Keep desktop drag selection and native touch handles in text mode. Draw a separate rectangle for each line and show the quote in the composer.
- Show an element breadcrumb or a quote with the composer. Keep the draft when the reviewer changes selection mode. If the revision changes, keep the body and ask for a new pick.
- Scroll to and outline a reachable target when its thread opens. For uncertain matches show **Needs review**. For removed targets show **Target removed**. Preserve the original label or quote in both cases.

## Motion stance

Keep hover, lock, and focus feedback immediate. Follow the system reduced-motion preference for shell movement and automatic scrolling.

## Implementation checks

- Use the light document and dark simulator to verify outline contrast, visible focus, and toolbar reach. Keep the shell usable at narrow widths and 200% zoom.
- On physical iOS Safari, check tap, scroll, native text handles, safe-area spacing, and the software keyboard. Record that evidence with checkpoint B.
- Keep review controls outside the artifact. Show the necessary target, status, and action labels. Reserve branding for the later design work.

## Sources

- [Local review design notes](designs/01-local-review-design.md)
- [Review interface notes](designs/02-review-ui.md)
- [Linen decision notes](designs/03-linen-adr.md)
- [Visual mockup notes](designs/04-visual-mockups.md)
- [Linen token notes](designs/05-linen-tokens.md)
