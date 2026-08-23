# Public test tunnel

Exposes the already-running nightcap web container on a public HTTPS URL so
people can poke at it from outside the host. This is for testing only — it is
not the production deploy (see [FLY_DEPLOY.md](FLY_DEPLOY.md) for that).

## Current setup

- The web container `nightcap-web` publishes **host port 3030** (→ container 8080, nginx).
- `tunnel.sh` runs an **ngrok agent as a detached Docker container** named
  `nightcap-ngrok` (`ngrok/ngrok:3-alpine`, `--restart unless-stopped`) in front of it.
- Public URL: **https://nightcap-web-3030.ngrok-free.dev**

```bash
./tunnel.sh          # start (or restart) and verify
./tunnel.sh status   # container status + public URL
./tunnel.sh stop     # tear it down
```

The script reads the ngrok authtoken from `~/.config/ngrok/ngrok.yml` (or
`NGROK_AUTHTOKEN`) at run time and passes it to the container as an env var.
No token is stored in this repo.

## Host-specific gotchas

This host already runs other tunnels, so two things are deliberately non-default:

1. **Always pass `--url`.** With no `--url`, ngrok assigns the account's
   *default* static domain, which another project's agent already has online —
   the new agent then dies with `ERR_NGROK_334` ("endpoint is already online").
   A distinct reserved domain per project avoids this. Do **not** "fix" it with
   `--pooling-enabled`; that would load-balance unrelated apps onto one URL.
2. **The inspection API is on `127.0.0.1:4041`, not 4040.** The pre-existing
   ngrok agent on this host owns 4040. For the same reason the container uses
   bridge networking plus `--add-host host.docker.internal:host-gateway` to
   reach port 3030, rather than `--network host`.

`cloudflared` is also installed on this host and is a viable fallback
(`cloudflared tunnel --url http://localhost:3030`) if the ngrok account ever
runs out of endpoints.

## Verifying

```bash
curl -sI https://nightcap-web-3030.ngrok-free.dev/          # expect HTTP/2 200, server: nginx
curl -s  https://nightcap-web-3030.ngrok-free.dev/healthz   # expect: ok
```

Comparing the public body against `curl -s http://localhost:3030/` is the
cheapest way to confirm you are getting the real app and not an ngrok
interstitial or an nginx default page — the two should be byte-identical.
