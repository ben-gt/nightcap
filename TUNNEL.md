# Public test tunnel (Cloudflare)

Exposes the running nightcap web container on a public HTTPS URL so people can
poke at it from outside the host.

| Route      | Public URL                 | Agent container        |
|------------|----------------------------|------------------------|
| Cloudflare | https://nightcap.gnrl.tech | `nightcap-cloudflared` |

The tunnel points at the web container `nightcap-web`, which publishes
**host port 3030** (→ container 8080, nginx). nginx serves the static app and
proxies `/api/` to the internal auth API, so the whole stack — app and
phone+OTP login — works through the tunnel.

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

## Verifying

```bash
curl -sI https://nightcap.gnrl.tech/              # expect HTTP/2 200
curl -s  https://nightcap.gnrl.tech/healthz       # expect: ok (nginx)
curl -s  https://nightcap.gnrl.tech/api/healthz   # expect: ok (auth API via nginx proxy)
```

Comparing the public body against `curl -s http://localhost:3030/` is the
cheapest way to confirm you are getting the real app and not a tunnel error
page or an nginx default page. Via Cloudflare expect one extra `<script>`
before `</body>` (Cloudflare's bot-management snippet) with everything else
identical.
