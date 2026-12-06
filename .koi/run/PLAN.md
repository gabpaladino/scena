# Scena local review plan

## Problem / request

A reviewer wants to point at the cutover step in a proposal, ask a question, and verify the edit in the same review. A new Codex chat needs enough context from the thread reference alone to find the source and the issue. The HTML remains useful after Scena stops.

This delivery proves the installed loop with an authored anchor first and then proves general Inspect on a second artifact. The release ends when checkpoints A and B both pass. The [local review requirements](../../docs/delivery/local-review/REQUIREMENTS.md) define the journey and acceptance criteria.

## Chosen approach

The local Rust process owns artifact registration, accepted revisions, and review state. One executable provides the CLI and serves the compiled React shell. A review-scoped thread reference works across CLI invocations and Codex conversations. SQLite retains review records and target evidence across restarts.

The browser keeps the artifact in an isolated preview. The bridge measures and highlights what the reviewer selects. The shell owns the composer and review writes. Browse preserves the artifact's normal controls. Inspect can select a control, reveal a thread, or highlight a passage without activating the artifact.

The watcher handles replacement saves and retains the last accepted revision if a candidate fails. Revision changes refresh the frame. Thread changes refresh the shell while the current artifact stays in place. A stale draft keeps its text until the reviewer selects a target in the current revision.

## Reasoning & alternatives

An authored anchor gives checkpoint A a known target so we can isolate the risk in installation, process lifetime, persistence, and the new-chat handoff. The first prototypes show what a portable artifact can do. They also showed that replaying a click can change a simulator and that queries need a persisted review scope. We use the prototypes as fixtures and evidence while the production entry points enforce these boundaries.

General Inspect adds evidence that a DOM path or matching quote alone cannot provide. A nearby duplicate or a changed runtime label can make a target ambiguous while the original comment still makes sense. We keep the original context and allow a deliberate reattachment. Automatic resolution requires a unique match supported by the evidence.

Chromium can repeat save, retry, state, and selection cases in the browser suite. The installed Codex workflow needs a real authenticated conversation, and native selection handles and the software keyboard need a physical iPhone. The orchestrator can delegate the installed loop to QA. The final checkpoint waits for the tester’s physical device result.

## Key decisions

- **Install and runtime.** Package the Linux executable with the built UI, the Codex skill, and two editable starters. Verify installation in a clean Scena profile with authenticated Codex CLI. Bundling the UI keeps Node in the build environment. The CLI prints the review URL and the local owner can stop the loopback process explicitly. A live process can serve multiple reviews after an agent turn ends.
- **Identity and missing source.** A copy or an independently opened new source path gets a separate review, even when the names and bytes match. A moved or deleted source leaves the old review, threads, and accepted preview accessible with a source-unavailable status. Relink follows this delivery. Independent identities keep a copy from bringing another review's comments with it.
- **Supported file and context sizes.** Start at 5 MiB of HTML, 256 Unicode characters of target label, 2,000 of quote, and 256 on each side of nearby context. Keep capture bounded and indicate truncation in the composer and saved evidence. A reviewer should know which part of a long passage the agent will receive.
- **Manual reattachment.** In B, provide an explicit confirmation after the reviewer picks a new target in the current revision. Store it as the current attachment and preserve the original reference. This gives the reviewer control when the evidence no longer supports one match.
- **Local test and release boundaries.** The browser suite is part of the delivery. At B, the orchestrator coordinates the physical iOS check, confirms an operator, and selects a private temporary test path while Scena remains bound to loopback. Guest links, team hosting, collaboration, and public distribution are later work. Choose a license before publication.

## Success criteria

- **A — installed local loop.** On Linux, install into a clean Scena profile and use the actual skill with Codex CLI. Create the proposal, open a review from a terminal without automatic browser launch, and comment on the authored Cutover anchor while its action state stays the same. Give only the thread reference to a new authenticated conversation. Inspect the CLI's versioned JSON, verify the intended edit and live update, then resolve and reopen the thread. Record server lifetime, separate reviews for equal files, restart and source-unavailable recovery, and offline use of the copied HTML after Scena stops.
- **B — general Inspect.** Use an unmarked second artifact with nested markup, inline SVG, and a control whose visible context changes without a file edit. Verify element and multi-line range selection, conservative handling of moved, removed, hidden, or competing targets, manual reattachment, and stale draft recovery. Record Chromium checks for interaction, keyboard and focus, viewport changes, and the Linen shell around light and dark content. Record physical iOS Safari evidence for tap, scroll, native selection handles, and the software keyboard. Bring three artifacts ready to open: a document, the interactive proposal, and a generated unmarked artifact. The tester also generates a fresh artifact with the installed skill.

## Open questions

At checkpoint B, the orchestrator confirms the physical iOS operator and the private test path.
