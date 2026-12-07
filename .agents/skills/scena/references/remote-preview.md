# Open a review remotely

Run `scena open <path> --no-browser` on the machine that holds the HTML. Save the review ID, port, and path from `Review URL`. The owner service listens on `127.0.0.1`.

For a remote handoff, set `skill_dir` to the directory containing this skill's `SKILL.md`. Run the capability check once:

```sh
bash "$skill_dir/scripts/check-remote.sh" --remote-handoff "$review_url"
```

Read the `key=value` output as data. `ssh_session`, `herdr_pane`, and `rex_context` report session signals. `rex_clients` counts the connected apps or reports `unavailable`. When the SSH peer is on this tailnet, `--remote-handoff` creates a read-only link for the selected review. The script does not open a browser or create an SSH tunnel.

## Tailscale

If the author says their browser device is on Tailscale, use `--tailscale-link` in place of `--remote-handoff`. With `curl` and `jq`, the script runs `scena tailnet <review-id>` in the current profile. Scena serves only that review on a port bound to its Tailscale IP. The link lasts until the owner process stops.

Put `tailscale_url` first. The script prefers the short MagicDNS name and checks the page, review ID, and preview before returning it. Include `tailscale_ip_url` as a fallback if it differs. Use the SSH route if neither URL verifies. If all checks ran on the Scena host, report that. Use the target browser or Rex client to verify **Ready** from the author's device when available.

## Rex

When `rex_clients` is greater than zero, use the app for the current pane or the client the author names. Rex can open localhost URLs on that device and forward the port. Use `rex open` only with a route that preserves Scena's browser origin or an existing endpoint you have verified. A forward that assigns a different port can return HTTP 403. Use SSH with the same port when the Rex route cannot be verified.

## SSH and Herdr

For an SSH client, keep the same port on both ends and use `127.0.0.1` in the browser URL. Run this on the device that will open the browser, using its SSH destination or alias for the Scena host:

```sh
ssh -N -o ExitOnForwardFailure=yes \
  -L "127.0.0.1:${port}:127.0.0.1:${port}" "$ssh_target"
```

Open the original `Review URL` on that device after the tunnel is up. If you cannot run commands on the device, provide the command and label the URL as requiring the tunnel. A Herdr pane can keep an SSH tunnel running when Herdr runs on the browser's device. An SSH client connected to remote Herdr does not forward the Scena port by itself. If the local port is already in use, use a different Scena port by starting a separate profile, or use an existing verified proxy.

## Report the result

Put the verified browser URL first. If verification only ran on the Scena host, state that and tell the author which tunnel the URL needs. Include the review ID and source path. Keep the private launcher and comment credentials out of the reply.
