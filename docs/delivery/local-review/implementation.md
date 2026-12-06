# Scena local review implementation

## Delivered scope

The Scena 0.1.0 Linux archive contains the release executable with the review shell embedded,
the Codex skill with two editable HTML starters, and the standalone Cutover fixture.
The archive copies the [Cutover fixture](../../../tests/fixtures/proposal.html) to `fixtures/proposal.html`.
The package was built and tested on native x86-64 Linux. It supports authored anchors,
ordinary rendered elements, and native text ranges. Review state persists across owner
restarts. The local run closed after the installed workflow, Chromium suite, and operator review.

## Install and use

Run `./package.sh` from the repository root. The command installs locked web dependencies,
builds the shell, and compiles the release binary with `cargo build --locked --release` for the
native Rust target. It writes `target/scena-0.1.0-linux-x86_64.tar.gz` on the tested host.

The archive includes the public README. The [installation guide](../../misc/howto-install.md)
covers binary and skill installation. The [local review guide](../../misc/howto-local-review.md)
covers shared `SCENA_PROFILE`, same-machine browser handoff, and opening a copied HTML file offline. For authors who want to start from an example, the skill
includes `assets/document/index.html` and `assets/interactive/index.html`.

## Implementation decisions

- The archive orders entries by name, uses UID and GID 0, and sets timestamps to the Unix epoch.
  Directories and the executable use mode 0755. Other files use 0644. Gzip omits the name and timestamp.
- The HTML validator accepts a link favicon with only the relation `icon` or legacy `shortcut icon`.
  The URL must declare an image media type. The existing preview policy allows embedded images via
  `img-src data:`. Resource checks continue to reject external dependencies.
- The owner-private profile stores reviews separately from their source HTML. An equal-byte copy opens
  a separate review. If the owner restarts, `scena open --review <review-id> --no-browser` issues a fresh
  launcher for the existing review. The source can be unavailable while the retained preview and
  threads remain accessible. See the [local review design](design.md) for the review model.
- The shell stores the original target and revision with each comment. Confirming a replacement
  updates the current attachment. In CLI JSON, `attachment_revision` identifies that attachment,
  and `current_revision` identifies the accepted source. Older anchor-only threads use their
  original target until a reviewer confirms a replacement.
- Text Inspect captures verified rendered characters across inline nodes. A selection with no
  verifiable characters cannot supply a quote. Element Inspect can still record that host with
  incomplete evidence and an optional reviewer label.

## Verification evidence

### Build and gate

| Item | Recorded value |
| --- | --- |
| Source | Phase 02 working tree based on `7a5703f42730056367e96bd09b3fd39e2a58528b` |
| Target | `x86_64-unknown-linux-gnu`, Omarchy 4.0.3, Linux 7.2.3-arch1-3, glibc 2.44 |
| Toolchain | rustc and Cargo 1.98.1, Node 26.8.1, npm 11.19.0, GNU tar 1.35, gzip 1.14-modified |
| Archive | `target/scena-0.1.0-linux-x86_64.tar.gz` |
| SHA-256 | `fec8e8cb5016cf35a996a6b660151d8a92aa32d97d28f732e307acb3572f00ae` |
| Browser | Headless Chromium 152.0.7977.82 with ChromeDriver 152.0.7977.82 |

The verification commands ran from the repository root with loopback access and all exited 0.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
node tests/bridge.mjs
```

Cargo passed one unit test and 15 integration tests. The portable input test opened a valid PNG
favicon through the CLI. Rejections covered external and relative icons, non-image or malformed
media types, and non-icon or mixed relations. Acceptance and rejection both preserved source bytes.

### Archive and installed browser smoke

Two runs of `./package-linux.sh` produced archives that matched under `sha256sum` and `cmp`.
The archive listing showed normalized modes, ownership, and timestamps. After extraction, the
installed binary matched the release build, the installed skill matched the source skill, and
the fixture matched the repository copy.

The temporary install used these commands from the repository root. The recorded `qa` path names
one isolated run. Use a fresh `mktemp -d /tmp/scena-p2.XXXXXXXX` directory for a repeat.

```sh
qa=/tmp/scena-p2.5coyOjAE
archive="$PWD/target/scena-0.1.0-linux-x86_64.tar.gz"
mkdir -p "$qa/package" "$qa/project/.agents/skills"
tar -xzf "$archive" -C "$qa/package" --strip-components=1
install -Dm755 "$qa/package/bin/scena" "$qa/install/bin/scena"
cp -R "$qa/package/skills/scena" "$qa/project/.agents/skills/"
```

The installed browser suite ran from the QA project. It gave Scena an absolute, disposable
mode-0700 profile and used a separate working directory under `/tmp`. The Scena subprocesses used
the installed bin directory as their entire `PATH`. Neither `node` nor `npm` resolved there.
Chromium and ChromeDriver used the host test environment. The harness opened the printed private
`file://` launchers and reached the embedded shell after each open command exited.

