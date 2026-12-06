# Install Scena on Linux

Use the archive for your Linux architecture. The archive includes the review shell in the executable.
Scena runs locally with a browser. Node and npm are build dependencies.

From a clean QA project, extract the archive and install the binary and complete skill.
Set `scena_archive` to the absolute path of your archive before running these commands.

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
export SCENA_PROFILE="$(mktemp -d /tmp/scena-checkpoint-a.XXXXXXXX)"
chmod 700 "$SCENA_PROFILE"
codex --version
codex
```

Start Codex CLI at the QA project root. Codex discovers skills under `.agents/skills`.
Use `/skills` to check discovery and type `$scena` in your prompt to invoke the installed skill.
Restart Codex if the skill list predates the install. Record the CLI version at checkpoint A.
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
