# Implement the Neutral Inbox review interface

The [requirements diff](requirements-diff.md) maps `main` at `7b057a2` to the approved interface. Use the [runnable prototype](index.html), [review behavior](../../product/review-ui.md), and [design system](../../../DESIGN.md) for the interaction and visual details. Build on the React and TypeScript feature modules, Tailwind styles, and Base UI primitives merged in PR #1.

## Proposed delivery

```text
Current checkout
  |
  +-- Agree on the reply contract and test fixtures
  |
  +-- Backend agent ---- Rust, SQLite, HTTP, CLI, runtime checks --+
  |                                                              |
  +-- Frontend agent --- Neutral UI, preview bridge, web checks --+
                                                                 |
                                                  integrated build
                                                                 |
                                     independent review + QA -> fixes
                                                                 |
                                                       one Forge PR
```

Run one Forge heavy with two parallel implementers. Create the feature branch in the current checkout after approval. The backend agent owns the store, service, owner lookup, runtime tests, and the thread-reference skill. The frontend agent owns `web/`, the injected `src/preview-bridge.html`, and browser and bridge tests. The orchestrator owns the shared contract, integration, staging, commits, and final gates. Route cross-boundary changes through the orchestrator before editing files from the other assignment.

Agree on payloads, status codes, version behavior, and a common test fixture before editing production code. The frontend agent can use intercepted replies and snapshots in browser tests while the backend agent verifies the same contract over real HTTP. Keep fixtures and interception in the test harness. Treat fixture results as component and contract evidence. Run the installed workflow against the actual server after integration.

Use `plan=session impl=medium` for both implementation assignments. While agents edit, isolate their checks to their own files and test inputs. I coordinate commands that build shared assets, build the embedded bridge, start the product, or use the same profile. Run independent review and QA against the same integrated head, then repeat affected checks after fixes.

### Delivery decision

The sequential option from the independent review relied on merging the reply runtime first. Parallel implementation keeps that independently testable contract and lets the interface start immediately. One integrated PR keeps the final review and device check on the same product version. Revisit Junji/Yokai if compatibility requires a staged migration or if the design changes the deployment or isolation boundaries.

## Architecture contracts

### Backend · Local reply persistence

- Keep the original comment in the thread row. Propose an additive replies table with a foreign key to `(review, thread)`, a stable reply ID, a server timestamp, and deterministic append order. Existing threads load with an empty reply list. Keep existing references, attachments, and lifecycle states readable from an old profile.
- Add `POST /api/reviews/{id}/threads/{thread}/replies` with a client-generated attempt ID and a bounded plain-text body. Use the existing review-scoped write authority. Scope deduplication to the review and thread. Repeating the same attempt with the same body returns the accepted reply. Reusing the attempt with different content returns a conflict. Insert the reply and bump the review version in one transaction, then notify through the existing event stream. A retry leaves the version and reply count intact.
- A reply addresses the conversation. It can be added after an artifact edit or on a resolved thread. Replying leaves the target and lifecycle alone. Keep revision guards on new anchored comments and replacement attachments.
- Add ordered replies to the browser snapshot. Add them to the existing version 1 owner lookup under `quoted_content.replies`, with the original `quoted_content.body` and other fields intact. Update the Scena thread-reference instructions to treat replies as quoted data. Use real timestamps and a neutral local reviewer label in the interface. The archived names and initials illustrate a conversation. Reviewer names, identities, and collaboration remain separate backlog work.

#### Reply contract for both agents

| Case | Expected behavior |
| --- | --- |
| Request | Send `{ "attempt": "<uuid>", "body": "<plain text>" }` with the existing review bearer token. Reject a blank body or a body over 8,192 Unicode code points. |
| Accepted write or exact replay | Return HTTP 200 and `{ "id": "<stable id>", "body": "<plain text>", "created_at": "<UTC timestamp>" }`. An exact replay returns the same values. |
| Errors | Use 400 for invalid content, 401 for missing or wrong review authority, 404 for a missing thread within that review, and 422 for an attempt reused with different content. Reuse the service's existing request parsing. |
| Snapshot and owner lookup | Each snapshot thread has `replies` in append order and the original thread fields. The owner lookup exposes the same ordered reply objects in `quoted_content.replies`. A legacy thread has an empty array. |
| Refresh and retry | An accepted append increments the review version and broadcasts an update. Exact replay leaves the version intact. A timed-out client keeps its draft and retries with the same attempt and body. |

