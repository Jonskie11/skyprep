#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
ZONE="${ZONE:-us-central1-a}"
REGION="${REGION:-${ZONE%-*}}"
INSTANCE="${INSTANCE:-skychat}"
IP_NAME="${IP_NAME:-skychat-ip}"

if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "Set PROJECT_ID or run: gcloud config set project YOUR_PROJECT_ID" >&2
  exit 1
fi

read_env_value() {
  local key="$1" file="$2" value=""
  [[ -f "$file" ]] || return 0
  value="$(grep -E "^[[:space:]]*${key}[[:space:]]*=" "$file" | tail -n 1 | sed -E 's/^[^=]*=//' | tr -d '\r' || true)"
  value="${value#\"}"; value="${value%\"}"
  value="${value#\'}"; value="${value%\'}"
  printf '%s' "$value"
}

LOCAL_ENV="${SKYCHAT_ENV_FILE:-$ROOT/messenger/server/.env}"
SUPABASE_URL="${SUPABASE_URL:-$(read_env_value SUPABASE_URL "$LOCAL_ENV")}"
SUPABASE_PUBLISHABLE_KEY="${SUPABASE_PUBLISHABLE_KEY:-$(read_env_value SUPABASE_PUBLISHABLE_KEY "$LOCAL_ENV")}"
GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-$(read_env_value GOOGLE_CLIENT_ID "$LOCAL_ENV")}"
GOOGLE_DRIVE_CLIENT_ID="${GOOGLE_DRIVE_CLIENT_ID:-$(read_env_value GOOGLE_DRIVE_CLIENT_ID "$LOCAL_ENV")}"
GOOGLE_DRIVE_CLIENT_SECRET="${GOOGLE_DRIVE_CLIENT_SECRET:-$(read_env_value GOOGLE_DRIVE_CLIENT_SECRET "$LOCAL_ENV")}"
SKYCHAT_MAX_FILE="${SKYCHAT_MAX_FILE:-$(read_env_value SKYCHAT_MAX_FILE "$LOCAL_ENV")}"

if [[ -n "${SKYCHAT_HOST:-}" ]]; then
  HOST="${SKYCHAT_HOST#http://}"
  HOST="${HOST#https://}"
  HOST="${HOST%/}"
else
  IP="$(gcloud compute addresses describe "$IP_NAME" --region "$REGION" --project "$PROJECT_ID" --format='get(address)' 2>/dev/null || true)"
  if [[ -z "$IP" ]]; then
    echo "No static IP named $IP_NAME in $REGION. Run setup-gce.sh first." >&2
    exit 1
  fi
  HOST="${IP//./-}.sslip.io"
fi

SKYPREP_URL="${SKYPREP_URL:-https://work-1-uzwhdndjlcgylrkl.prod-runtime.all-hands.dev}"
GOOGLE_DRIVE_REDIRECT_URI="${GOOGLE_DRIVE_REDIRECT_URI:-https://$HOST/api/drive/oauth/callback}"

if [[ -z "$SUPABASE_URL" || -z "$SUPABASE_PUBLISHABLE_KEY" ]]; then
  echo "Warning: Supabase values were not found. Google sign-in will be disabled; email/password sign-in still works." >&2
fi

echo "Project: $PROJECT_ID"
echo "Zone:    $ZONE"
echo "Host:    https://$HOST"

if [[ "${SKIP_WEB_BUILD:-0}" != "1" ]]; then
  echo "Building SkyChat web client..."
  (
    cd "$ROOT/deploy/skychat-live/web"
    npm ci --no-audit --no-fund
    npm run build
  )
fi
if [[ ! -f "$ROOT/deploy/skychat-live/web/dist/index.html" ]]; then
  echo "Missing deploy/skychat-live/web/dist. Run without SKIP_WEB_BUILD=1 or build the web app first." >&2
  exit 1
fi

STAGE="$(mktemp -d)"
TAR="$(mktemp /tmp/skychat-gce.XXXXXX.tar.gz)"
ENV_TMP="$(mktemp)"
chmod 600 "$ENV_TMP"
cleanup() {
  rm -rf "$STAGE"
  rm -f "$TAR" "$ENV_TMP"
}
trap cleanup EXIT

mkdir -p "$STAGE/web"
cp -R "$ROOT/deploy/skychat-live/server" "$STAGE/server"
cp -R "$ROOT/deploy/skychat-live/web/dist" "$STAGE/web/dist"
cp "$SCRIPT_DIR/remote-install.sh" "$STAGE/remote-install.sh"
tar -czf "$TAR" -C "$STAGE" .

append_env() {
  local key="$1" value="$2"
  if [[ -n "$value" ]]; then
    printf '%s=%s\n' "$key" "$value" >> "$ENV_TMP"
  fi
}

append_env NODE_ENV production
append_env PORT 12001
append_env SKYCHAT_DATA /var/lib/skychat
append_env SKYCHAT_WEB /opt/skychat/web/dist
append_env SKYCHAT_HOST "$HOST"
append_env SKYPREP_URL "$SKYPREP_URL"
append_env SUPABASE_URL "$SUPABASE_URL"
append_env SUPABASE_PUBLISHABLE_KEY "$SUPABASE_PUBLISHABLE_KEY"
append_env GOOGLE_CLIENT_ID "$GOOGLE_CLIENT_ID"
append_env GOOGLE_DRIVE_CLIENT_ID "$GOOGLE_DRIVE_CLIENT_ID"
append_env GOOGLE_DRIVE_CLIENT_SECRET "$GOOGLE_DRIVE_CLIENT_SECRET"
append_env GOOGLE_DRIVE_REDIRECT_URI "$GOOGLE_DRIVE_REDIRECT_URI"
append_env SKYCHAT_MAX_FILE "$SKYCHAT_MAX_FILE"

echo "Uploading package over IAP..."
gcloud compute scp --tunnel-through-iap --project "$PROJECT_ID" --zone "$ZONE" \
  "$TAR" "$INSTANCE:/tmp/skychat-gce.tar.gz"
gcloud compute scp --tunnel-through-iap --project "$PROJECT_ID" --zone "$ZONE" \
  "$ENV_TMP" "$INSTANCE:/tmp/skychat.env"

echo "Installing on the VM..."
gcloud compute ssh "$INSTANCE" --tunnel-through-iap --project "$PROJECT_ID" --zone "$ZONE" --quiet \
  --command "sudo systemctl stop skychat 2>/dev/null || true; sudo rm -rf /opt/skychat/server /opt/skychat/web; sudo mkdir -p /opt/skychat; sudo tar -xzf /tmp/skychat-gce.tar.gz -C /opt/skychat; sudo install -m 600 /tmp/skychat.env /etc/skychat.env; sudo bash /opt/skychat/remote-install.sh; sudo rm -f /tmp/skychat.env /tmp/skychat-gce.tar.gz"

echo
echo "SkyChat should be live at: https://$HOST"
echo "Then set VITE_SKYCHAT_URL=https://$HOST in .env and rebuild SkyPrep."
echo "Waiting for the health endpoint and certificate..."
if curl -fsS --retry 12 --retry-delay 5 --retry-connrefused "https://$HOST/api/health"; then
  echo
else
  echo
  echo "Health check did not answer yet. Check the VM logs with:" >&2
  echo "  gcloud compute ssh $INSTANCE --zone $ZONE --tunnel-through-iap --command 'sudo journalctl -u skychat -n 80 --no-pager'" >&2
  echo "  gcloud compute ssh $INSTANCE --zone $ZONE --tunnel-through-iap --command 'sudo journalctl -u caddy -n 80 --no-pager'" >&2
fi
