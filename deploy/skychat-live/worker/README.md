# SkyPrep Cloudflare Worker

This Worker provides:

- `GET /turn-credentials` — short-lived Cloudflare TURN credentials for SkyChat calls.
- `POST /storage/upload` — authenticated upload to the `skyprep-files` R2 bucket.
- `POST /storage/sign` — authorized one-hour signed media URL.
- `GET /storage/file` — HMAC-protected R2 object download with Range support.
- `POST /storage/delete` — authenticated R2 object delete.
- `GET /health` — health check.

## One-time setup

1. In the Cloudflare dashboard, open **Storage & databases → R2** and complete the R2 checkout (the free tier is enough).
2. Create a bucket named `skyprep-files`.
3. Deploy:

   ```bash
   cd deploy/skychat-live/worker
   npx wrangler deploy
   ```

4. Set the URL-signing secret if it is not already set:

   ```bash
   openssl rand -hex 32 | npx wrangler secret put URL_SIGNING_SECRET --name skyprep-turn
   ```

The existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`, and `ALLOWED_ORIGINS` secrets must stay in place.

The R2 binding is declared in `wrangler.toml`. Do not rename the Worker: SkyChat derives the R2 URL from the same origin as `VITE_TURN_API`.
