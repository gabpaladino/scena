# How to run a hosted Scena review

Hosted mode runs a persistent single-node Scena server on a trusted private network so published artifacts and review threads stay online when the author is away.

> **Trust boundary:** This first hosted cut has no user accounts or per-review roles. Every client that can reach the hosted server on the private network shares the same permissions to view the catalog, publish or update artifacts, comment, reply, resolve threads, and download HTML.

## Requirements

- **Dedicated storage directory:** Pass `--data-dir` (or `SCENA_DATA_DIR`). Scena refuses to start hosted mode without it and rejects directories used as a local `SCENA_PROFILE` (including directories containing `owner.json`, launcher HTML files, or local workspace registrations).
- **Separate preview origin:** Pass both `--public-url` (`SCENA_PUBLIC_URL`) and `--preview-origin` (`SCENA_PREVIEW_ORIGIN`) with distinct hosts/origins, per [ADR 0003](../architecture/adr/0003-isolated-preview.md). The same binary serves both hosts:
  - The app origin serves the catalog, review shell, and `/api/*` with `frame-src <preview-origin>`.
  - The preview origin serves only `/preview/<artifact>/<revision>` with `sandbox allow-scripts` and `frame-ancestors <app-origin>`.

## Build and run with Docker

Build the multi-stage image directly from a clean checkout:

```sh
docker build -t scena .
```

### Loopback test (no reverse proxy)

Use `127.0.0.1` for the app origin and `localhost` for the preview origin so the browser treats them as separate origins:

```sh
docker volume create scena-data
docker run -d --name scena-hosted \
  -p 127.0.0.1:8787:8787 \
  -v scena-data:/data \
  -e SCENA_LISTEN=0.0.0.0:8787 \
  -e SCENA_DATA_DIR=/data \
  -e SCENA_PUBLIC_URL=http://127.0.0.1:8787 \
  -e SCENA_PREVIEW_ORIGIN=http://localhost:8787 \
  scena
```

### Behind a reverse proxy on a private network

Route both hostnames (for example `https://scena.example.lan` and `https://scena-preview.example.lan`) to the same container port (`8787`), preserving the `Host` or `X-Forwarded-Host` header:

```sh
docker run -d --name scena-hosted \
  --restart unless-stopped \
  -p 8787:8787 \
  -v /path/to/scena-data:/data \
  -e SCENA_LISTEN=0.0.0.0:8787 \
  -e SCENA_DATA_DIR=/data \
  -e SCENA_PUBLIC_URL=https://scena.example.lan \
  -e SCENA_PREVIEW_ORIGIN=https://scena-preview.example.lan \
  scena
```

## Full end-to-end run

1. **Publish an artifact from the CLI:**

   ```sh
   export SCENA_REMOTE=http://127.0.0.1:8787
   scena publish ./proposal.html --title "Architecture proposal"
   ```

2. **Comment in the browser:** Open the printed `Review URL` (or browse the catalog at `$SCENA_REMOTE`), switch to **Comment**, pick an element or text passage, and post a comment.
3. **Update on the same link:** Edit `./proposal.html` and republish to the same review ID:

   ```sh
   scena publish ./proposal.html --review <REVIEW_ID>
   ```

   Open tabs refresh automatically via SSE while keeping existing threads.
4. **Read or reply from the CLI:**

   ```sh
   scena list
   scena threads show <REVIEW_ID>/<THREAD_ID> --json
   scena threads reply <REVIEW_ID>/<THREAD_ID> --body "Updated in the next revision."
   ```

5. **Restart the server and verify persistence:**

   ```sh
   docker restart scena-hosted
   ```

   Reopen the same `Review URL` in a fresh browser tab and confirm the artifact, threads, and replies are still intact.
6. **Export portable HTML:**

   ```sh
   scena export <REVIEW_ID> -o ./exported.html
   ```