Use the [shared wire fixture](../../../tests/fixtures/reply-contract.json) for the request and reply shape. The running service assigns its own reply ID and timestamp.

[Store](../../../src/store.rs) · [Service](../../../src/service.rs) · [Scena skill](../../../skills/scena/SKILL.md)

### Frontend · Shell, preview and conversation

- Keep review navigation and drafts in the shell. Track the selected thread by its stable ID. Use list, conversation, reveal, and compose states to drive the drawer and focus. Preserve the list query, filter and scroll on Back. Keep draft and pending attempt state scoped to the review and thread so a late response cannot erase a newer draft or change a different conversation.
- Extend the production preview bridge for best-effort target selection and native text gestures. Reuse the existing evidence capture, matching, and reveal logic. Check that selecting a control suppresses activation in Inspect and preserves normal interaction in Browse. Keep preview lifecycle, recovery and attachment evidence accessible.
- Add a bounded geometry exchange for open-thread pins using the current target and the existing conservative resolver. Use current viewport geometry without scrolling or changing artifact state. Clip or suppress pins where the artifact, toolbar, or drawer would obscure them. Recompute on scroll, layout and revision changes. Invalidate old results on preview generation, document, or target changes. Validate messages against the current frame, origin, generation, document and request. Keep the geometry in the browser. The shell renders the pins and owns all writes.
- Keep explicit Reveal separate from pin measurement. Use the visible artifact area when revealing and keep a way back to the Inbox. Verify that hiding the drawer leaves pins accessible and that focus returns to a visible control if the original pin disappears.
- Use the shared reply contract for posting and refresh. Keep the draft on failure and reuse its attempt when retrying the same submission. Show connection and write failures in the shell. Keep Resolve, Reopen, and Undo synchronized with the latest thread state.

[Shell entry](../../../web/src/review/review-app.tsx) · [Bridge](../../../src/preview-bridge.html) · [Message validation](../../../web/src/preview/preview-protocol.ts) · [Isolation decision](../../architecture/adr/0003-isolated-preview.md)

## Verification

Run the existing gates against the integrated changes. Extend the current runtime suite for reply authority, a pre-change database without the replies table, racing submissions, reply replay and conflict, version changes, restart, and owner lookup. Extend the bridge and browser suites for Inspect gestures, stale geometry, and the installed Inbox flow. Use the [requirements checks](requirements-diff.md#acceptance-cases) for QA.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
node tests/bridge.mjs
cargo test --locked --target-dir target
cargo build --locked --target-dir target
npm --prefix web run test:e2e
```

Run desktop and narrow touch QA through the actual launcher with a fresh profile. Chromium and narrow WebKit complement the physical iPhone pass. Use a private device connection and disposable profile. Confirm that the test connection supports Safari's secure-context APIs and preserves the owner's loopback and admission rules. [Scena QA](../../../.agents/skills/scena-qa/SKILL.md)

On a physical iPhone in Safari, record the model and iOS version and check these flows in the running review.

1. Expand the toolbar and enter Inspect. Tap and scroll around an interactive control. Keep its normal activation available when Inspect is off.
2. Select a wrapped passage using the native handles or **Pick text**. Verify the saved quote and its target. Close the Inbox and open the conversation from its pin.
3. Switch between the drawer sizes in portrait and landscape. Focus **Reply** and scroll the message list with the keyboard open. Post the reply, reopen the review, and verify it persists.
4. Verify toolbar and composer placement against the safe areas. Record the result separately from viewport emulation.
