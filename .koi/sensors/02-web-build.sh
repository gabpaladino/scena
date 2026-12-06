#!/usr/bin/env bash
set -euo pipefail
# Source: web/package.json scripts.build
exec npm --prefix web run build
