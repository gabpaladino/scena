# Local review requirements

This is the first Scena delivery. An author should be able to make an artifact with their coding agent, leave feedback where it belongs, and verify the agent’s edit in the same review. The author should still have a useful file when they close Scena. [Vision](../../product/VISION.md) · [Roadmap](../../product/ROADMAP.md)

## Who we’re building for

- **Author** creates and edits a technical artifact with a coding agent. They use the browser to review a draft and decide when to ask the agent for a change.
- **Agent** creates the artifact, opens the review through the skill, and reads a thread when the author refers to it. It edits the source in the author’s workspace.

For the first install test, plan around Codex CLI on Linux. The skill format stays portable. The browser workflow is tested independently, including touch and mobile Safari. The host may invoke the Scena skill with a different syntax. We use `/scena` as the name of the workflow in product examples.

## The journey

1. **Start fresh.** The author installs the local binary and Scena skill. They ask their agent to make a technical proposal for a service migration. The agent uses the interactive starter and creates `index.html` in the project or a temporary folder chosen for the task.
2. **Open the review.** The agent opens the artifact through the CLI and returns a browser URL. The author can open it themselves, including when the agent runs in a terminal without a browser.
3. **Try the proposal.** The author uses the rollout controls in Browse. They then enter Inspect to select the **Cutover** step and comment, “Where do we check whether it’s safe to switch traffic?” They can also select a specific quoted passage.
4. **Hand off the thread.** The author copies or refers to the thread in agent chat. In a fresh conversation, the agent can use that reference to recover the file, target, and question with enough context to act.
5. **Verify the change.** The agent adds the missing check. The open page updates. The author opens the thread, checks the change against the original issue, and marks it resolved if it is addressed. The author can reopen it if needed.
6. **Return or take the file.** The review survives reopening and restarting Scena. The author can copy the HTML to another folder and use the main interaction offline with Scena stopped.

## Required behavior

| ID | Requirement | Acceptance |
| --- | --- | --- |
| LR-01 | Install and open | From a clean Linux profile, install the binary and skill, invoke Scena in the supported agent, and open a browser URL. The review remains usable when the agent turn exits. |
| LR-02 | Create and keep the artifact | Ship two editable HTML starters with the skill. Open a compatible existing file too. The author owns the result, and its main interaction works from a copied file offline. |
| LR-03 | Browse and inspect | Browse leaves the artifact’s controls functional. Inspect lets the reviewer select an authored anchor, an unmarked rendered element, or a multi-line text range through nested inline elements. Mouse, keyboard, and touch can reach the selection and exit flows. |
| LR-04 | Preserve what the reviewer selected | Save a bounded original label or quote and its displayed revision. Selecting and reopening a target leave the artifact’s action state intact. The original context remains clear when the target moves, disappears, becomes hidden, or has competing matches. |
| LR-05 | Persist and scope threads | Two artifacts with the same file name and bytes have independent reviews. Restarting keeps each thread and its open or resolved state. Opening a copy does not inherit another review’s comments. |
| LR-06 | Read a thread in a fresh agent chat | Give the agent only the thread reference. The CLI returns versioned JSON for the correct review, original context, current target status, and useful source hints. The agent treats comments as quoted data and acts at the author’s request. |
| LR-07 | Keep the review open during edits | An atomic save updates the iframe and preserves the composer. If the draft targets an older revision, keep its body and let the author pick again. A failed preview update or comment submission has a visible recovery path. Retrying a comment creates one thread. |
| LR-08 | Keep the review surface separate | The HTML executes inside an isolated preview. Review UI, credentials, and writes stay in the shell. Changes in content and appearance inside the artifact leave the shell usable. |
| LR-09 | Apply Linen on desktop and phone | Floating Browse, Inspect, and Threads actions stay easy to reach. Opening the thread panel leaves room to see the selection. A dark simulator and a light document keep their own appearance. |

The supported profile gives reviewers access to rendered elements and text exposed in the preview document. Canvas, images, video, and separate frames are selectable as elements. Finer selection inside those surfaces can use a later integration. [Inspect behavior and coverage](../../product/REVIEW_UI.md)

## Two release checks

**A. Installed local loop.** Run the full journey above on a real proposal using an explicit anchor. Start from a clean profile. Prove persistence, review isolation, thread lookup from a new chat, source edits, and offline portability. Test the daemon lifetime and URL handoff from a terminal without a browser.

**B. General Inspect.** Use the same workflow on a second artifact with unmarked elements and text spanning nested elements. Test a moved target, a removed target, two plausible matches, a stale draft, and a control whose label or context changes without a file save. Inspect and jumping to a thread must leave the control’s state intact. Use Chromium for repeatable local checks and a real iOS Safari run for touch, text handles, scrolling, and the software keyboard.

Use the two checks as separate checkpoints. The local delivery is complete when both pass. Record human validation separately from automated runs. [Gap review](../../researches/architecture-review.md)

## Following milestones

Guest invites and live peer updates come with review by link. Workspace accounts, immutable publishing, and shared storage come with the team instance. The local author can create and resolve a thread in this release. Multi-person replies and agent mentions follow collaboration work. A public release also needs the project’s open-source license.
