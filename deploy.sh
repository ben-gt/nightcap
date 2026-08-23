#!/usr/bin/env bash
# deploy.sh — LEGACY: deploy the Expo web build to Fly.io.
#
# The canonical deployment is now docker compose + the Cloudflare tunnel
# (see DOCKER_DEV.md and TUNNEL.md). This script only deploys the static
# web bundle; the SuperTokens auth stack (postgres + core + api) does NOT
# run on Fly, so login will not work on a Fly deploy without extra work.
#
# The bundle is environment-independent (auth uses same-origin /api/auth),
# so no build args are required.

set -euo pipefail

cd "$(dirname "$0")"

if ! command -v flyctl >/dev/null 2>&1; then
  echo "Error: flyctl not found in PATH." >&2
  echo "Install: curl -L https://fly.io/install.sh | sh" >&2
  exit 1
fi

echo "NOTE: Fly deploy is legacy — it serves the static web app only," >&2
echo "without the SuperTokens auth API. See DOCKER_DEV.md for the full stack." >&2

flyctl deploy "$@"

echo "Done. Open with: flyctl open"
