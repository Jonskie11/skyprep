#!/usr/bin/env bash
set -euo pipefail

: "${SUPABASE_ACCESS_TOKEN:?Set SUPABASE_ACCESS_TOKEN first}"
: "${GEMINI_API_KEY:?Set GEMINI_API_KEY first}"
PROJECT_REF="${SUPABASE_PROJECT_ID:-hgpvpplcwrpvejkvgbdb}"

npx --yes supabase@3.6.0 secrets set "GEMINI_API_KEY=$GEMINI_API_KEY" --remote="$PROJECT_REF" --yes
npx --yes supabase@3.6.0 functions deploy gemini-proxy --remote="$PROJECT_REF" --use-api --yes