- Copies of both installed starters and the independent `existing.html` reached **Ready**. The
  memo rendered its table and decision. The simulator advanced, blocked advancement on degraded
  traffic, and reset by keyboard. Chromium decoded the existing file's embedded PNG.
- Browse switched the packaged proposal copy to Cutover and back to Replicate. Inspect, posting,
  and revealing the Cutover thread kept Replicate active. Version 1 lookup matched the full thread
  reference, original anchor and label, comment, revisions, and canonical path.
- An equal-byte copy opened with a separate review and an empty thread list. After stopping the
  owner, launcher recovery reopened the original review with the source unavailable. Lookup
  confirmed lifecycle changes after resolving and reopening the retained thread.
- The full Chromium suite passed. After the installed binary stopped Scena, the harness confirmed
  the owner’s loopback port refused connections. Chromium opened a fresh copy of the packaged
  fixture via `file://` with ChromeDriver's network emulation set to offline. A loopback probe
  remained reachable from the host and failed in Chromium. Cutover and Replicate each activated
  the correct control and showed the corresponding section.

### Checkpoint A checklist for P3

- [x] Record the package SHA-256, commit, Linux target, `codex --version`, browser version, and
  disposable profile setup. Install the archive in a clean QA project. Start a fresh authenticated
  Codex CLI conversation and invoke `$scena` to generate a migration proposal in the author's workspace.
- [x] Use the installed binary to run `scena open <path> --no-browser`. Open the printed URL from
  the same machine, exit the first agent turn, and confirm the review still works.
- [x] In Browse, switch steps and return to Replicate. Inspect Cutover and post “Where do we check
  whether it’s safe to switch traffic?” Confirm that posting and revealing keep Replicate active.
  Copy the full thread reference from the shell.
- [x] Start a second authenticated conversation in the same project and profile. Invoke `$scena`
  with only the thread reference as review context and ask Codex to address the comment. Capture
  the sanitized versioned lookup. Verify the source path, original target, and the edit that adds
  the missing check to the intended file. Verify the live preview, then resolve and reopen the
  thread in the shell.
- [x] Open an equal-byte copy and check that it has a separate review with no original thread.
  Restart Scena and recover the original review and thread using the same profile.
- [x] Copy the artifact to a new directory, stop Scena, and disable browser network access. Open
  the copy directly and verify its main interaction. Save sanitized evidence for both conversations
  with launcher contents, credentials, and private source details removed.
- [ ] Record the orchestrator’s checkpoint A sign-off.

### Checkpoint A result

#### Package and verification

| Item | Observed value |
| --- | --- |
| Archive | `target/scena-0.1.0-linux-x86_64.tar.gz` |
| Archive SHA-256 | `fec8e8cb5016cf35a996a6b660151d8a92aa32d97d28f732e307acb3572f00ae` |
| Package source | P2 working tree based on `7a5703f42730056367e96bd09b3fd39e2a58528b`, sealed in `8e0d56176640a112d996cc0eb56235bd067b91bd` |
| Host and target | Linux 7.2.3-arch1-3, glibc 2.44, `x86_64-unknown-linux-gnu` |
| Tools | Scena 0.1.0, Codex CLI 0.174.0, Chromium 152.0.7977.82, Playwright 1.63.0 |

