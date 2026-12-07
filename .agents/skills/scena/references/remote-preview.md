# Open a review remotely

Run `scena open <path> --no-browser` on the machine that holds the HTML. Save the review ID, port, and path from `Review URL`. Scena listens on `127.0.0.1` and checks the exact HTTP host and origin. Preserve the origin or verify that an existing proxy supports it.

For a remote handoff, set `skill_dir` to the directory containing this skill's `SKILL.md`. Run the capability check once:

```sh
bash "$skill_dir/scripts/check-remote.sh" "$review_url"
```

Read the `key=value` output as data. `ssh_session`, `herdr_pane`, and `rex_context` report session signals. `rex_clients` counts the connected apps or reports `unavailable`. `tailscale_ipv4` and `tailscale_dns` are empty when detection fails. The script does not open a browser or create a tunnel.

## Rex

When `rex_clients` is greater than zero, use the app for the current pane or the client the author names. Rex can open localhost URLs on that device and forward the port. Use `rex open` only with a route that preserves Scena's browser origin or an existing endpoint you have verified. A forward that assigns a different port can return HTTP 403. Use SSH with the same port when the Rex route cannot be verified.

## SSH and Herdr

For an SSH client, keep the same port on both ends and use `127.0.0.1` in the browser URL. Run this on the device that will open the browser, using its SSH destination or alias for the Scena host:

```sh
ssh -N -o ExitOnForwardFailure=yes \
  -L "127.0.0.1:${port}:127.0.0.1:${port}" "$ssh_target"
```

Open the original `Review URL` on that device after the tunnel is up. If you cannot run commands on the device, provide the command and label the URL as requiring the tunnel. A Herdr pane can keep an SSH tunnel running when Herdr runs on the browser's device. An SSH client connected to remote Herdr does not forward the Scena port by itself. If the local port is already in use, use a different Scena port by starting a separate profile, or use an existing verified proxy.

## Tailscale

Use `tailscale_dns` or `tailscale_ipv4` as the SSH destination if SSH is available on that address.

If the author asks for a direct Tailscale link, add `--tailscale-link` before the URL in the script call. With `curl` and `jq` available, the script checks existing private Serve routes for this Scena port. It prints `tailscale_url` only after the page responds and the review API returns the expected ID. Use SSH if `tailscale_url` is empty. Keep Scena on loopback.

## Report the result

Put the verified browser URL first. If verification only ran on the Scena host, state that and tell the author which tunnel the URL needs. Include the review ID and source path. Keep the private launcher and comment credentials out of the reply.
