#!/usr/bin/env bash
# Install or update Scena from source. Compatible with macOS Bash 3.2.
set -euo pipefail

# Keep build output in a log; show it automatically if a step fails.
reset='' bold='' cyan='' green='' red=''
if [[ -t 1 && -z ${NO_COLOR:-} && ${TERM:-dumb} != dumb ]]; then
  reset=$'\033[0m' bold=$'\033[1m' cyan=$'\033[36m'
  green=$'\033[32m' red=$'\033[31m'
fi
info() { printf '  %s%s%s\n' "$cyan" "$*" "$reset"; }
fail() { printf '\n  %sError:%s %s\n' "$red" "$reset" "$*" >&2; exit 1; }
usage() {
  cat <<'HELP'
Usage: bash install.sh [--with-skill] [--help]

Install or update Scena from the latest main branch, built on this machine.
Installs the binary only by default.
Requires Git, Rust 1.98+, Node.js (22.12+), npm, and a C toolchain.

Options:
  --with-skill     Also install or update the global Scena skill
  -h, --help       Show this help

Environment:
  SCENA_BIN_DIR     Binary destination (default: ~/.local/bin)
  SCENA_SKILLS_DIR  Skills parent directory for --with-skill (default: ~/.agents/skills)
  SCENA_REF         Git branch or tag (default: main)
  NO_COLOR         Disable colors
HELP
}
with_skill=false
while [[ $# -gt 0 ]]; do
  case $1 in
    --with-skill) with_skill=true ;;
    --help|-h) usage; exit 0 ;;
    *) fail "Unknown argument: $1. Use --help." ;;
  esac
  shift
done

printf '\n  %sScena%s\n  Build locally. Review anywhere.\n\n' "$bold" "$reset"
case $(uname -s) in
  Linux) platform=Linux ;;
  Darwin) platform=macOS ;;
  *) fail 'Supported systems: Linux and macOS.' ;;
esac
case $(uname -m) in
  x86_64|arm64|aarch64) ;;
  *) fail 'Supported architectures: x86-64 and ARM64.' ;;
esac
for command in git cargo rustc node npm cc; do
  command -v "$command" >/dev/null 2>&1 || fail "Missing $command. Install Git, Rust 1.98+, Node.js/npm, and a C toolchain first."
done
node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 22 || (major === 22 && minor >= 12) ? 0 : 1)' \
  || fail 'Node.js 22.12 or newer is required.'

bin_dir=${SCENA_BIN_DIR:-"$HOME/.local/bin"}
skills_dir=${SCENA_SKILLS_DIR:-"$HOME/.agents/skills"}
ref=${SCENA_REF:-main}
[[ $bin_dir = /* ]] || fail 'SCENA_BIN_DIR must be an absolute path.'
if $with_skill; then
  [[ $skills_dir = /* ]] || fail 'SCENA_SKILLS_DIR must be an absolute path.'
  [[ ! -L "$skills_dir/scena" ]] || fail "Skill destination is a symlink: $skills_dir/scena. Update it through its skill manager or choose SCENA_SKILLS_DIR."
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/scena-install.XXXXXXXX")
binary_stage=''
skill_stage=''
cleanup() {
  rm -rf -- "$work"
  [[ -z $binary_stage ]] || rm -f -- "$binary_stage"
  [[ -z $skill_stage ]] || rm -rf -- "$skill_stage"
  return 0
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
step=0
run() {
  step=$((step + 1))
  printf '  %s[%s/4]%s %s\n' "$bold" "$step" "$reset" "$1"
  shift
  if ! "$@" >"$work/build.log" 2>&1; then
    cat "$work/build.log" >&2
    fail 'Installation failed. Existing installation stays available until the build succeeds.'
  fi
}
info "$platform · $(uname -m) · $ref"
printf '\n'
run 'Fetch source' git clone --quiet --depth 1 --branch "$ref" -- https://github.com/vmarcosp/scena.git "$work/source"
# Resolve both rustc and cargo from Scena's checkout, outside the caller's project.
rust_minimum=$(sed -n 's/^rust-version = "\([^"]*\)".*/\1/p' "$work/source/Cargo.toml")
if [[ -n $rust_minimum ]]; then
  rust_release=$(cd "$work/source" && rustc --version) || fail 'Could not run rustc in the Scena checkout.'
  read -r _ rust_version _ <<< "$rust_release"
  rust_version=${rust_version%%-*}
  IFS=. read -r rust_major rust_minor rust_patch <<< "$rust_version"
  IFS=. read -r min_major min_minor min_patch <<< "$rust_minimum"
  if (( rust_major < min_major ||
        (rust_major == min_major && rust_minor < min_minor) ||
        (rust_major == min_major && rust_minor == min_minor && ${rust_patch:-0} < ${min_patch:-0}) )); then
    fail "Scena requires Rust $rust_minimum or newer (found $rust_version). Run rustup update stable or install a newer toolchain. If your project pins Rust, retry from your home directory."
  fi
fi
run 'Build browser interface' bash -c 'cd "$1" && npm --prefix web ci && npm --prefix web run build' _ "$work/source"
# A stable cache makes repeated updates faster, without retaining a source checkout.
export CARGO_TARGET_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/scena/target"
run 'Compile native binary (first build can take a few minutes)' bash -c 'cd "$1" && cargo build --locked --release' _ "$work/source"
run 'Check binary' "$CARGO_TARGET_DIR/release/scena" --version

mkdir -p "$bin_dir"
binary_stage=$(mktemp "$bin_dir/.scena.XXXXXXXX")
install -m 755 "$CARGO_TARGET_DIR/release/scena" "$binary_stage"
if $with_skill; then
  mkdir -p "$skills_dir"
  skill_stage=$(mktemp -d "$skills_dir/.scena.XXXXXXXX")
  cp -R "$work/source/.agents/skills/scena/." "$skill_stage/"
  # Stage complete assets before replacing the existing skill and executable.
  rm -rf -- "$skills_dir/scena"
  mv -- "$skill_stage" "$skills_dir/scena"
  skill_stage=''
fi
mv -f -- "$binary_stage" "$bin_dir/scena"
binary_stage=''
printf '\n  %sInstalled %s%s\n' "$green" "$("$bin_dir/scena" --version)" "$reset"
printf '  Binary  %s\n' "$bin_dir/scena"
if $with_skill; then
  printf '  Skill   %s/scena\n' "$skills_dir"
else
  printf '\n  Install the skill separately:\n    npx skills add vmarcosp/scena --skill scena\n'
fi
printf '\n'
case ":$PATH:" in
  *":$bin_dir:"*) ;;
  *) printf '  Add this to your shell profile:\n    export PATH=%q:"$PATH"\n\n' "$bin_dir" ;;
esac
if $with_skill; then
  printf '  Restart your agent to load the skill.\n'
fi
printf '  Run this installer again with the same options to update.\n\n'
