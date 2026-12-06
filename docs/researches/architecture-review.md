# Scena architecture gap review

GPT-6.2 Astra reviewed the product documents and POC sources with medium reasoning effort. The pass covered scope, review correctness, deployment, and the first user experience. The Rust and React direction still fits. The release needs two distinct checks.

1. With a clean install and a supported coding agent, complete `/scena` → comment → new chat → look up the thread → edit → reopen. Make sure the agent edits the intended file and preserves unrelated content.
2. On an unmarked artifact, select an interactive element and a text range spanning multiple nodes. After an edit, reopen the correct target or show the original reference and ask for confirmation.

## Before a local release

| Gap | Failure we should test | Proposed contract |
| --- | --- | --- |
| **Inspect can execute the target.** The POC picks on the normal click path and calls `.click()` to jump to an anchor. | Inspect a button, reopen its thread, and reload the preview. The simulator’s traffic share and settings stay the same. | Selection, focus, and highlight are side-effect-free. Restore visual selection by resolving and scrolling to it. Use a separately designed reveal action for artifacts that need it. [POC bridge](../../poc/src/bridge.js) · [POC review UI](../../poc/src/review.js) |
| **The same HTML revision can show a different state.** The health panel changes while its source and anchor stay the same. | Comment on the failing health panel, switch back to healthy, and reopen the thread. The original failure and selected target are still clear. | Keep a bounded snapshot of the selected quote or label and nearby context. An optional view-state label can help. Distinguish a target hidden in the current view from a removed or ambiguous target. Record manual reattachments separately from the original reference. [Simulator](../../poc-ui/html/interactive.html) · [POC revision store](../../poc/src/main.rs) |
| **Threads lack a persisted scope in the POC.** The database query returns all rows for the launched file. | Open two different files with the same name and identical bytes. Comment in both, then restart, copy, move, and delete one. Thread lookup still resolves unambiguously. | Persist artifact and review identities. Scope thread IDs and queries to the review. Define explicit relinking, copy behavior, and temporary workspace cleanup. Give threads a minimal lifecycle the author controls. [POC storage](../../poc/src/main.rs) · [Proposed identity model](../architecture/README.md#comment-anchors) |
| **The install-to-agent workflow is still unproven.** The POC accepts two paths and prints a URL. | Install on a clean profile. Start a review with the actual skill, leave the agent session, and use a new chat to act on a thread by reference alone. Include a headless machine handing off a browser URL. | Pick the first supported agent and platform. Package the skill, CLI, and server together, define process lifetime and a versioned JSON response, and choose an open-source license before release. [POC entry point](../../poc/src/main.rs) · [Roadmap](../product/ROADMAP.md) |

The author controls which operation the agent performs. Treat comments and artifact text as quoted inputs. Make the returned context visible and bounded. Keep bulk DOM, hidden text, and form values outside the default captured context. Document how the local store relates to context sent to the author’s chosen agent provider.

## Runtime and review cases

- **Preview failures.** Test a partial or invalid save, recovery, a broken preview, and a failed comment submit. Make the last accepted preview visible when the new revision cannot load. Keep drafts through retries and prevent duplicate writes.
- **Portable profile.** State what the first preview accepts and what direct offline opening can reproduce. Exercise inline scripts, inline SVG, and a generated one-file export. Report incompatible assets visibly and keep the original artifact file intact. A generated page may offer only a partial source hint.
- **Reattachment.** Test reused IDs, duplicate labels, moved controls, virtualized content, and edits within a text selection. Keep uncertain anchors visible as uncertain. Treat fuzzy matching and replaying artifact state as separate design work.
- **Review UI.** Test nested picking, visible exit to Browse, focus return, 200% zoom, iOS selection handles, and keyboard occlusion in the composer. The visual mockups show placement and behavior with two fixtures. Broad selection and real Safari behavior still need validation.

## Before sharing by link

Track review changes separately from the artifact revision so a new comment can refresh the UI while the HTML stays identical. Test reconnect and conditional polling. Use an independent guest listener with one-review scopes behind HTTPS. Exercise invite redemption, revocation of existing sessions and streams, and suppression of local paths in guest responses. The existing port-forwarded POC provided a demo path. The guest authorization boundary is a separate deliverable.

## Before a team instance

Decide how an existing local review can become a published review, including whether to import its threads and original target references. Teams need export, backups and restore for the database and snapshots, quotas, and account roles. Keep multi-instance storage, agent-triggering mentions, extra starter types, and branding behind the milestones that need them.

## What to learn from the first trials

Try the workflow on two proposals written by people outside the design discussion. Give the agent a thread reference and observe whether the author can verify the change without repeating the location. Watch for unrelated edits, retry friction, and whether people choose to use Scena for the next round. This tests the review loop alongside the authoring experiments. [Product vision](../product/VISION.md) · [Authoring research](artifact-authoring.md)
