#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
ZONE="${ZONE:-us-central1-a}"
REGION="${REGION:-${ZONE%-*}}"
INSTANCE="${INSTANCE:-skychat}"
IP_NAME="${IP_NAME:-skychat-ip}"
MACHINE_TYPE="${MACHINE_TYPE:-e2-micro}"
DISK_SIZE="${DISK_SIZE:-30GB}"
DISK_TYPE="${DISK_TYPE:-pd-standard}"
IMAGE_FAMILY="${IMAGE_FAMILY:-debian-12}"
IMAGE_PROJECT="${IMAGE_PROJECT:-debian-cloud}"

if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "Set PROJECT_ID or run: gcloud config set project YOUR_PROJECT_ID" >&2
  exit 1
fi

case "$ZONE" in
  us-central1-*|us-west1-*|us-east1-*) ;;
  *) echo "Warning: $ZONE is not one of the Always Free zones (us-central1, us-west1, us-east1)." >&2 ;;
esac

echo "Project:  $PROJECT_ID"
echo "Region:   $REGION"
echo "Zone:     $ZONE"
echo "Instance: $INSTANCE ($MACHINE_TYPE, $DISK_SIZE $DISK_TYPE)"

gcloud config set project "$PROJECT_ID" >/dev/null
gcloud services enable compute.googleapis.com iap.googleapis.com

if ! gcloud compute firewall-rules describe skychat-http --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud compute firewall-rules create skychat-http \
    --project "$PROJECT_ID" \
    --direction=INGRESS \
    --action=ALLOW \
    --rules=tcp:80,tcp:443 \
    --source-ranges=0.0.0.0/0 \
    --target-tags=skychat \
    --description="Public HTTP/HTTPS for SkyChat"
else
  echo "Firewall rule skychat-http already exists."
fi

if ! gcloud compute firewall-rules describe skychat-ssh --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud compute firewall-rules create skychat-ssh \
    --project "$PROJECT_ID" \
    --direction=INGRESS \
    --action=ALLOW \
    --rules=tcp:22 \
    --source-ranges=35.235.240.0/20 \
    --target-tags=skychat \
    --description="IAP SSH for SkyChat"
else
  echo "Firewall rule skychat-ssh already exists."
fi

if ! gcloud compute addresses describe "$IP_NAME" --region "$REGION" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud compute addresses create "$IP_NAME" --region "$REGION" --project "$PROJECT_ID"
else
  echo "Static address $IP_NAME already exists."
fi

IP="$(gcloud compute addresses describe "$IP_NAME" --region "$REGION" --project "$PROJECT_ID" --format='get(address)')"

if ! gcloud compute instances describe "$INSTANCE" --zone "$ZONE" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud compute instances create "$INSTANCE" \
    --project "$PROJECT_ID" \
    --zone "$ZONE" \
    --machine-type "$MACHINE_TYPE" \
    --image-family "$IMAGE_FAMILY" \
    --image-project "$IMAGE_PROJECT" \
    --boot-disk-size "$DISK_SIZE" \
    --boot-disk-type "$DISK_TYPE" \
    --address "$IP" \
    --tags skychat \
    --labels app=skychat \
    --scopes default \
    --description "Always-on SkyChat server"
else
  echo "Instance $INSTANCE already exists."
  STATUS="$(gcloud compute instances describe "$INSTANCE" --zone "$ZONE" --project "$PROJECT_ID" --format='get(status)')"
  if [[ "$STATUS" == "TERMINATED" ]]; then
    echo "Starting stopped instance..."
    gcloud compute instances start "$INSTANCE" --zone "$ZONE" --project "$PROJECT_ID"
  fi
fi

echo "Waiting for SSH through IAP..."
SSH_READY=0
for _ in $(seq 1 30); do
  if gcloud compute ssh "$INSTANCE" \
    --project "$PROJECT_ID" \
    --zone "$ZONE" \
    --tunnel-through-iap \
    --quiet \
    --command "true" >/dev/null 2>&1; then
    SSH_READY=1
    break
  fi
  sleep 5
done

if [[ "$SSH_READY" != "1" ]]; then
  echo "SSH is not ready yet. The VM may still be booting; retry the SSH check in a minute." >&2
fi

echo
echo "Static IP:   $IP"
echo "HTTPS host:  https://${IP//./-}.sslip.io"
echo
echo "Next: bash deploy/gce-always-free/deploy.sh"
