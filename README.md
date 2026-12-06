# Scena

Scena is a local-first tool for making and reviewing interactive artifacts with coding agents. You work with your usual agent, open the result in a browser, and leave feedback on the part you mean. The artifact stays an ordinary file you can copy, share, or keep in a repo.

## Where we’re starting

The first release covers one author reviewing a proposal locally. Two editable HTML starters give the agent a head start. The author can pick an element or a passage, leave a comment, ask the agent to address it, and see the result in the live preview. The file still opens outside Scena.

The local review build is available for Linux x86-64. Follow the [installation guide](INSTALL.md) to build and use it. The [implementation record](docs/delivery/local-review/IMPLEMENTATION.md) describes what passed verification. The [documentation index](docs/README.md) links to the design, decisions, and research.

## Prototypes

- [Rust review POC](poc/) exercises portable HTML, live reload, and comments on authored anchors.
- [Authoring comparison](poc-ui/README.md) compares standalone HTML and compiled web output against the same preview.
- [Linen review mockups](docs/architecture/visual/mockups.html) show the floating tools, Inspect, and thread panel around two different artifacts.

To run the Rust POC from the repo root, use a database path dedicated to this demo and open the URL it prints.

```sh
cargo run --locked --manifest-path poc/Cargo.toml -- \
  poc/proposal.html /tmp/scena-poc.sqlite
```

To browse the interactive architecture and visual studies, serve the architecture folder and open `http://127.0.0.1:8100/` or `http://127.0.0.1:8100/visual/`.

```sh
python3 -m http.server 8100 --bind 127.0.0.1 --directory docs/architecture
```
