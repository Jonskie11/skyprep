#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this installer as root." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "[1/6] Installing system packages..."
apt-get update -y
apt-get install -y --no-install-recommends ca-certificates curl xz-utils caddy

echo "[2/6] Installing Node.js 24..."
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if (( NODE_MAJOR < 24 )); then
  BASE="https://nodejs.org/dist/latest-v24.x"
  curl -fsSL "$BASE/SHASUMS256.txt" -o /tmp/node-SHASUMS256.txt
  NODE_FILE="$(awk '/node-v24\..*-linux-x64\.tar\.xz$/ {print $2; exit}' /tmp/node-SHASUMS256.txt)"
  if [[ -z "$NODE_FILE" ]]; then
    echo "Could not find a Node 24 linux-x64 tarball." >&2
    exit 1
  fi
  curl -fsSL "$BASE/$NODE_FILE" -o "/tmp/$NODE_FILE"
  (cd /tmp && grep -E "  ${NODE_FILE}$" SHASUMS256.txt | sha256sum -c -)
  tar -xJf "/tmp/$NODE_FILE" -C /usr/local --strip-components=1
  rm -f "/tmp/$NODE_FILE" /tmp/node-SHASUMS256.txt
fi
hash -r
node -v
npm -v

echo "[3/6] Creating the service user and data directory..."
if ! id -u skychat >/dev/null 2>&1; then
  useradd --system --home-dir /var/lib/skychat --shell /usr/sbin/nologin --user-group skychat
fi
install -d -o skychat -g skychat -m 750 /var/lib/skychat

echo "[4/6] Installing production server dependencies..."
cd /opt/skychat/server
npm ci --omit=dev --no-audit --no-fund

if [[ ! -f /etc/skychat.env ]]; then
  echo "Missing /etc/skychat.env." >&2
  exit 1
fi
chmod 600 /etc/skychat.env

echo "[5/6] Writing the systemd unit and Caddy config..."
cat >/etc/systemd/system/skychat.service <<'EOF'
[Unit]
Description=SkyChat study messenger
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=skychat
Group=skychat
WorkingDirectory=/opt/skychat
EnvironmentFile=/etc/skychat.env
ExecStart=/usr/local/bin/node /opt/skychat/server/src/server.js
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true
ReadWritePaths=/var/lib/skychat

[Install]
WantedBy=multi-user.target
EOF

HOST="$(grep -E '^SKYCHAT_HOST=' /etc/skychat.env | tail -n 1 | cut -d= -f2- | tr -d '\r' || true)"
HOST="${HOST#http://}"
HOST="${HOST#https://}"
HOST="${HOST%/}"
if [[ -z "$HOST" ]]; then
  IP="$(curl -fsS --retry 5 -H 'Metadata-Flavor: Google' \
    http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip)"
  HOST="${IP//./-}.sslip.io"
fi

cat >/etc/caddy/Caddyfile <<EOF
$HOST {
	encode zstd gzip
	reverse_proxy 127.0.0.1:12001
}
EOF

caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile

echo "[6/6] Starting SkyChat and Caddy..."
systemctl daemon-reload
systemctl enable skychat >/dev/null
systemctl restart skychat
systemctl enable caddy >/dev/null 2>&1 || true
systemctl restart caddy

HEALTHY=0
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:12001/api/health; then
    HEALTHY=1
    echo
    break
  fi
  sleep 1
done

if [[ "$HEALTHY" != "1" ]]; then
  echo "SkyChat did not become healthy. Recent logs:" >&2
  journalctl -u skychat -n 80 --no-pager >&2 || true
  exit 1
fi

echo "SkyChat is running at https://$HOST"
