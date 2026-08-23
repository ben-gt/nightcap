# Deploying to Fly.io (LEGACY)

> **This path is legacy.** The canonical deployment is docker compose + the
> Cloudflare tunnel — see [DOCKER_DEV.md](DOCKER_DEV.md) and
> [TUNNEL.md](TUNNEL.md). A Fly deploy serves only the static web bundle;
> the SuperTokens auth stack (postgres + core + api behind nginx `/api/`)
> does not run on Fly, so **login will not work** on a Fly deploy without
> porting those services too.

This deploys the Expo web export as a static site behind nginx.

## Files

- `Dockerfile` — multi-stage: builds `expo export --platform web`, then serves with nginx.
- `nginx.conf` — SPA fallback for expo-router routes, gzip, healthcheck at `/healthz`,
  and an `/api/` proxy to the (compose-only) auth API.
- `fly.toml` — app config: port 8080, auto stop/start, health checks.
- `.dockerignore` — keeps node_modules, .git, .env etc. out of the build context.
- `deploy.sh` — wraps `flyctl deploy`.

The web bundle is environment-independent — auth calls the same-origin
`/api/auth`, so there are no build args or baked-in domains.

## One-time setup

```bash
curl -L https://fly.io/install.sh | sh
flyctl auth login
flyctl launch --no-deploy --copy-config --name roadside-rooms --region syd
```

## Deploying

```bash
./deploy.sh
```
