# SkyPrep + SkyChat on Supabase

This build removes the Node/SQLite/Socket.IO server from the critical path. SkyPrep and SkyChat are static apps. Supabase provides Auth, Postgres, Row Level Security, Realtime, and Storage.

## 1. Create the database

1. Open your Supabase project.
2. Open **SQL Editor**.
3. Paste the whole of `supabase/migrations/20261215000000_skychat_realtime.sql`.
4. Run it once.

The migration creates:

- `profiles`, `conversations`, `conversation_members`, `messages`, `message_reactions`, `files`, `stories`
- `study_subjects`, `study_questions`, `study_attempts`, `study_materials`, `study_ai_conversations`, `study_deletions`
- RLS policies, the `handle_new_user` trigger, the private-conversation RPCs, Realtime publication, and the `chat-files`, `story-media`, and `study-materials` buckets.

## 2. Configure Auth

In **Authentication → Providers**:

- Keep **Email** enabled.
- For Google, enable **Google** and paste your Google OAuth client ID and secret.

In **Authentication → URL Configuration**:

- **Site URL**: your SkyPrep URL, for example `https://your-site.example/`.
- **Redirect URLs**:
  - `https://your-site.example/`
  - `https://your-site.example/skychat/`
  - `http://localhost:12000/`
  - `http://localhost:12002/`

In Google Cloud Console, add this authorized redirect URI:

```
https://<project-ref>.supabase.co/auth/v1/callback
```

Add your SkyPrep and SkyChat origins as authorized JavaScript origins.

## 3. Configure Realtime

The migration adds the chat tables to `supabase_realtime` and creates policies for private broadcast topics.

In **Database → Replication**, confirm `messages`, `message_reactions`, `conversations`, `conversation_members`, and `stories` are enabled for Realtime.

In **Realtime → Settings**, turn off **Allow public access**. The app uses private `skychat:<conversation-id>` topics for typing and call signaling, and those topics are authorized by RLS.

## 4. Configure the static build

Create `.env` in the project root:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-anon-or-publishable-key>
VITE_SKYCHAT_URL=./skychat
```

`VITE_SKYCHAT_URL=./skychat` keeps SkyChat on the same origin, so the deployed site works on any hostname. Packaged desktop and Android builds must also set `VITE_SKYCHAT_AUTH_URL` to the absolute hosted SkyChat URL (for example `https://work-1-uzwhdndjlcgylrkl.prod-runtime.all-hands.dev/skychat`). SkyPrep derives the direct Google launcher from that value (`https://work-1-.../?auth=google`); the system browser cannot use `file://` or `https://localhost` for OAuth. Add the site root and `/skychat/` to Supabase Redirect URLs. For local development you can either build the combined site (`npm run build:supabase`, then `npm run preview`) or run the two Vite dev servers and point `VITE_SKYCHAT_URL` at the SkyChat dev port:

```bash
# terminal 1
npm run dev

# terminal 2
cd deploy/skychat-live/web
npm run dev
```

Then use `VITE_SKYCHAT_URL=http://localhost:12002` for the SkyPrep dev server.

Build both apps into one deployable folder:

```bash
npm install
cd deploy/skychat-live/web && npm install && cd ../../..
npm run build:supabase
```

The result is `dist/` with SkyPrep at the root and SkyChat at `dist/skychat/`. Upload the whole `dist` folder to GitHub Pages, Cloudflare Pages, or Netlify. No server or credit card is required.

## 5. What each app does

- SkyPrep keeps study data in IndexedDB and syncs it directly to Supabase.
- SkyChat signs in with Supabase Auth and reads/writes Postgres through RLS.
- Realtime Postgres Changes deliver new messages, edits, reactions, stories, and conversation changes.
- Private Realtime Broadcast channels carry typing indicators and WebRTC call signaling.
- Files upload to Supabase Storage. Downloads use short-lived signed URLs.

## 6. Google Drive backup

Drive backup is intentionally disabled in this static build. It needs an Edge Function or another server to hold the OAuth client secret and refresh tokens. The Library still works with Supabase Storage; the Drive button shows a clear message instead of failing silently.

## 7. Verification

After the SQL runs, sign in with email. You should see a `profiles` row, a `SKY...` buddy code, and a working chat.

If chat loads but messages do not arrive live:

1. Check **Database → Replication**.
2. Check that Realtime private access is configured.
3. Check the browser console for `CHANNEL_ERROR` or RLS errors.

If sign-in works but SkyChat says the profile is missing, the `handle_new_user` trigger did not run. Re-run the trigger section of the migration and sign out/in.


## 8. SkyPrep AI proxy (no key in the browser)

The app can use Gemini without asking her to paste an API key. The key lives only in a Supabase Edge Function.

1. Create a Supabase personal access token at <https://supabase.com/dashboard/account/tokens>.
2. Add these GitHub repository secrets:
   - `SUPABASE_ACCESS_TOKEN` — the personal access token
   - `GEMINI_API_KEY` — the Gemini key
   - `SUPABASE_PROJECT_ID` — optional; defaults to `hgpvpplcwrpvejkvgbdb`
3. Open **Actions → Deploy SkyPrep AI proxy → Run workflow**.
4. In SkyPrep, open **Settings → AI connection**, choose **SkyPrep AI (no key)**, and tap **Test connection**.

The function is at `supabase/functions/gemini-proxy/`. It verifies the signed-in Supabase user before calling Gemini, so anonymous visitors cannot use the key. It also falls back across Gemini models when one is retired or busy.

For a terminal deployment:

```bash
SUPABASE_ACCESS_TOKEN=... GEMINI_API_KEY=... ./scripts/deploy-supabase-proxy.sh
```
