#!/usr/bin/env bash
set -euo pipefail
# Source: web/package.json scripts.typecheck
exec npm --prefix web run typecheck
