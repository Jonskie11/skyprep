# SkyChat Live

SkyChat is now a static Supabase app. It uses Supabase Auth, Postgres with Row Level Security, Realtime, and Storage. There is no Node server, SQLite file, or Socket.IO process in this deployment.

## Build

```bash
cd deploy/skychat-live/web
npm install
npm run build
```

Set these before building:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-anon-or-publishable-key>
```

The built client is `web/dist/`. The root `npm run build:supabase` command builds SkyPrep and copies this client to `dist/skychat/` so both apps share one static origin.

## Database

Run `supabase/migrations/20261215000000_skychat_realtime.sql` once in the Supabase SQL Editor. See `../../../SUPABASE-SETUP.md` for Auth, redirect URLs, Realtime private access, and Storage checks.

## Legacy server

`server/` and `messenger/server/` are kept for reference only. Do not point the static client at them. The production path is Supabase.
