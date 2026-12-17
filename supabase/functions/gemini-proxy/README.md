# SkyPrep Gemini proxy

This Edge Function keeps the Gemini API key on the server. The browser signs in with Supabase, sends its user JWT, and the function forwards the request to Gemini.

## Deploy

1. Create a Supabase personal access token: <https://supabase.com/dashboard/account/tokens>.
2. Add it to GitHub as the repository secret `SUPABASE_ACCESS_TOKEN`.
3. Add the Gemini key as the repository secret `GEMINI_API_KEY`.
4. Run the **Deploy SkyPrep AI proxy** GitHub Actions workflow.

Or deploy from a machine with the Supabase CLI:

```bash
supabase login
supabase link --project-ref hgpvpplcwrpvejkvgbdb
supabase secrets set GEMINI_API_KEY=your-gemini-key --project-ref hgpvpplcwrpvejkvgbdb
supabase functions deploy gemini-proxy --project-ref hgpvpplcwrpvejkvgbdb
```

The function is JWT-protected. Anonymous callers cannot use it.
