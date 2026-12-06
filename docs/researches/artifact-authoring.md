# Helping agents make good artifacts

Scena needs to make a quick document easy and give agents room to build an unusual artifact. The research points to a short authoring workflow, two editable examples, and references loaded only when they help. The file format and review behavior can be consistent while the layout, voice, and interaction vary with the job.

We looked at public authoring instructions, rendering and export contracts, accessibility guidance, annotation tools, and our own POCs. The product conclusions here are recommendations for Scena.

## What the tools teach

| Reference | What it does | What Scena can use |
| --- | --- | --- |
| **Claude Code Artifacts** | The regular artifact path publishes a static HTML or Markdown file. Markdown gets a styled view. HTML can include CSS and JavaScript within the hosted preview’s policy. The workflow can update an existing URL. [Claude Code artifact docs](https://code.claude.com/docs/en/artifacts) | Keep the authoring format simple. Let a browser document span reading and interaction. Treat hosting, review, and publishing as services around the file. |
| **Anthropic’s builder skill** | The public builder uses a component scaffold for complex work and bundles the result into a single HTML file. The skill describes a concrete authoring recipe. [Builder skill source](https://github.com/anthropics/skills/blob/ef740771ac901e03fbca3ce4e1c453a96010f30a/skills/web-artifacts-builder/SKILL.md) | Give the agent a working start and define the output it hands back. Keep authoring tool choices independent of the preview format. |
| **Anthropic’s frontend design guidance** | The official plugin asks the agent to choose a visual direction from the task, then carry it through typography, composition, and interactions. [Frontend design skill](https://github.com/anthropics/claude-plugins-official/blob/main/plugins/frontend-design/skills/frontend-design/SKILL.md) | Make the design decision explicit once. For Scena, a review memo might choose a quiet editorial direction while a prototype might follow the product it depicts. |
| **Open Artifacts Page** | An agent can write a freeform HTML page. The Page guidance supplies focused references for design, charts, and diagrams. Its specialized Docs and Design types use structured formats for their dedicated editors. [Page docs](https://open-artifacts.ai/docs/types/page/) · [Docs format](https://open-artifacts.ai/docs/skills/docs/) · [Design format](https://open-artifacts.ai/docs/skills/design/) | Use optional references for an open format. A dedicated editor format earns its schema when we know which editing capability people need. |
| **Agent Skills** | The skill specification supports a main instruction file, references, and bundled assets. Agents can load detailed material as needed. [Agent Skills specification](https://agentskills.io/specification) | Keep the core workflow short. Put the two copyable files in assets and link to specific guidance from the step that needs it. |

These references suggest we can standardize the work the agent does and still leave it room to design. A starter can supply a usable table or control. The request decides whether that part survives.

## Start from what the reader needs to do

Use the author’s goal, the audience, and the evidence to decide the shape. Learn those from the prompt, repo, or existing artifact. Ask for missing context when it changes the result. Give the first viewport to the purpose of the artifact. Put supporting material where the reader expects to find it. [GOV.UK design principles](https://www.gov.uk/guidance/government-design-principles) · [Writing for GOV.UK](https://www.gov.uk/guidance/content-design/writing-for-gov-uk)

| Reader’s job | Useful starting form | A concrete test of the result |
| --- | --- | --- |
| Understand a decision | Document with a recommendation, evidence, trade-offs, and the decision still open. | A reader can explain the recommendation and say what they’re being asked to decide. |
| Follow a system or a process | Labeled nodes, clear direction, and an ordered explanation. Add a stepper when exploring a step reveals a consequence. | A reader can follow an input through the system and explain what happens when a step fails. |
| Rehearse a workflow | A mockup focused on one scenario with enough states to complete that scenario. | The reader can enter the flow, make the decision, and see a result or recovery. |
| Compare values or investigate data | A table for exact values, a chart for a pattern, and a control when a change in inputs answers a real question. | The reader can find a value or see how the comparison changes under another assumption. |
| Show change over time | A timeline or sequence. Animate when movement, order, or cause and effect is meaningful. | The reader can pause or replay if the sequence requires it. Reduced-motion mode preserves the explanation. |

Treat a chart or diagram as part of the explanation. Label units, key nodes, and direction close to the data. Use a brief text alternative for a relationship someone cannot see. A graph can use an annotated line for a trend, bars for magnitude comparisons, or a table for precise values. Choose based on the question the reader has. [Chart types and use cases](https://www.datawrapper.de/blog/chart-types-guide) · [WAI complex images](https://www.w3.org/WAI/tutorials/images/complex/)

## Give the agent defaults it can replace

**Start with finished examples.** A readable memo shows hierarchy, pace, and how an open decision can look. A working simulator shows how a control, diagram, and feedback fit together. Each example gives the agent ordinary HTML and CSS it can trim, move, or replace.

**Give the brief a small visual vocabulary.** Ask the agent to pick a surface, a text hierarchy, a spacing scale, and one way to signal emphasis. If the author supplied existing product screens, let them drive the mockup. For a document, let the topic and reading context drive the typography and density. For an explainer, use color to distinguish pieces of the mechanism. These choices belong to the artifact.

**Give interactive work observable results.** Name controls after the action and give each meaningful action a result. Use native controls and semantic headings when they fit. Add empty, blocked, error, or reset states when the scenario can reach them. Explain what to do next in a blocked state. A simulated control should be clear about which inputs and outcomes are fixtures. [WAI authoring practices](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

**Keep examples editable and grounded.** Show a short migration memo and a working rollout flow, with clearly labeled sample values. For a real task, use the author’s facts and repository material. Flag unknowns as assumptions or open decisions. A design can be ambitious with typography, composition, diagrams, or motion while still opening as ordinary HTML.

**Use a small rendered check.** Read the result at a narrow and a wide viewport. Exercise the main interaction with keyboard and touch where relevant. Look for clipped text, lost focus, ambiguous states, and meaning carried only by color. Open a copy offline and check that the main content or interaction still works. A screenshot helps assess what feels legible and purposeful. An interaction check tells us what works.

## How this fits into the skill

The main skill can ask the agent to identify the reader’s job, pick the form, choose a visual direction, build, verify, and return the preview and source path. Each step has an observable outcome. For example, the verify step should identify the control exercised or the reading state checked. The document and interactive references can each provide a few concrete review questions rather than a single universal style guide.

Load more detail when the request needs it.

- **Document or memo.** Summary placement, headings, readable line length, tables, decisions, links to evidence, and printing.
- **Diagram or chart.** Labeling, text equivalents, visual encodings, units, and what the reviewer can inspect.
- **Mockup or simulator.** One complete workflow, meaningful example states, responsive controls, and a short list of interactions to verify.
- **Existing review.** Read the original thread, preserve IDs that retain their meaning, and check the live artifact after editing.

Our stable requirements are portability, explainable states, and a working review flow. Composition, theme, visual intensity, and technology used during authorship remain choices the agent can make with the author.

## Selecting the result for review

Figma shows why selection benefits from two levels. A user can point quickly and then refine their selection among nested or overlapping items. Chrome’s picker offers immediate feedback about which DOM element will be selected. Scena can use the same interaction ideas for a narrower task. The reviewer sees what a comment will attach to and can change the selection before submitting. [Figma layer selection](https://help.figma.com/hc/en-us/articles/360040449873-Select-layers-and-objects) · [Chrome Inspect mode](https://developer.chrome.com/docs/devtools/inspect-mode/)

Text needs a different kind of target. The browser Selection API can capture a range that spans text nodes. Its bounding rectangles describe which lines to highlight. W3C Web Annotation describes using a quote with prefix and suffix, and explains why text offsets are sensitive to document edits. Hypothesis also describes a sequence of matching strategies as a page changes. For Scena, start with unique matches we can explain and preserve the original target when the evidence is ambiguous. [Selection API](https://developer.mozilla.org/en-US/docs/Web/API/Selection_API) · [Range rectangles](https://developer.mozilla.org/en-US/docs/Web/API/Range/getClientRects) · [Web Annotation selectors](https://www.w3.org/TR/annotation-model/#selectors) · [Hypothesis engineering note](https://web.hypothes.is/blog/fuzzy-anchoring/)

At the preview boundary, hit testing and text capture belong inside the iframe. The SPA handles selection intent and posts review writes. Standard browser behavior gives us a starting point for normal HTML, text, and inline SVG. We should test nested nodes, replacement on rerender, multi-line text, and the touch selection UI in real mobile browsers. [DOM hit testing](https://developer.mozilla.org/en-US/docs/Web/API/Document/elementsFromPoint) · [Scena review interface](../product/REVIEW_UI.md)

## What we learned from our POCs

Two agents built the same fictional migration brief and simulator in different ways. The hands-on controls included healthy and degraded traffic, advancement through checkpoints, and rollback. We verified browser behavior, offline copies, and a comment on the same health-gate anchor in both implementations. The Astro comparison also showed how static output can depend on a separate stylesheet and how an explicit inline build changes portability. [UI POC results and sources](../../poc-ui/README.md)

The POCs show that simple web output can handle the first set of documents and interactions. The agents chose different layouts. Comparable authoring cost and token usage remain open. The comment prototype used authored anchors. We still need to test ordinary elements, text ranges, and real Safari touch behavior.

## Evaluate the skill against real prompts

Use an engineering decision brief, an interactive system walkthrough, a clickable product mockup, and a decision-oriented data view. Include one follow-up that asks the agent to act on a review thread and keep surrounding content intact.

For each prompt, compare a freeform run, a run with only starter files, and a run with the starter plus the proposed guidance. Keep the model, request, source material, and tool budget consistent. Compare the result in the browser and the source afterward. Look for the main job getting done, an intentional reading or interaction hierarchy, dependable controls, and a simple follow-up edit. Check anchors, offline behavior, and mobile layout independently. Time and tokens can help compare effort if collected under the same conditions.

The most useful signal is repeated failure on a real task. If agents repeatedly scramble a decision memo, improve the document example or the reference that gets read for memos. If mockups all look alike, vary the subject and preserve the freedom to replace the starter. Move an instruction into the main skill when it reliably changes the result across artifact types.
