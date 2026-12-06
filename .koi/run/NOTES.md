## Carry-forward decisions

_Non-obvious facts later phases depend on: populated as phases land. Keep this current; it is the memory a
fresh window inherits. Examples of what belongs here:_

- _Environment gotchas that cost real time (toolchain/PATH quirks, shell/CLI traps, where a tool writes its
  output)._
- _Architectural facts discovered mid-flight (asymmetries between the old and new paths, hidden coupling)._
- _Chosen versions / crates / library API quirks._
- _Standing overrides (also mirrored in CONTEXT)._

_(empty at begin)_

## P1

- Use the production private launcher from `scena open --no-browser` for browser QA. A persisted review can be reopened with `scena open --review <id> --no-browser` after source loss. Use disposable XDG paths in tests.
- Automatic evidence covers a bounded presentation subset. Authored anchors with uncertain paint need reviewer context and stay in Needs review. P4 extends selection and attachment while preserving that fallback and the original evidence.