We checked the archive against the P2 checksum and installed it outside the checkout. Both
conversations and all Scena commands reused the absolute mode-0700 profile. The install followed
the archive installation procedure recorded below, with a disposable bin directory first on `PATH`.

```sh
archive="$PWD/target/scena-0.1.0-linux-x86_64.tar.gz"
sha256sum "$archive"
umask 077
qa=$(mktemp -d /tmp/scena-checkpoint-a.XXXXXXXX)
mkdir -p "$qa/package" "$qa/project/.agents/skills" "$qa/profile"
tar -xzf "$archive" -C "$qa/package" --strip-components=1
install -Dm755 "$qa/package/bin/scena" "$qa/bin/scena"
cp -R "$qa/package/skills/scena" "$qa/project/.agents/skills/"
export PATH="$qa/bin:$PATH" SCENA_PROFILE="$qa/profile"
cd "$qa/project"
command -v scena             # <QA>/bin/scena
stat -c '%a' "$SCENA_PROFILE" # 700
scena --version
codex --version
codex login status           # Logged in using ChatGPT
```

All commands in the verification bar exited 0 from the repository root with loopback access.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

Cargo passed one unit test and 15 integration tests. The initial restricted run rejected local
listener setup. The same commands passed when run with loopback access.

#### Walkthrough procedure

We used fresh `codex exec --ephemeral --json` conversations, each from the same clean project
and using the installed project skill. The first prompt asked for a new proposal and an authored
Cutover control. The second prompt supplied only the copied thread reference as review context.
We captured the commands and their results in private JSONL transcripts.

The successful setup used Bubblewrap around Codex, with a read-only host filesystem,
disposable writable project and runtime directories, and the existing login mounted read-only.
It shared host loopback with the browser. Codex used no additional command sandbox inside that
wrapper. Local Playwright drove headless `/usr/bin/chromium` with a 1440 × 1050 viewport.
The QA runner waited for the real `scena open` event, navigated to its printed URL with
`page.goto()`, and used browser clicks and text entry for review. The first prompt requested a
20-second pause after opening so the browser could connect before Codex exited. An `xdg-open`
sentinel in the QA bin directory recorded no invocation.

The initial uncoordinated authoring run finished before the browser attached. On a coordinated
run with Codex's own workspace-write sandbox, Chromium displayed **Scena could not reconnect**
after opening the printed launcher. The same package opened in Chromium when the host started
the owner. An external wrapper retry needed disposable writable Codex runtime state to start
the app server.

With the external wrapper and writable runtime state, the next proposal reached **Ready**
before and after the first conversation exited. Browse switched both steps. Inspect selected
the Cutover anchor, but the composer displayed `cutover-step` and **Target evidence incomplete**
in place of the visible label. That proposal used custom CSS properties and rendered lists.
We recorded the failure and restarted with simpler markup and a clean profile. This leaves the
styled proposal's capture failure for orchestrator diagnosis.

The first plain-markup run was interrupted by a QA runner edit after the launcher reached
**Ready**. A fresh run reproduced **Target evidence incomplete** with the native Cutover button
and `body { font: 1rem/1.5 system-ui, sans-serif; margin: 2rem; }`. In a separate comparison
profile, the packaged fixture captured **2. Cut over**. The generated page still failed with
the browser feature flag used by the P2 smoke run. In a disposable copy, changing the body
font declaration to `font: 16px system-ui` alone recovered the Cutover label. The final
generation prompt used that declaration. The comparison copies stayed outside the walkthrough.

The first run with that declaration captured the label and quote. Its Playwright text
selector matched both, so the runner stopped before posting. We narrowed the selector to
the visible composer label and repeated the walkthrough with a fresh project and profile.

One further run reached the reference-only edit. The QA assertion expected the default
lookup status even after the browser had observed the target as attached. The live lookup
returned `attached`. We corrected the temporary assertion and repeated the full walkthrough.

#### Installed authoring and browser review

The first Codex conversation used `$scena` to author an orders service migration proposal.
Its tool log shows the installed starter copy and open command. Both exited 0.

```text
cp .agents/skills/scena/assets/interactive/index.html migration/index.html
scena open migration/index.html --no-browser
Review 8a1fd674-29b4-4542-a7c0-119f887941ab
file://<private-launcher>
Source <QA>/project/migration/index.html
```

