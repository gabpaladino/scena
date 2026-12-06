#!/usr/bin/env bash
set -euo pipefail

script_dir=$(dirname -- "${BASH_SOURCE[0]}")
platform=$(uname -s)
case "$platform" in
  Linux) exec "$script_dir/packaging/linux.sh" ;;
  *)
    printf 'Packaging is unavailable on %s. Run this command on Linux.\n' "$platform" >&2
    exit 1
    ;;
esac
