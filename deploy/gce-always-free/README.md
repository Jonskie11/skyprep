# SkyChat on Google Cloud Always Free

This deploys SkyChat on the Google Cloud **Always Free** `e2-micro` VM. It uses a 30 GB standard boot disk for SQLite and uploads, a static IP, Caddy for automatic HTTPS, and a systemd service for the Node server.

The VM stays on all the time. There is no sleep mode and no per-request cold start.

## Read this first

Google Cloud Always Free requires a billing account with a payment method, even when the monthly bill is $0. The free allowance covers:

- one `e2-micro` instance in `us-west1`, `us-central1`, or `us-east1`
- 30 GB-months of **standard** persistent disk
- 1 GB of network egress per month

SkyChat is small, but photo/video messages can use the 1 GB egress allowance quickly. Set a billing budget alert before sharing the app. The script does not create paid resources intentionally, but it cannot prevent charges if you exceed the free limits.

This setup uses `sslip.io` so you get HTTPS without buying a domain:

```text
https://34-123-45-67.sslip.io
```

The dashes replace the dots in the static IP. Caddy obtains and renews the certificate automatically. You can use a real domain instead by setting `SKYCHAT_HOST` before running `deploy.sh` and pointing its DNS `A` record at the static IP.

## Prerequisites

1. A Google Cloud project with billing enabled. In the Console, create a project, then link it to a billing account.
2. The [Google Cloud CLI](https://cloud.google.com/sdk/docs/install) installed locally, or use Cloud Shell. Cloud Shell already has `gcloud` and Node.js, so it is the quickest option if you do not want to install anything locally.
3. Node.js 20+ locally, because the web client is built on your machine before it is uploaded. The VM does not need to compile the React app.
4. Your SkyChat Supabase values. They are already in `messenger/server/.env` in this repository. The deploy script reads that file without printing the values. If you use Cloud Shell, upload the repository or `release/SkyChat-GCE-Deploy.zip` and run from the extracted root. The zip deliberately excludes `.env`; export `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` before deploying, or create `messenger/server/.env` locally.

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
```

## One-time infrastructure

```bash
export PROJECT_ID=your-project-id
export REGION=us-central1
export ZONE=us-central1-a

bash deploy/gce-always-free/setup-gce.sh
```

This creates:

- the `skychat-http` firewall rule for ports 80 and 443
- the `skychat-ssh` firewall rule for IAP SSH only
- a regional static IP named `skychat-ip`
- a Debian 12 `e2-micro` VM named `skychat`, with a 30 GB standard disk and the `skychat` network tag

The script prints the static IP and the HTTPS hostname. Keep the instance in `us-central1`, `us-west1`, or `us-east1`; other regions are not Always Free.

If you use the browser SSH button, it uses IAP. If you prefer direct SSH from your own IP, add a firewall rule for TCP 22 from that IP instead of opening SSH to the world.

## Deploy or update SkyChat

```bash
export PROJECT_ID=your-project-id
export ZONE=us-central1-a

bash deploy/gce-always-free/deploy.sh
```

The deploy script:

1. builds the web client locally
2. packages the server, built web assets, and the remote installer
3. uploads the package over IAP
4. installs Node 24, Caddy, and the production server dependencies on the VM
5. writes `/etc/systemd/system/skychat.service` and `/etc/caddy/Caddyfile`
6. starts SkyChat and waits for `/api/health`

The first HTTPS certificate can take a minute. Re-run the same command for every update. The SQLite database, uploads, and server secret stay in `/var/lib/skychat`.

If you use a custom domain:

```bash
export SKYCHAT_HOST=chat.example.com
bash deploy/gce-always-free/deploy.sh
```

Point `chat.example.com` at the static IP first, and make sure port 80 is reachable so Caddy can complete the HTTP challenge.

## Point SkyPrep at the new SkyChat

The SkyPrep web build currently reads `VITE_SKYCHAT_URL` from `.env`. Change it to the new HTTPS host and rebuild:

```bash
# .env
VITE_SKYCHAT_URL=https://34-123-45-67.sslip.io

npm run build
```

For the Android APK, run `npx cap sync android` and rebuild the APK. For desktop, run `npm run desktop:pack` again. The old build will keep pointing at the previous SkyChat host.

Also update these external settings:

- **Supabase Auth → URL Configuration** — add the new host to Site URL / Redirect URLs, for example `https://34-123-45-67.sslip.io` and `https://34-123-45-67.sslip.io/**`.
- **Google Drive OAuth client** — add `https://34-123-45-67.sslip.io/api/drive/oauth/callback` as an authorized redirect URI if Drive backup is used. The deploy script sets this value in `/etc/skychat.env` automatically.
- **`SKYPREP_URL`** — set it to the public SkyPrep origin so SkyChat allows the handoff back to SkyPrep. The deploy script defaults to `https://work-1-uzwhdndjlcgylrkl.prod-runtime.all-hands.dev`; override it if your SkyPrep URL is different.

## Migrate existing local chats (optional)

The new VM starts with an empty database. To keep the chats from this machine, stop the service, copy the data directory, and fix ownership:

```bash
gcloud compute ssh skychat --zone us-central1-a --tunnel-through-iap \
  --command "sudo systemctl stop skychat && sudo mkdir -p /var/lib/skychat /tmp/skychat-data"

gcloud compute scp --tunnel-through-iap --recurse \
  messenger/server/data/skychat.db \
  messenger/server/data/.secret \
  messenger/server/data/uploads \
  skychat:/tmp/skychat-data --zone us-central1-a

gcloud compute ssh skychat --zone us-central1-a --tunnel-through-iap \
  --command "sudo cp -a /tmp/skychat-data/. /var/lib/skychat/ && sudo chown -R skychat:skychat /var/lib/skychat && sudo systemctl start skychat"
```

Copying `.secret` keeps existing login tokens valid. Without it, accounts still exist but everyone has to sign in again.

## Verify and troubleshoot

```bash
gcloud compute ssh skychat --zone us-central1-a --tunnel-through-iap \
  --command "curl -fsS http://127.0.0.1:12001/api/health"
```

From your computer:

```bash
curl -fsS https://34-123-45-67.sslip.io/api/health
```

If the certificate is not ready yet, wait and retry. Useful logs:

```bash
gcloud compute ssh skychat --zone us-central1-a --tunnel-through-iap \
  --command "sudo journalctl -u skychat -n 100 --no-pager"
gcloud compute ssh skychat --zone us-central1-a --tunnel-through-iap \
  --command "sudo journalctl -u caddy -n 100 --no-pager"
```

Check the firewall if HTTPS does not load:

```bash
gcloud compute firewall-rules describe skychat-http
```

## Backups and costs

- The free disk allowance is 30 GB-months of **standard** disk. Do not add a second disk or switch to SSD without expecting a charge.
- Snapshots are not covered by the free tier. A simple backup is to download `/var/lib/skychat` periodically, or create a snapshot and delete it after use.
- The 1 GB monthly egress allowance is shared by the app, uploads, and downloads. Set a budget alert in **Billing → Budgets & alerts**.
- Keep only one Always Free `e2-micro` instance per billing account. Additional instances, larger machine types, or a non-free region are billed.

## Delete everything

```bash
gcloud compute instances delete skychat --zone us-central1-a --quiet
gcloud compute addresses delete skychat-ip --region us-central1 --quiet
gcloud compute firewall-rules delete skychat-http skychat-ssh --quiet
```

Deleting the instance also deletes its boot disk, including the database and uploads. Download the data first if you need it.
