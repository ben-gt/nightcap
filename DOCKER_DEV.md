# Local dev with Docker Compose

Builds the Expo web static export and serves it with nginx on
**http://localhost:3030**.

```bash
docker compose up --build
```

That's the whole setup — no files to copy, no env vars to export first.

## What it does

`docker-compose.yml` drives the same multi-stage `Dockerfile` used for the
Fly.io deploy:

1. **build stage** — `npm ci` then `npx expo export --platform web` with
   `CI=1` set, so nothing prompts for input mid-build.
2. **runtime stage** — nginx serving the static bundle, published on host port
   `3030` (container port `8080`) to stay clear of other local services.

## Auth0 values

`expo export` inlines `EXPO_PUBLIC_*` into the JS bundle at build time, so they
have to be Docker **build args** — setting them at runtime is too late.

The compose file supplies throwaway defaults:

| Var | Dev default |
| --- | --- |
| `EXPO_PUBLIC_AUTH0_DOMAIN` | `dev-local.us.auth0.com` |
| `EXPO_PUBLIC_AUTH0_CLIENT_ID` | `localdevclientid0000000000000000` |
| `EXPO_PUBLIC_AUTH0_AUDIENCE` | `https://api.local.dev` |

These are placeholders, not a real tenant: the app builds and renders, but
**logging in will fail**. To build against a real Auth0 tenant, either export
the vars in your shell or put them in `.env.deploy` (gitignored) and run:

```bash
docker compose --env-file .env.deploy up --build
```

`.env.deploy` ships with these same dummy values so it works out of the box.
`./deploy.sh` (Fly.io) refuses to run while they are still placeholders — swap
in real values before deploying.

## Rebuilding after code changes

The web export is a static bundle baked into the image, so a bind mount would
not regenerate it — re-run:

```bash
docker compose up --build
```

On Docker Compose >= 2.22 you can automate this by adding a `develop.watch`
block with `action: rebuild`. It is intentionally not in the compose file
because older Compose versions reject the schema outright, which would break
plain `docker compose up`.

## Useful commands

```bash
docker compose up --build          # build + run in the foreground
docker compose up -d --build       # ... detached
docker compose logs -f web         # tail nginx logs
docker compose ps                  # health status (via /healthz)
docker compose down                # stop and remove
docker compose build --no-cache    # force a clean rebuild
```
