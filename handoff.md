---
date: 2026-12-06
type: notes
---

# Scena handoff

## Run status

The local review run is complete on `run/local-review`. The Linux package includes the embedded React shell, the Codex skill, and two standalone starters. The installed Codex walkthrough and the Chromium suite passed. Marcos accepted the result after reviewing the architecture tour and asked to close the run. See the [implementation record](docs/delivery/local-review/IMPLEMENTATION.md) for the verification evidence and the limits of the device record.

## Next steps

1. Use the comments below to scope the next review UX pass. Start with the Inspect bottom bar, the meaning of Pick text, Parent, Child, and Overlap, and the thread panel’s information hierarchy.
2. Work through reviewer names and the separation between artifact styling and the Linen shell. The HTML can already use its own colors. The architecture tour used a Linen-adjacent palette, which made that distinction hard to see.
3. Choose a license before public distribution. Peer links and a team instance stay on the [roadmap](docs/product/ROADMAP.md).

## Decisions to carry forward

- Keep artifacts as author-controlled HTML with inline CSS and optional JavaScript. Authors can start from either bundled starter or create a file from scratch.
- Keep SQLite review state separate from the source. Match a thread only when the evidence supports the target. Preserve the original context and use Needs review when the match is uncertain.
- Keep review writes in the Linen shell and artifact actions in the sandboxed preview. Use the same review service for the shell and CLI.
- Keep one server responsible for each review. Remote sharing and team publication are later delivery slices.

## Local state

The repository has no remote. Build the Linux package with `./package-linux.sh` or use `scena-checkpoint-b-linux-x86_64.tar.gz` in `~/.local/state/scena/yokai/`. That directory also contains the three-artifact kit and the architecture tour. The final board and run files are in `closed-local-review.PCNEmYcZ/`. To reopen the architecture tour, run `scena open --review 529946a7-7c60-468c-81ed-4fee892ec480 --no-browser` with `SCENA_PROFILE` set to the absolute path of `architecture-demo/profile` under that directory.

## Architecture tour comments

The six comments below are in posting order, with the original wording. All six were open at handoff. Review ID `529946a7-7c60-468c-81ed-4fee892ec480`.

Thread `b7d77e35-1312-4531-b0b3-ab1157af7d8e`

> Vamos agrupar melhorias a partir dos comments do artefato mesmo.

Thread `5573e247-e125-4abc-9ecb-5b4a59041267`

> Deveria ser possível colocar o nome uma vez, ao abrir o artefato e amarzenarmos no local storage ou algo do tipo.

Thread `649717c0-275a-409c-860c-308211032ffc`

> Tenho a impressão de que o artefato foi feito usando o mesmo tema do scena, mas deveria ser possível o agente fazer com qualquer cor, concorda? O scena continua com o tema dele, padrão.

Thread `3dbe7528-e414-42f4-8a25-a7480c0dc4a5`

> Nao entendi como a parte de inspect funciona: pick text, parent, child, overlap.

Thread `5ee11a0f-7a7f-4911-ac7a-cd28f9b510d8`

> To achando a UI de threads muito poluida, tem muita informacao, vamos precisar refinar a arquitetura da informacao disso.

Thread `377fdbd4-8117-4040-8824-40806e107aa5`

> Vamos refinar o bottom nav do inspect, vamos dedicar um tempo refinando ele.
