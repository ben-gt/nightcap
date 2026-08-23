# Running the stack with Docker Compose

Builds and runs the whole nightcap stack — static web app, SuperTokens auth,
and postgres — with only nginx published on **http://localhost:3030**.

```bash
cp .env.example .env      # then fill in POSTGRES_PASSWORD + SUPERTOKENS_API_KEY
docker compose up -d --build
```

## Services (docker-compose.yml)

| Service      | Image                                    | Exposure |
| ------------ | ---------------------------------------- | -------- |
| `web`        | nginx + Expo static export (Dockerfile)  | host **3030** → 8080 (the only published port) |
| `api`        | Node 20 + Express + supertokens-node (`server/`) | internal `:3001` only |
| `supertokens`| supertokens-postgresql core (pinned tag) | internal `:3567` only |
| `db`         | postgres:16 (named volume `db-data`)     | internal `:5432` only |

nginx proxies `/api/` to the `api` container, so the browser only ever talks
to one origin. The Cloudflare tunnel (see [TUNNEL.md](TUNNEL.md)) points at
host port 3030 and makes the same stack available at
https://nightcap.gnrl.tech.

## Phone + OTP login (dev)

There is no SMS provider wired up: the OTP is printed to the api container's
stdout instead. Get it with:

```bash
docker compose logs api | grep 'OTP for'
# === OTP for +61412345678: 123456 ===
```

Log in from the app's Profile tab → Sign In → enter your phone number →
grab the code from the logs → enter it.

### Granting the vendor role (unlocks /admin/*)

```bash
docker compose exec api node scripts/grant-role.js +61412345678 vendor
```

(The user must have logged in at least once first. Sign out/in afterwards to
refresh roles in the app.)

## Rebuilding after code changes

The web export is a static bundle baked into the image, so a bind mount would
not regenerate it — re-run:

```bash
docker compose up -d --build
```

The Expo export takes 2–4 minutes; be patient.

## Useful commands

```bash
docker compose up -d --build       # build + run detached
docker compose logs -f api         # auth API logs (incl. OTP codes)
docker compose logs -f supertokens # core logs
docker compose ps                  # health status
docker compose down                # stop and remove (db volume survives)
```