The launcher reached **Ready** while the first CLI was running. The original tab and owner
listener stayed up after the CLI exited 0. In Browse, each button set its own
`aria-pressed="true"` and showed its corresponding section. The composer showed **Cutover**
before posting. Selecting the target, posting the comment, and revealing the attached
thread all kept Replicate active and its section visible. **Copy reference** returned the
full ID pair through Chromium's clipboard.

#### Reference-only handoff and live edit

The second authenticated conversation had a distinct Codex session ID. Its entire prompt was
`$scena Address the comment in thread 8a1fd674-29b4-4542-a7c0-119f887941ab/24d642a4-07b2-4d1c-bae5-0cf06482a1ce.`
The actual lookup exited 0. This excerpt omits timestamps, surrounding text, and the raw path
bytes. We checked that both path representations matched the canonical generated source.

```text
scena threads show 8a1fd674-29b4-4542-a7c0-119f887941ab/24d642a4-07b2-4d1c-bae5-0cf06482a1ce --json
```

```json
{
  "schema_version": 1,
  "review": "8a1fd674-29b4-4542-a7c0-119f887941ab",
  "thread": "24d642a4-07b2-4d1c-bae5-0cf06482a1ce",
  "lifecycle": "open",
  "original_target": {
    "anchor": "cutover-button",
    "label": "Cutover",
    "quote": "Cutover",
    "truncated": false
  },
  "quoted_content": {
    "body": "Where do we check whether it’s safe to switch traffic?"
  },
  "revision": "f5a87edff573e17f396305ff2caa51d0bfe94d5ddd58f8097713ddd79164f41c",
  "current_revision": "f5a87edff573e17f396305ff2caa51d0bfe94d5ddd58f8097713ddd79164f41c",
  "current_target_status": "attached",
  "source_status": "available",
  "source_path": "<QA>/project/migration/index.html"
}
```

The source diff preserved the Cutover button and added the check before the routing step.

```diff
     <section id="cutover" hidden>
       <h2>Cutover</h2>
+      <h3>Pre-cutover check</h3>
+      <p>Before switching traffic, review the record-count comparison from the Replicate stage. Proceed only if the counts match. If they differ, keep traffic on the current endpoint and investigate the discrepancy.</p>
```

The original review tab kept its page identity while the preview iframe changed on the accepted
save. Cutover displayed **Pre-cutover check** without a manual reload. Current revision advanced to
`e97c8840934850a5a6711725a4bc3c6e335aa5690ca6a83c30c5c1c7ca5b323e`. The original target
and thread revision matched the pre-edit result. We returned to Replicate and revealed
the thread as **Attached**. The shell showed **Resolved**, then **Open**, and installed
lookups returned `resolved`, then `open`.

#### Isolation, recovery, and offline use

- A byte-identical `index.html` in another directory opened review
  `e9125743-2a9a-4866-b97d-1aaaafc4384c`. Its Threads panel showed **No threads yet**.
- We ran `scena stop`, checked that the original owner port refused TCP connections, and
  ran `scena open --review 8a1fd674-29b4-4542-a7c0-119f887941ab --no-browser`.
  The new launcher recovered the original reference, edited revision, and **Open** state.
- We moved the source aside. Chromium showed **Source unavailable** and kept **Ready**,
  the thread reference, and the edited Cutover passage. Lookup kept the edited revision
  and returned `source_status: unavailable`. We restored the source.
- With the edited HTML copied again, `scena stop` removed the owner record and the
  previously reachable `127.0.0.1` port refused a TCP connection. We used Playwright
  `context.setOffline(true)`. A separate probe page reported
  `ERR_INTERNET_DISCONNECTED` while a host request to the same test server succeeded.
  We closed the probe page and opened the edited copy in a fresh page in the offline context.
  A first attempt to reuse the probe page collided with Chromium's error-page navigation.
  On the fresh page, the direct `file://` copy showed **Pre-cutover check** when Cutover
  was active. Replicate then activated and showed its own section while Cutover was hidden.

