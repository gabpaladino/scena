# How to install and update Scena

The [README](../../README.md#install-or-update) covers the two installation paths.
The installer builds from source without sudo. The first build can take several minutes.

## Build requirements

Install Git, Rust 1.98 or newer, Node.js 22.12 or newer, npm, and a C compiler and linker.
On macOS, install Xcode Command Line Tools with `xcode-select --install`.
On Ubuntu, `build-essential` provides the C toolchain.

The installer checks Rust from Scena's temporary checkout before it builds the browser interface.
A Rust pin in your current project stays in effect for that project. If your default Rust is too old,
run `rustup update stable` and retry the installer.

The installer accepts Linux and macOS on x86-64 and ARM64. Linux x86-64 is verified
locally; native macOS and ARM64 validation remains pending.

## Choose how to manage the skill

By default, `install.sh` installs or updates only `~/.local/bin/scena`.
Use `npx skills add vmarcosp/scena --skill scena` to choose an agent and project
or global scope. The explicit skill name excludes the repository's QA skill.
Use `npx skills update` for subsequent skill updates.
See the [Skills CLI documentation](https://github.com/vercel-labs/skills/blob/main/docs/commands.md).

With `--with-skill`, the installer also copies the Scena skill and both HTML starters
to `~/.agents/skills/scena`. Restart your agent after installation or updates.
This option replaces that skill directory, including local edits and obsolete files.
Keep custom skills elsewhere. It refuses an existing symlink; update skills managed
by another tool through that tool instead.

Running without `--with-skill` leaves existing skills untouched, including symlinks.

## Inspect or configure the installer

```sh
curl -fsSL https://raw.githubusercontent.com/vmarcosp/scena/main/install.sh -o install.sh
bash install.sh --help
SCENA_BIN_DIR="$HOME/.local/bin" SCENA_SKILLS_DIR="$HOME/.agents/skills" bash install.sh --with-skill
```

| Variable | Purpose | Default |
| --- | --- | --- |
| `SCENA_BIN_DIR` | Absolute binary destination | `~/.local/bin` |
| `SCENA_SKILLS_DIR` | Absolute skills parent, used only with `--with-skill` | `~/.agents/skills` |
| `SCENA_REF` | Git branch or tag to build | `main` |
| `NO_COLOR` | Disable terminal colors when nonempty | Unset |

The installer retains build output under `${XDG_CACHE_HOME:-$HOME/.cache}/scena/target`
to speed up later builds. It removes its temporary source checkout after each run.

## Update

Stop running reviews with `scena stop`, then repeat your installation command.
Use the same options and destination overrides. Reopen reviews after updating with `scena open --review REVIEW_ID`.
The command launches the desktop browser by default.
The installer keeps review state in place. Without `--with-skill`, update the skill
separately through its manager. Existing installs from before this option keep their
skill when updated without the flag.

## Build a Linux archive

For manual distribution, run from the repository root:

```sh
./package.sh
```

This native Linux build also requires GNU tar and gzip. It embeds the browser UI
in the Rust executable and creates an archive under `target/` containing the binary,
skill, both HTML starters, README, and a proposal fixture.
Platform scripts live in `packaging/`.
