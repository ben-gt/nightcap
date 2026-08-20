# Deploying to Fly.io

Two Fly apps:

1. **Web** (this directory) — the Expo web export as a static site behind nginx.
2. **Auth server** (`server/`) — Better Auth on Hono + SQLite, handling
   email/password and passkey (WebAuthn) authentication.

## Files

- `Dockerfile` — multi-stage: builds `expo export --platform web`, then serves with nginx.
- `nginx.conf` — SPA-aware fallback for expo-router routes, long-cache for `/_expo` and `/assets`, `/healthz` endpoint.
- `fly.toml` — Fly app config (port 8080, auto-stop, health check on `/healthz`).
- `.dockerignore` — keeps node_modules, .git, .env etc. out of the build context.
- `deploy.sh` — wraps `flyctl deploy`, passing your local `.env.deploy` values as Docker build args.
- `.env.deploy.example` — template for the `EXPO_PUBLIC_API_URL` build arg.
- `server/Dockerfile`, `server/fly.toml` — the auth server's own deploy config.

## One-time setup

```bash
# Install flyctl
curl -L https://fly.io/install.sh | sh

# Log in
flyctl auth login

# Create the app (skip deploying — we want to deploy with build args)
flyctl launch --no-deploy --copy-config --name roadside-rooms --region syd
# (Pick any region you like; `syd` is closest to AU. Update fly.toml's `app`
#  field if you choose a different name.)

# Copy and fill in env values
cp .env.deploy.example .env.deploy
$EDITOR .env.deploy
```

## Deploying

```bash
./deploy.sh
```

The script reads `.env.deploy` and runs:

```
flyctl deploy --build-arg EXPO_PUBLIC_API_URL=https://roadside-rooms-auth.fly.dev
```

Open the deployed app:

```bash
flyctl open
```

## Why build args (not Fly secrets)?

`EXPO_PUBLIC_*` env vars are inlined into the JS bundle by Metro at
`expo export` time. They have to be present **during the Docker build**, not
at runtime. Fly secrets are only injected into the running container, which is
too late for a static export — so we use Docker build args instead.

If you ever add a server component that needs runtime secrets, switch those to
`flyctl secrets set` and read them via `process.env` server-side.

## Auth server (`server/`)

Deploy the auth server **first** — the web build needs its URL baked in as
`EXPO_PUBLIC_API_URL`.

```bash
cd server
flyctl launch --no-deploy --copy-config --name roadside-rooms-auth --region syd
flyctl volumes create auth_data --region syd --size 1
flyctl secrets set BETTER_AUTH_SECRET=$(openssl rand -base64 32)
flyctl secrets set BETTER_AUTH_URL=https://roadside-rooms-auth.fly.dev
flyctl secrets set WEB_ORIGIN=https://roadside-rooms.fly.dev
flyctl secrets set PASSKEY_RP_ID=roadside-rooms.fly.dev
flyctl deploy
```

Notes:

- SQLite lives on the `auth_data` volume, so run **exactly one machine**
  (`min_machines_running = 0` with auto-stop is fine; don't scale out).
  Swapping to Postgres later is a one-line change in `server/src/auth.ts`.
- Schema migrations run automatically on boot (`npm run start`).
- `WEB_ORIGIN` / `PASSKEY_RP_ID` must match the web app's public domain —
  passkeys are bound to that domain (the WebAuthn "relying party ID"). If you
  later move to a custom domain, users' existing passkeys won't transfer;
  set the RP ID to your real domain before inviting real users.

## Local development

```bash
# Terminal 1: auth server on :3000 (SQLite in server/data/)
cd server && npm install && npm run migrate && BETTER_AUTH_SECRET=$(openssl rand -base64 32) npm run dev

# Terminal 2: Expo (EXPO_PUBLIC_API_URL defaults to http://localhost:3000)
npm run web
```
