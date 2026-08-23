#!/usr/bin/env bash
# tunnel.sh — expose the locally-running nightcap web container on a public ngrok URL.
#
# The nightcap web container publishes host port 3030 (-> container 8080). This
# script puts an ngrok agent in front of it as a detached Docker container, so the
# tunnel outlives the shell that started it and comes back after a host reboot.
#
# Usage:
#   ./tunnel.sh            # start (or restart) the tunnel and verify it
#   ./tunnel.sh stop       # tear the tunnel down
#   ./tunnel.sh status     # show container status + public URL
#
# Requirements: docker, and an ngrok authtoken in ~/.config/ngrok/ngrok.yml
# (or the NGROK_AUTHTOKEN env var). The token is read at run time and passed to
# the container — it is never written into this repo.
#
# Notes:
#   - NGROK_URL must be a domain reserved on the ngrok account. Do not leave it
#     unset: with no --url, ngrok grabs the account's *default* static domain,
#     which on this host is already claimed by another project's tunnel and
#     fails with ERR_NGROK_334.
#   - The agent's inspection API is published on 127.0.0.1:$WEB_PORT rather than
#     the usual 4040, because another ngrok agent on this host already owns 4040.

set -euo pipefail

cd "$(dirname "$0")"

CONTAINER="${CONTAINER:-nightcap-ngrok}"
IMAGE="${IMAGE:-ngrok/ngrok:3-alpine}"
LOCAL_PORT="${LOCAL_PORT:-3030}"
WEB_PORT="${WEB_PORT:-4041}"
NGROK_URL="${NGROK_URL:-https://nightcap-web-3030.ngrok-free.dev}"
NGROK_CONFIG="${NGROK_CONFIG:-$HOME/.config/ngrok/ngrok.yml}"

api() { curl -fsS -m 5 "http://127.0.0.1:${WEB_PORT}/api/tunnels"; }

public_url() {
  api | python3 -c 'import sys,json; print(json.load(sys.stdin)["tunnels"][0]["public_url"])'
}

case "${1:-start}" in
  stop)
    docker rm -f "$CONTAINER" >/dev/null 2>&1 && echo "Stopped $CONTAINER." || echo "$CONTAINER was not running."
    exit 0
    ;;
  status)
    docker ps -a --filter "name=^/${CONTAINER}$" --format 'container: {{.Names}} ({{.Status}})'
    public_url 2>/dev/null && exit 0
    echo "No tunnel registered on the local ngrok API (127.0.0.1:${WEB_PORT})." >&2
    exit 1
    ;;
  start) ;;
  *) echo "Usage: $0 [start|stop|status]" >&2; exit 2 ;;
esac

# Resolve the authtoken: env var wins, otherwise read it out of the ngrok config.
TOKEN="${NGROK_AUTHTOKEN:-}"
if [[ -z "$TOKEN" && -f "$NGROK_CONFIG" ]]; then
  TOKEN="$(awk -F': *' '/authtoken/{print $2; exit}' "$NGROK_CONFIG" | tr -d '"'"'"' \r')"
fi
if [[ -z "$TOKEN" ]]; then
  echo "Error: no ngrok authtoken found." >&2
  echo "Set NGROK_AUTHTOKEN, or run: ngrok config add-authtoken <token>" >&2
  exit 1
fi

# Fail fast if the thing we are meant to be exposing isn't actually up.
if ! curl -fsS -m 5 -o /dev/null "http://localhost:${LOCAL_PORT}/healthz"; then
  echo "Error: nothing healthy on http://localhost:${LOCAL_PORT}/healthz — start the web container first." >&2
  exit 1
fi

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true

# host.docker.internal (via host-gateway) lets the bridged container reach the
# published port on the host. Host networking would collide with the other
# ngrok agent's 4040.
docker run -d --name "$CONTAINER" --restart unless-stopped \
  --add-host host.docker.internal:host-gateway \
  -p "127.0.0.1:${WEB_PORT}:4040" \
  -e NGROK_AUTHTOKEN="$TOKEN" \
  "$IMAGE" http "host.docker.internal:${LOCAL_PORT}" \
    --url "$NGROK_URL" --log stdout --log-format logfmt >/dev/null

# Wait for the agent to register the tunnel.
for _ in $(seq 1 20); do
  if URL="$(public_url 2>/dev/null)"; then break; fi
  sleep 1
done

if [[ -z "${URL:-}" ]]; then
  echo "Error: tunnel did not come up. Recent log:" >&2
  docker logs --tail 20 "$CONTAINER" >&2
  exit 1
fi

# Verify end to end over the public URL, not just that the agent claims success.
code="$(curl -s -o /dev/null -w '%{http_code}' -m 20 "${URL}/")"
health="$(curl -s -m 20 "${URL}/healthz" || true)"
echo "Public URL: $URL"
echo "GET /        -> HTTP $code"
echo "GET /healthz -> $health"
[[ "$code" == "200" && "$health" == "ok" ]] || { echo "Verification failed." >&2; exit 1; }
echo "Tunnel is live."
