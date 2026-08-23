# Public test tunnels

Exposes the already-running nightcap web container on public HTTPS URLs so
people can poke at it from outside the host. This is for testing only — it is
not the production deploy (see [FLY_DEPLOY.md](FLY_DEPLOY.md) for that).

Two independent tunnels run side by side in front of the same container:

| Route      | Public URL                                  | Agent container       |
|------------|---------------------------------------------|-----------------------|
| Cloudflare | https://nightcap.gnrl.tech                  | `nightcap-cloudflared`|
| ngrok      | https://nightcap-web-3030.ngrok-free.dev    | `nightcap-ngrok`      |

Both point at the same origin: the web container `nightcap-web` publishes
**host port 3030** (→ container 8080, nginx).

## Cloudflare tunnel

A **remotely-managed** tunnel: the ingress rules (public hostname → service
target) live in the Cloudflare Zero Trust dashboard, not in this repo. The
agent runs from [docker-compose.tunnel.yml](docker-compose.tunnel.yml) — a
separate compose project so it can never recreate `nightcap-web` — and only
needs the tunnel token, read from `.env.tunnel` (gitignored, never commit it):

```
TUNNEL_TOKEN=<token from the Cloudflare dashboard>
```

```bash
docker compose -f docker-compose.tunnel.yml up -d     # start
docker compose -f docker-compose.tunnel.yml logs -f   # watch connections
docker compose -f docker-compose.tunnel.yml down      # stop
```

Healthy startup logs show ~4 `Registered tunnel connection` lines and an
`Updated to new configuration` line echoing the dashboard-side ingress —
currently `nightcap.gnrl.tech → http://localhost:3030`. The container uses
`network_mode: host` so that `localhost:3030` in that dashboard config
resolves to the host's published port; don't switch it to bridge networking.

To change the public hostname or service target, edit the tunnel's Public
Hostname in the Cloudflare dashboard — no changes on this box are needed.

## ngrok

- `tunnel.sh` runs an **ngrok agent as a detached Docker container** named
  `nightcap-ngrok` (`ngrok/ngrok:3-alpine`, `--restart unless-stopped`).
- Public URL: **https://nightcap-web-3030.ngrok-free.dev**

```bash
./tunnel.sh          # start (or restart) and verify
./tunnel.sh status   # container status + public URL
./tunnel.sh stop     # tear it down
```

The script reads the ngrok authtoken from `~/.config/ngrok/ngrok.yml` (or
`NGROK_AUTHTOKEN`) at run time and passes it to the container as an env var.
No token is stored in this repo.

### Host-specific gotchas (ngrok)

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

## Verifying

```bash
curl -sI https://nightcap.gnrl.tech/                        # expect HTTP/2 200
curl -s  https://nightcap.gnrl.tech/healthz                 # expect: ok
curl -sI https://nightcap-web-3030.ngrok-free.dev/          # expect HTTP/2 200, server: nginx
curl -s  https://nightcap-web-3030.ngrok-free.dev/healthz   # expect: ok
```

Comparing the public body against `curl -s http://localhost:3030/` is the
cheapest way to confirm you are getting the real app and not a tunnel error
page or an nginx default page. Via ngrok the two are byte-identical; via
Cloudflare expect one extra `<script>` before `</body>` (Cloudflare's
bot-management snippet) with everything else identical.
