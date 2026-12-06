#!/usr/bin/env bash
set -euo pipefail
# Source: Cargo.toml and .koi/run/CONTEXT.md verification bar
exec cargo clippy --locked --all-targets -- -D warnings
