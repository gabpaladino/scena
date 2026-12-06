# Scena handoff

- The local review run is complete. The installed Codex walkthrough and Chromium suite passed.
  See the [implementation record](docs/delivery/local-review/implementation.md).
- `./package.sh` builds the Linux package. The Linux x86-64 archive includes the README,
  the Scena skill, and both HTML starters.
- The checkout has the `$scena` and `$scena-qa` project skills. Browser QA uses
  Playwright MCP over loopback HTTP with isolated runs under `.qa/`. Stop and
  report any MCP blocker.
- Run the automated [browser smoke test](README.md#browser-smoke-test) against the checkout binary.
- The [backlog](BACKLOG.md) tracks the frontend rewrite and review UX follow-ups.
