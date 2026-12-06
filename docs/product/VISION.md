# Scena product vision

Scena is an open-source tool for creating and reviewing interactive artifacts with people and coding agents. The artifact is where the review happens. Authors and their peers can point to what they see, discuss it, and follow changes as they happen.

A technical proposal might have a diagram you can step through. A prototype might have screens you can navigate. A dashboard might let you filter the data behind a chart. Templates can give authors a place to start, and a freeform artifact leaves the rest up to them.

## What stays true

- Authors control their files. An artifact can live in a temporary folder or a repository. Authors can copy it, version it, and open it outside Scena.
- Review threads belong next to the text or element people are discussing. Inspect mode lets reviewers point at a part of the rendered artifact or select a passage. When an edit removes the target, the thread keeps the original context.
- Authors use the coding agent they already work with. At first, the author calls the agent and decides whether to ask for an answer, a proposal, or a change.
- Scena works locally. Over time, peers can join a review from a browser link and see changes live. A team can also run its own Scena instance to store artifacts and comments.

## The first local review

Start with one author, their usual agent, and a technical proposal they want to work through. The author asks for it with `/scena` and opens it in a browser. Say the proposal walks through a service migration. The author steps through the diagram and comments on the cutover step.

> Where do we check whether it's safe to switch traffic?

Back in the agent's chat, the author asks it to address that comment. The agent gets the thread and can tell which step the author meant. It adds the missing check to the proposal, and the open page updates as the files change. The author reads the change and decides whether it answers the comment.

That first workflow is ready when the author can:

1. Create and open an interactive proposal from `/scena` using their usual agent.
2. Comment on part of the proposal and come back to that thread after reopening it.
3. Refer to the comment in chat without having to describe the same part of the page again.
4. See the change on the open page and check it against the original comment.
5. Copy the artifact files elsewhere and use the proposal's main interaction outside Scena.

The first workflow runs on the author's machine. The files and comments stay there. Sharing that same experience with a peer is the next product milestone.

[Scena documentation](../README.md) · [Roadmap](ROADMAP.md)
