# Neutral Inbox follow-ups

The first desktop pass surfaced four changes. Deliver them in the current checkout through one Forge heavy pass. Implement Inspect and the review runtime in parallel. Integrate the interface, run independent review and browser QA, then commit and push to `main`.

| Change | Acceptance |
| --- | --- |
| Attribution | Offer an optional display name on review open. Remember it in the browser for reviews on the same origin. Show Author for browser posts made with the author capability and Agent for authenticated CLI posts. Keep existing messages readable and use Reviewer when their source is unknown. |
| Inspect | Pick meaningful descendants inside general containers, including focusable tab panels and authored sections. Prefer the owning control when its icon or decoration is hit. Preserve visible evidence, ordinary Browse actions, and native text selection. |
| Reply style | Keep the primary submit button in the same position with a defined shape and a visible disabled style. Enable it only when the draft can be posted. |
| Resolve | Place Resolve in the conversation header. Any reader on the review's origin can resolve or reopen. Show the name or role of the person who resolved the thread. Keep comment, reply, and attachment writes scoped to the author or verified local agent. |

## Boundaries

- Review names are optional display labels. The server assigns attribution from the authenticated channel. It records Author on browser posts and Agent on owner CLI posts. A reader can supply a display name on a status change. That name grants no write capability.
- The CLI can post to an explicit authored anchor and reply by full thread reference. Keep the existing lookup shape and add actor metadata. An agent's anchor hint is incomplete until the browser can corroborate the location.
- Limit reader writes to an exact same-origin request on the local review's lifecycle endpoint. Preserve Host and Origin admission and review scoping. A copied standalone HTML artifact continues to work outside the review shell.

Verify installation entry points with one author browser, one reader browser, and the CLI. Check named and unnamed authors, agent comments and replies, old records, and persistence after restart. Exercise reader Resolve, Reopen, and Undo and confirm that reader comment and reply writes still fail. Run desktop and narrow browser checks in Chromium and WebKit. [Review interface](../../product/review-ui.md) · [Review authority](../../architecture/adr/0005-deployment-modes.md)
