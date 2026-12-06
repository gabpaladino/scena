# Scena backlog

## Review interface

The [architecture tour comments](#architecture-tour-comments) informed the
[approved design](DESIGN.md). Use the [runnable prototype](docs/design/neutral-inbox/readme.md)
as a reference for the implementation.

- [x] Implement the Neutral shell, collapsible toolbar, and Inspect toggle with direct selection.
- [x] Implement the Inbox, on-artifact pins, and persistent reply composer.
- [ ] Verify both artifact themes, narrow touch layouts, and keyboard focus in the actual review.
- [ ] Offer an optional display name on open. Identify author and agent messages and credit named reviewers when they resolve a thread.
- [ ] Improve Inspect on nested elements, including headings, text, SVG, and icons inside controls.
- [ ] Give **Post reply** the same alignment and button shape in enabled and disabled states.
- [ ] Provide a visible **Resolve** control to anyone who can read the review.

## Frontend rewrite

The frontend rewrite merged in [PR #1](https://github.com/vmarcosp/scena/pull/1).

- [x] Rewrite the review frontend from the ground up. Break up the single-file
  implementation into feature modules and shared components.
- [x] Use Tailwind CSS for styling and Base UI for component primitives.

## Distribution

- [ ] Choose a license before public distribution.

The [roadmap](docs/product/roadmap.md) covers sharing by link and running a team instance.

## Architecture tour comments

These comments are in posting order and translated into US English. All six were open when
the local review run closed. Review ID `529946a7-7c60-468c-81ed-4fee892ec480`.

Thread `b7d77e35-1312-4531-b0b3-ab1157af7d8e`

> Let's group the improvements based on the comments on the artifact itself.

Thread `5573e247-e125-4abc-9ecb-5b4a59041267`

> We should be able to enter our name once when opening the artifact. We could save it in local storage or something similar.

Thread `649717c0-275a-409c-860c-308211032ffc`

> It looks like the artifact uses the same theme as Scena. The agent should be able to use any colors, right? Scena can keep its default theme.

Thread `3dbe7528-e414-42f4-8a25-a7480c0dc4a5`

> I couldn't figure out how Pick text, Parent, Child, and Overlap work in Inspect.

Thread `5ee11a0f-7a7f-4911-ac7a-cd28f9b510d8`

> The threads UI feels cluttered. There's a lot of information, and we need to rethink how it's organized.

Thread `377fdbd4-8117-4040-8824-40806e107aa5`

> Let's set aside time to refine the Inspect bottom bar.