The orchestrator accepted checkpoint A against both authenticated transcripts, the browser events,
and the five reviewed checks. The generated proposal passed the complete walkthrough.

P4 carries the remaining capture case. A button with a visible label produced incomplete evidence
when the artifact used `font: 1rem/1.5 system-ui, sans-serif`. A controlled comparison captured the
label with `font: 16px system-ui`. Reproduce the original font case in Chromium during P4. Capture the
visible label when the browser supports it and keep the explicit reviewer fallback where the evidence
remains uncertain.

### Phase 04 — Rendered elements and text ranges

We used headless Chromium and ChromeDriver 152.0.7977.82 on Linux. The browser opened the
launcher printed by `scena open --no-browser` for each fixture in a disposable owner profile.

| Fixture | Observed result |
| --- | --- |
| [Checkpoint A Cutover](../../../tests/fixtures/cutover.html) | Before the fix, the composer showed `cutover-button` and incomplete evidence. With the same `body { font: 1rem/1.5 system-ui, sans-serif; margin: 2rem; }`, it captured **Cutover**. Replicate stayed active through selection, reveal, and confirmation. |
| [Unmarked rollout checks](../../../tests/fixtures/unmarked.html) | Browse ran the button once. Inspect selected its nested control, parent, child, overlapping buttons, SVG circle, and canvas. Keyboard navigation, a tap, a canceled tap, and scrolling preserved the action count. A native drag selected **replacement service before moving traffic.** across inline nodes and drew separate line outlines. |
| Moved and edited targets | Reveal and CLI lookup attached a uniquely corroborated move. Both reported conflicts for a duplicate passage, changed quote, and conflicting authored ID. Hiding and removing the authored control produced the corresponding target states. |
| Upper-Roman counter and transformed clip | The saved evidence kept **Cutover** and marked the unsupported paint incomplete. Reveal and CLI lookup reported **Needs review**. The artifact action count stayed at zero. |
| Nested scrollports | CLI observation preserved both scroll positions. Reveal scrolled both ports to the verified control and exposed a clipped selection inside a visible container. A failed Reveal preserved scroll offsets and fired no authored scroll events. |
| Replacement and restart | Cancel preserved the original attachment. A source save cleared an unconfirmed pick. After a fresh confirmation and owner restart, CLI lookup returned the original and replacement targets with their respective revisions. A separate source save preserved a comment draft and required a fresh pick before submission. |
| Corroboration and private fields | A same-path element with changed surrounding text and a lone duplicate paragraph in another container both required review. Form values stayed out of saved evidence, and keyboard input in text Inspect preserved the focused control's value and action count. |

The commands below and the Chromium suite exited 0 from the repository root. Cargo passed three
unit tests and 15 integration tests. It covered the anchor-only database upgrade, identical attempt
retries, stale revisions, and cross-review confirmations.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
node tests/bridge.mjs
cargo build --locked
```

### Phase 05. Linen and automated checkpoint B

Linen keeps the review tools below the preview. The panel sits beside the artifact on desktop and
below it at 768 CSS px or less. The shell reserves room for wrapped controls and device safe areas.
Opening Threads resizes the existing frame. The bridge updates the outlines and keeps a visible pick
or revealed target in view during the resize.

The commands below and the Chromium suite exited 0 on Linux with loopback access.
Cargo passed three unit tests and 15 integration tests.
The suite used headless `/usr/bin/chromium` and ChromeDriver 152.0.7977.82, Node
26.8.1, npm 11.19.0, and Cargo and rustc 1.98.1.

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run build
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
node tests/bridge.mjs
cargo build --locked
```

The browser opened the launcher printed by the P5 binary at `target/debug/scena`. The suite
copied its fixtures into a temporary directory and used an isolated owner profile.

