# SkyChat without a card: home PC + Tailscale Funnel

This keeps SkyChat on a computer you own and exposes it over HTTPS with a free Tailscale account. No cloud VM, no credit card, and no monthly bill.

Trade-off: the computer must stay on and online while SkyChat is being used.

## What you need

- A Windows, macOS, or Linux computer that can stay awake.
- Node.js 24 or newer.
- A free Tailscale account: https://tailscale.com/download
- The SkyChat files from this repository, or `release/SkyChat-GCE-Deploy.zip`.

## 1. Build the SkyChat web client

From the repository root:

```bash
cd deploy/skychat-live/web
npm ci
npm run build
```

## 2. Configure and start the server

```bash
cd ../server
npm ci --omit=dev
cp .env.example .env
```

Edit `.env` and set at least:

```dotenv
PORT=12001
SKYCHAT_DATA=C:\SkyChat\data
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
SKYPREP_URL=https://your-skyprep-site
```

On macOS/Linux, use a path such as `/home/you/SkyChat/data`. On Windows, keep the path absolute.

Start it:

```bash
node src/server.js
```

Test locally:

```text
http://localhost:12001/api/health
```

You should see `{"ok":true,...}`.

## 3. Install Tailscale and create the public HTTPS URL

Install Tailscale on the same computer and sign in. The free plan does not require a card.

Then, in an **Administrator PowerShell** window on Windows, or a terminal with `sudo` on macOS/Linux:

```bash
tailscale up
tailscale funnel 12001
```

The first Funnel command opens a browser page asking you to approve Funnel. Approve it. Tailscale prints a URL like:

```text
https://your-computer.your-tailnet.ts.net
```

To keep it running in the background:

```bash
tailscale funnel --bg 12001
tailscale funnel status
```

Test the public URL:

```text
https://your-computer.your-tailnet.ts.net/api/health
```

## 4. Point SkyPrep at the new URL

In the SkyPrep `.env`:

```dotenv
VITE_SKYCHAT_URL=https://your-computer.your-tailnet.ts.net
```

Then rebuild SkyPrep:

```bash
npm run build
```

Also add the Tailscale URL to **Supabase → Authentication → URL Configuration → Redirect URLs**.

If you use the APK or desktop app, rebuild it after changing `VITE_SKYCHAT_URL`.

## 5. Host SkyPrep itself

SkyChat only serves the chat app. SkyPrep is the study app. For no-card hosting:

- **GitHub Pages** — free, no card.
- **Netlify Drop** — free, no card; drag the `dist` folder.
- Or keep using the local preview while developing.

Set `SKYPREP_URL` in SkyChat’s `.env` to the public SkyPrep address and restart the server.

## Keep it running

- Disable sleep: Windows Settings → System → Power → Screen and sleep → Never.
- Keep the computer plugged in and online.
- Start the server automatically at login with a Startup shortcut or Task Scheduler.
- Start Funnel with `tailscale funnel --bg 12001`; it normally resumes after reboot, but check `tailscale funnel status`.
- Back up `SKYCHAT_DATA` regularly. It contains `skychat.db`, uploads, and the server secret.

## Security notes

- Funnel makes SkyChat reachable from the public internet. Keep registration and passwords enabled; do not share the URL publicly.
- If you want it private instead, use `tailscale serve 12001` instead of Funnel. Both of you then need Tailscale installed and signed in to the same tailnet.
- Do not expose port 12001 directly on your router. Funnel is the only public entry point.

## No-account fallback

If you do not want a Tailscale account, Cloudflare Quick Tunnel also works without a card:

```bash
cloudflared tunnel --url http://localhost:12001
```

It prints a random `https://....trycloudflare.com` URL. The URL changes every time it restarts, so Tailscale Funnel is better for regular use.
