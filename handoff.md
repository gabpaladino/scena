# Scena handoff

- The local review run is complete. The installed Codex walkthrough and Chromium suite passed.
  See the [implementation record](docs/delivery/local-review/implementation.md).
- `install.sh` installs or updates the native binary from `main`; `--with-skill` also installs the global Scena skill.
  It supports Linux and macOS on x86-64 and ARM64; Linux x86-64 is verified locally.
- `./package.sh` builds the Linux package. The Linux x86-64 archive includes the README,
  the Scena skill, and both HTML starters.
- The checkout has the `$scena` and `$scena-qa` project skills. Browser QA uses
  Playwright MCP over loopback HTTP with isolated runs under `.qa/`. Stop and
  report any MCP blocker.
- Run the automated [browser smoke test](docs/misc/howto-develop-and-test.md#browser-smoke-test) against the checkout binary.
- The [backlog](BACKLOG.md) tracks the frontend rewrite and review UX follow-ups.
