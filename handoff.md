# Scena handoff

- The local review run is complete. The installed Codex walkthrough and Chromium suite passed.
  See the [implementation record](docs/delivery/local-review/implementation.md).
- `./package.sh` builds the Linux package. The Linux x86-64 archive includes the README,
  the Scena skill, and both HTML starters.
- The checkout has the `$scena` and `$scena-qa` project skills. QA uses isolated runs under
  `.qa/`. The Playwright MCP session blocked `file://` launchers, so verification used local Chromium.
- The [backlog](BACKLOG.md) tracks the frontend rewrite and review UX follow-ups.