| Fixture | Chromium result |
| --- | --- |
| [Light document](../../../skills/scena/assets/document/index.html) and [dark simulator](../../../skills/scena/assets/interactive/index.html) | Both kept their colors and fonts. At 1280 × 800 and 390 × 844 the shell fit horizontally and showed both outline strokes. Enter confirmed the pick. The panel left room for the outline and provided scroll access to the composer. Tab reached the review and panel controls. Escape focused Browse, and closing the panel focused Threads. |
| Same starters with page zoom and reduced motion | Chromium's Appearance settings set Page zoom to 200% at 1280 × 800. The suite checked a 640 × 400 CSS viewport, device pixel ratio 2, and visual viewport scale 1. The panel, draft, and review controls remained reachable. The suite also reduced the 390 × 844 viewport to 390 × 440 while the editor retained focus. The reveal path used instant scrolling under the reduced-motion preference. |
| [Unmarked rollout checks](../../../tests/fixtures/unmarked.html) | At 390 × 844, a tap picked a target. Scrolling and canceling a tap kept the pick. A native drag across inline nodes produced separate line outlines and the saved quote. The attached range stayed visible after closing and reopening Threads. |
| [Cutover](../../../tests/fixtures/proposal.html), [P4 Cutover fixture](../../../tests/fixtures/cutover.html), and the P4 generated cases | A source replacement kept the draft, disabled posting with the stale pick, and let a fresh pick post once. Retrying an unconfirmed write kept one thread. Reveal covered Attached, Target hidden, Needs review, and Target removed while retaining the original evidence. |
| Generated `long-resource.html` | A startup fetch produced a 180-character resource name. It wrapped at 390 × 844. Reload made a new preview request, Close removed the frame, and Reload opened it again. |

#### Prepared artifacts

The bundle check exited 0 at 390 × 844 with the same P5 binary and a private,
disposable `SCENA_PROFILE`. The harness copied the three HTML files, ran each open command from the
copy directory, opened the printed launcher, and stopped the owner at the end.

| Source basename | Command in the copy directory | Observed action and comment target |
| --- | --- | --- |
| `northstar-decision.html` | `scena open --no-browser ./northstar-decision.html` | **Review the open decision** jumped to the rollback section. We selected **Open decision** under `rollback-owner` and posted the owner question. |
| `northstar-rollout.html` | `scena open --no-browser ./northstar-rollout.html` | **Degraded** disabled Advance and changed p95 latency to 310 ms. We selected **Health gates** under `health-gates`. Degraded and 310 ms stayed active after posting and Reveal. |
| `tidal-lab.html` | `scena open --no-browser ./tidal-lab.html` | **High tide** moved the plot marker and changed the level from 0.4 m to 2.8 m. We picked the unmarked High tide control and posted the datum question. Reveal kept the plot and water level in the high-tide state. |

The prepared files kept their authored styles. The bridge returned incomplete evidence for these
picks. We supplied the visible target names in **Reviewer label** and verified that Reveal showed
**Needs review** in all three cases. An authenticated Codex CLI session created Tidal Lab with the
installed P2 Scena skill. The table records the later review of that file with the P5 binary.

The checkpoint B Linux x86-64 package was built from `b7c301a` with `./package-linux.sh`.
Its SHA-256 is `7c44fecbc8d51a8d910f36b038220975e14a6ca7f7c6552be259f689c5f5501e`.
The installed Chromium suite exited 0 with an extracted copy while Node and npm were unavailable
to Scena. The package and the separate three-artifact ZIP are in `~/.local/state/scena/yokai/`.
The P2 archive and its recorded checksum remain available for checkpoint A provenance.

#### Checkpoint B operator review

