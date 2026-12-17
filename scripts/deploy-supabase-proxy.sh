#!/usr/bin/env bash
set -euo pipefail

: "${SUPABASE_ACCESS_TOKEN:?Set SUPABASE_ACCESS_TOKEN first}"
: "${GEMINI_API_KEY:?Set GEMINI_API_KEY first}"
PROJECT_REF="${SUPABASE_PROJECT_ID:-hgpvpplcwrpvejkvgbdb}"

npx --yes supabase secrets set "GEMINI_API_KEY=$GEMINI_API_KEY" --project-ref "$PROJECT_REF"
npx --yes supabase functions deploy gemini-proxy --project-ref "$PROJECT_REF"
