# Scena artifact authoring study

We gave two coding agents the same fictional service migration. Each made a decision memo and an interactive rollout simulator. One used standalone HTML. The other used Astro with a reusable layout. Each agent chose its own visual direction, so compare the reading and interaction experience separately from the amount of code.

The [authoring specification](../docs/product/ARTIFACT_AUTHORING.md) records the current choice for Scena’s starters. This study records how we got there.

## Open the examples

Run these commands from the repository root.

```sh
npm --prefix poc-ui/astro ci
npm --prefix poc-ui/astro run build
python3 poc-ui/serve.py
```

Open the URL printed by the server. Choose **Decision memo** or **Rollout simulator** to see both versions. **Open full page** gives each example the full viewport. **Source** opens its entry file.

Both simulators start with 5% of traffic on the new service. Healthy conditions allow an advance to 25% and then 100%. Degraded conditions block the advance. Rollback returns traffic to 0%. The numbers are fixtures for the comparison.

## What the POC showed

| Measure | Standalone HTML | Astro 7.4.14 |
| --- | --- | --- |
| Editable source | [Document](html/document.html), [simulator](html/interactive.html), [47-line CSS starter](html/starter.css) | [Document](astro/src/pages/document.astro), [simulator](astro/src/pages/interactive.astro), [shared layout](astro/src/layouts/ArtifactLayout.astro) |
| Authoring setup | Browser and text editor | Node and npm for the build. A browser runs the output. |
| Shared defaults | Each example includes a copy of the starter CSS. | Both pages import the same layout and base CSS. |
| Delivered document | 6,756 bytes | 5,184 bytes |
| Delivered simulator | 15,066 bytes | 13,535 bytes |
| Unique source lines for these examples | 660 across the examples and starter | 560 across pages, layout, and styles, plus 25 configuration lines |

Both variants passed the desktop and mobile Chromium checks. We opened the four examples side by side and used the two simulators in the original Rust review prototype. On each simulator we changed traffic health, advanced through the gates, rolled back, and submitted a comment on the health section. The JSON response returned the same `health-gates` anchor in both. Each copied simulator also worked offline over `file://`. WebKit validation is pending because its browser process could not launch on this machine.

We built the Astro simulator again with default CSS and script processing. In an iframe served over HTTP, the generated page fetched a separate stylesheet and worked. When we copied just that HTML file and opened it offline, the controls still ran, but the stylesheet was missing. The checked-in Astro profile uses `inlineStylesheets: "always"` and a script with `is:inline` to produce one file per example.

The line and byte counts describe these two implementations. The agents made different layout choices and we did not record comparable token usage. Both examples use browser-native controls and scripts. A hydrated framework island and a larger component library would need their own test.

## How similar tools do it

### Claude Code

Claude Code's regular artifact publish flow takes a local HTML or Markdown file. It publishes a static page and can update the same URL. Markdown gets a formatted document view. Interactive HTML can include inline CSS and JavaScript. The runtime applies a strict CSP with specific allowances for fonts, CDN scripts, and declared capabilities. Claude Code also documents reading comments and republishing from a session. These features sit around the artifact's source. [Claude Code artifact docs](https://code.claude.com/docs/en/artifacts) · [Agent SDK Artifact tool](https://code.claude.com/docs/en/agent-sdk/typescript)

Claude.ai also offers purpose-built document, design, spreadsheet, and motion experiences. Its help center describes source access and exports by type. Separately, Anthropic publishes a builder skill for complex web artifacts. That skill scaffolds React, Tailwind, and shadcn/ui, then bundles the result into one HTML file. It describes an authoring recipe. The public skill is evidence for the recipe. [Claude Artifacts](https://claude.com/features/artifacts) · [Artifact help](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them) · [Anthropic's builder skill](https://github.com/anthropics/skills/blob/ef740771ac901e03fbca3ce4e1c453a96010f30a/skills/web-artifacts-builder/SKILL.md)

### Open Artifacts

The Open Artifacts project at open-artifacts.ai stores artifacts as local files. Its freeform Page type serves an `index.html` and nearby assets through a daemon on an isolated origin. Agents can write a complete page with their own tools. The Page skill gives design guidance and lets authors request host capabilities such as a small database. That database and the surrounding review features depend on the host. [v0.24.0 source](https://github.com/openartifactsai/open-artifacts/tree/v0.24.0) · [Page documentation](https://open-artifacts.ai/docs/types/page/) · [Page design guidance](https://github.com/openartifactsai/open-artifacts/blob/v0.24.0/artifact-types/page/artifact-type/reference/design.md)

Its specialized formats are more structured. Docs stores a tree of editable blocks in JSON. Design stores a canvas plus HTML artboards and can reuse installed design tokens and components. A custom type can package an editor, a manifest, a skill, and structured content. That structure earns its keep when users need editing features specific to the format. [Docs format](https://open-artifacts.ai/docs/skills/docs/) · [Design format](https://open-artifacts.ai/docs/skills/design/) · [Custom types](https://open-artifacts.ai/docs/custom-types/)

Two other repos use the same name. The mayfer repo compiles JSX in the browser with esbuild-wasm and loads dependencies from CDNs. The coda0HQ repo is a Cloudflare publishing workflow for HTML and Markdown. Those are separate projects. [mayfer](https://github.com/mayfer/open-artifacts) · [coda0HQ](https://github.com/coda0HQ/open-artifacts)

## What this means for Scena

Start with a self-contained HTML preview and two copyable starters. Give the document starter a strong type scale, usable tables, and a print stylesheet. Give the interactive starter a few good controls, a diagram example, and reduced-motion defaults. Keep the markup and CSS editable so a starter can become something else. The skill can choose a starter based on the request and then check the result in a browser.

Astro is useful when the author wants layouts, Markdown, or components shared across multiple artifacts. It emits static files and can use plain browser scripts or hydrated components as needed. A static build can contain separate assets. Moving a build between URL prefixes needs a compatible base path. Double-clickable export is a separate property to verify with the copied file. [Astro layouts](https://docs.astro.build/en/basics/layouts/) · [Astro script processing](https://docs.astro.build/en/guides/client-side-scripts/#script-processing) · [Astro base](https://docs.astro.build/en/reference/configuration-reference/#base) · [Browser module restrictions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules#troubleshooting)

Keep the Rust preview interface centered on ordinary web output. The author can keep an Astro project as editable source and pass its static build to Scena. That lets the first milestone run without an artifact build tool. Shared layouts can justify an Astro starter once the team has examples that actually reuse them.