Marcos opened the architecture tour inside the production review shell over a private Tailscale
connection, posted six review comments, and accepted closing the local run. The
[architecture tour comments](#architecture-tour-comments) below preserve the translations and thread IDs.
To reopen the tour, set `SCENA_PROFILE` to the absolute path of
`~/.local/state/scena/yokai/architecture-demo/profile` and run
`scena open --review 529946a7-7c60-468c-81ed-4fee892ec480 --no-browser`.
The completed board and run files are under `closed-local-review.PCNEmYcZ/` in the same state directory.
The stored comments have element or authored-anchor targets. The operator did not report the
Safari or iOS version, a native text-handle walkthrough, keyboard coverage, or a fresh artifact
created by the tester. The automated Chromium results above cover the browser checks we can reproduce.

The private connection was a temporary review setup. The product still binds the owner to loopback.
Peer invites and team hosting remain future work.

#### Architecture tour comments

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

#### Physical iOS Safari regression checklist

Use a private device connection with a disposable profile. Follow the [installation guide](../../misc/howto-install.md)
to install Scena and the skill in a clean QA project. Keep the same private `SCENA_PROFILE`
for manual launches and the agent. Use the [installed Scena skill workflow](../../../skills/scena/SKILL.md)
to generate a fresh, self-contained HTML artifact. Ask for a simple interactive control and a
passage with nested inline text. Open the review the skill returns.

1. Open a copy of the dark rollout simulator and select **Degraded** in Browse. Check the disabled
   Advance button and the 310 ms latency. Enter Inspect and tap **Health gates**. Use Child to
   pick the heading, then Parent to return to its section. Scroll the artifact and check that the
   pick stays put. Write a comment about the health gates and select **Post comment** while
   Degraded is active.
2. Open a copy of [`tests/fixtures/unmarked.html`](../../../tests/fixtures/unmarked.html) if the
   generated page cannot capture a quote. In **Pick text**, select the wrapped passage around
   “replacement service before moving traffic.” Move both native Safari selection handles across
   the inline boundary. Use **Comment on selection** and compare the quote with the separate
   line outlines.
3. Open and collapse Threads in portrait and landscape. Check that the toolbar clears the safe
   areas and that the bottom panel leaves part of the artifact visible. Reopen it and focus the
   composer. With the software keyboard up, type a draft and scroll to the final action. Dismiss
   the keyboard and check that the draft remains.
4. Tap Browse to leave Inspect. Reveal the simulator thread and verify that Degraded still shows
   310 ms with Advance disabled. If Reveal reports **Needs review**, check the original label in
   the thread. Return to the fresh artifact and post and reveal a comment there.
5. Record the device, iOS and Safari versions, orientation, fixture used for the quote, observed
   results, and tester approval in the checkpoint B evidence.

## Follow-up work

The [backlog](../../../BACKLOG.md) tracks the review UX follow-ups. Native Safari selection handles
and software keyboard behavior need a recorded device regression pass. Public distribution and
collaboration follow the local delivery.


## Source installer verification

The initial `install.sh` installed or updated the global Scena skill and binary together
from the public repository. It built the browser interface and native release binary.
The skill is now optional through `--with-skill`; the default installs only the binary.
Linux and macOS support x86-64 and ARM64. Native macOS and ARM64 verification remains pending.
The Linux archive command remains available for manual packaging.

Verified on Linux x86-64 with Node.js 26.8.1 and Rust 1.98.1:

- Downloaded the published installer from its raw GitHub URL and completed a release build.
- Installed into isolated directories under `.qa/installer` and compared the skill with its source.
- Opened and stopped a review with the installed binary.
- Ran the installer again, reopened the saved review, and stopped it.
- Confirmed updates remove obsolete Scena skill files and preserve unrelated skills.
- Selected a nonexistent Git ref and confirmed failure preserves the installed binary and skill.
- Passed all 21 Rust tests, the FIFO regression test after its portability change, shell syntax, and formatting checks.

The macOS source reader uses `F_GETPATH` through Rustix rather than Linux `/proc`.
The inotify watch-count test runs only on Linux; the FIFO test uses `mkfifo` on both systems.


### Optional skill installation and public documentation

The README now covers experimental status, installation, and first use. Operational
instructions live in `docs/misc/howto-*.md`, with task routing in `AGENTS.md`.

Verified on Linux x86-64 with the revised installer, using the documented
`bash -s -- --with-skill` argument convention and isolated destinations:

- Binary-only installation succeeds and leaves a manager-owned skill symlink and its contents untouched.
- `--with-skill` refuses that symlink before installation.
- `--with-skill` installs the binary, skill, and both HTML starters.
- Repeating `--with-skill` removes obsolete Scena skill files and preserves unrelated skills.
- `npx skills add vmarcosp/scena --skill scena --agent codex --yes` installs only the Scena skill in an isolated project.
- Shell syntax, installer help, invalid arguments, and relative Markdown link targets pass checks.

The initial full Rust test results above still apply; this change updates the installer
and documentation without changing the runtime.
