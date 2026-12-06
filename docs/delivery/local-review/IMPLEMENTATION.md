# Scena local review implementation

## Delivered scope

The Scena 0.1.0 Linux archive contains the release executable with the review shell embedded,
the Codex skill with two editable HTML starters, and the standalone Cutover fixture.
The fixture at `fixtures/proposal.html` is a byte-for-byte copy of `poc/proposal.html`.
This package was built and tested for native x86-64 Linux.

## Install and use

Run `./package-linux.sh` from the repository root. The command installs locked web dependencies,
builds the shell, and compiles the release binary with `cargo build --locked --release` for the
native Rust target. It writes `target/scena-0.1.0-linux-x86_64.tar.gz` on the tested host.

The [installation guide](../../../INSTALL.md) ships in the archive. It covers the user-local
binary, project skill, shared `SCENA_PROFILE`, and same-machine browser handoff. It also covers
opening a copied HTML file offline. For authors who want to start from an example, the skill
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
  threads remain accessible. See the [local review design](DESIGN.md) for the review model.

## Verification evidence

### Build and gate

| Item | Recorded value |
| --- | --- |
| Source | Phase 02 working tree based on `7a5703f42730056367e96bd09b3fd39e2a58528b` |
| Target | `x86_64-unknown-linux-gnu`, Omarchy 4.0.3, Linux 7.2.3-arch1-3, glibc 2.44 |
| Toolchain | rustc and Cargo 1.98.1, Node 26.8.1, npm 11.19.0, GNU tar 1.35, gzip 1.14-modified |
| Archive | `target/scena-0.1.0-linux-x86_64.tar.gz` |
| SHA-256 | `fec8e8cb5016cf35a996a6b660151d8a92aa32d97d28f732e307acb3572f00ae` |
| Browser | Headless Chromium 152.0.7977.82 with ChromeDriver 152.0.7977.82, Python 3.14.7 |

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

The installed browser suite used the following invocation from the QA project.

```sh
python3 -u /home/marcos/Work/dev/scena/tests/browser_smoke.py --installed \
  /tmp/scena-p2.5coyOjAE/install/bin/scena \
  /tmp/scena-p2.5coyOjAE/project/.agents/skills/scena \
  /tmp/scena-p2.5coyOjAE/package/fixtures/proposal.html
```

The harness gave Scena an absolute, disposable mode-0700 profile and used a separate working
directory under `/tmp`. Its Scena subprocesses used the installed bin directory as their entire
`PATH`. Neither `node` nor `npm` resolved there. Chromium and ChromeDriver used the host test
environment. The harness opened the printed private `file://` launchers and reached the embedded
shell after each open command exited.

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

- [ ] Record the package SHA-256, commit, Linux target, `codex --version`, browser version, and
  disposable profile setup. Install the archive in a clean QA project. Start a fresh authenticated
  Codex CLI conversation and invoke `$scena` to generate a migration proposal in the author's workspace.
- [ ] Use the installed binary to run `scena open <path> --no-browser`. Open the printed URL from
  the same machine, exit the first agent turn, and confirm the review still works.
- [ ] In Browse, switch steps and return to Replicate. Inspect Cutover and post “Where do we check
  whether it’s safe to switch traffic?” Confirm that posting and revealing keep Replicate active.
  Copy the full thread reference from the shell.
- [ ] Start a second authenticated conversation in the same project and profile. Invoke `$scena`
  with only the thread reference as review context and ask Codex to address the comment. Capture
  the sanitized versioned lookup. Verify the source path, original target, and the edit that adds
  the missing check to the intended file. Verify the live preview, then resolve and reopen the
  thread in the shell.
- [ ] Open an equal-byte copy and check that it has a separate review with no original thread.
  Restart Scena and recover the original review and thread using the same profile.
- [ ] Copy the artifact to a new directory, stop Scena, and disable browser network access. Open
  the copy directly and verify its main interaction. Save sanitized evidence for both conversations
  with launcher contents, credentials, and private source details removed. Record the sign-off.

## Follow-up work

P3 owns the authenticated walkthrough and checkpoint A sign-off. Checkpoint B covers unmarked and
text-range Inspect, attachment refinement, responsive Linen, and physical iOS Safari validation.
Public distribution and collaboration follow the local delivery.
