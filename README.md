# Scena

Scena is a local-first tool for making and reviewing interactive artifacts with coding agents. You work with your usual agent, open the result in a browser, and leave feedback on the part you mean. The artifact stays an ordinary file you can copy, share, or keep in a repo.

## Where we’re starting

The first release covers one author reviewing a proposal locally. Two editable HTML starters give the agent a head start. The author can pick an element or a passage, leave a comment, ask the agent to address it, and see the result in the live preview. The file still opens outside Scena.

The [implementation record](docs/delivery/local-review/implementation.md) describes what passed verification. Start with the [documentation index](docs/readme.md) for design and decisions, or the [backlog](BACKLOG.md) for upcoming work.

## Build the Linux package

Packaging supports native Linux builds. We verified the package on Linux x86-64. The build
requires Rust, Node.js and npm, GNU tar, and gzip. Scena runs locally with a browser.

```sh
./package.sh
```

Run this from the repository root. The script builds the web interface, embeds it in the Rust
binary, and prints the archive path under `target/`. Platform scripts live in `packaging/`.

## Install on Linux

Open a terminal at the project where you want to use Scena. Set `scena_archive` to the
absolute path of the archive. Then extract it and install the binary and skill.

```sh
scena_package=$(mktemp -d /tmp/scena-package.XXXXXXXX)
tar -xzf "$scena_archive" -C "$scena_package" --strip-components=1
install -Dm755 "$scena_package/bin/scena" "$HOME/.local/bin/scena"
mkdir -p .agents/skills
cp -R "$scena_package/skills/scena" .agents/skills/
export PATH="$HOME/.local/bin:$PATH"
scena --version
```

Create a private absolute profile path in the terminal that launches Codex. Keep the value for both
conversations and any manual Scena commands during the trial.

```sh
export SCENA_PROFILE="$(mktemp -d /tmp/scena-profile.XXXXXXXX)"
chmod 700 "$SCENA_PROFILE"
codex
```

Start Codex CLI at the QA project root. Codex discovers skills under `.agents/skills`.
Use `/skills` to check discovery and type `$scena` in your prompt to invoke the installed skill.
Restart Codex if you installed the skill after starting the session.
[Codex skill discovery](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills)

Ask Codex to copy a starter into a path you choose before editing it. You can also reuse a
standalone HTML file or ask for a new page. Keep the artifact as UTF-8 HTML up to 5 MiB.
Scena also accepts a directory with an `index.html`.
Inline CSS and JavaScript, and embed media as data URLs or inline SVG.
An optional favicon uses `rel="icon"` or `rel="shortcut icon"` with an image data URL in `href`.
Keep external and relative resources, script imports, runtime network requests, and nested documents out.

Open your file or use the packaged fixture to try the Cutover review.

```sh
cp "$scena_package/fixtures/proposal.html" ./proposal.html
scena open ./proposal.html --no-browser
```

Open the printed `file://` URL on the same machine under the same account. The private launcher
connects the browser to Scena on loopback. The owner process stays available after the command or
agent turn exits. Keep the launcher and its contents private.

The review ID identifies the review. Send Codex the full `<review>/<thread>` reference copied
from a thread when you want it to address a comment. The review ID alone can recover the launcher
after a restart. Run the following with the same profile, replacing `REVIEW_ID` with the saved ID.

```sh
scena open --review REVIEW_ID --no-browser
```

To check portability, copy `proposal.html` to a different directory. Run `scena stop` with the
same profile and disable browser network access. Open the copied file directly. Select
**2. Cut over**, then **1. Replicate**. Check that the active button and visible explanation
follow the selection.

## QA in this checkout

Use [`$scena-qa`](.agents/skills/scena-qa/SKILL.md) from the repository root to
generate an artifact and open its authorized HTTP review URL in Playwright MCP.
[`$scena`](.agents/skills/scena/SKILL.md) is already available as a project skill.
The package uses the same skill through the `skills/scena` symlink.

Scena leaves the source HTML where you created it. It stores review state in
`SCENA_PROFILE`, or in `$XDG_STATE_HOME/scena` when that variable is an absolute
path. The fallback is `~/.local/state/scena`. A profile contains `reviews.sqlite3`,
one private `<review-id>.html` browser launcher per review, lock files, and
`owner.json` while the owner is running.

QA puts artifacts, a private profile, and browser evidence under an ignored
`.qa/run.*` directory. Stop the owner with that profile before deleting the run.
Keep the run if you need to reopen the review or inspect its evidence. A new run
and a fresh browser context reset both Scena and browser state.

## Browser smoke test

Run from the repository root. The test opens the built Scena binary's `file://`
launcher with a fresh profile. It checks browsing, posting a comment from Inspect,
and revealing its target.

```sh
npm --prefix web ci
npm --prefix web exec -- playwright install chromium
npm --prefix web run build
cargo build --locked --target-dir target
npm --prefix web run test:e2e
```

## Architecture and review mockups

Open `docs/architecture/index.html` or `docs/architecture/visual/index.html`
directly in your browser.
