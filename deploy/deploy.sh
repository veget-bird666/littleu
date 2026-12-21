#!/usr/bin/env bash
set -Eeuo pipefail

# Called inside an uploaded release directory containing source and frontend dist.
release_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
root_dir="$(dirname -- "$release_dir")"
tag="${1:?Usage: deploy.sh COMMIT_SHA [PORT]}"
port="${2:-8080}"
[[ "$tag" =~ ^[0-9a-f]{40}$ ]] || { echo 'Invalid commit SHA'; exit 1; }
[[ "$port" =~ ^[0-9]+$ ]] && (( port >= 1 && port <= 65535 )) || { echo 'Invalid port'; exit 1; }
exec 9>"$root_dir/deploy.lock"
flock -w 600 9

previous="$(readlink -f "$root_dir/current" 2>/dev/null || true)"
cd "$release_dir"
printf 'LITTLEU_IMAGE_TAG=%s\nLITTLEU_PORT=%s\n' "$tag" "$port" > .env
# Build before touching running containers; reuse cached base images and dependencies.
sudo -n docker compose build

rollback() {
    echo 'Deployment failed. Restoring previous release if available.' >&2
    sudo -n docker compose logs --tail 60 || true
    if [[ -n "$previous" && -f "$previous/compose.yaml" && "$previous" != "$release_dir" ]]; then
        (cd "$previous" && sudo -n docker compose up -d --no-build --pull never --wait --wait-timeout 120) || true
    fi
}
trap rollback ERR
sudo -n docker compose up -d --no-build --pull never --wait --wait-timeout 120
for attempt in {1..20}; do
    if curl --fail --silent --max-time 5 "http://127.0.0.1:$port/api/health" && \
       curl --fail --silent --max-time 5 "http://127.0.0.1:$port/" -o /dev/null; then
        ln -sfn "$release_dir" "$root_dir/current"
        rm -f release.tar.gz
        echo "Deployment successful: $tag on port $port"
        exit 0
    fi
    sleep 3
done
echo 'HTTP health check failed' >&2
false
