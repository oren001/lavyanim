#!/usr/bin/env bash
# Bootstraps the Cloudflare side of the project, then sets the GitHub Actions
# secrets needed by .github/workflows/deploy.yml.
#
# Prereqs (you only need these once):
#   - npm install (already done if you've worked locally)
#   - gh CLI installed and logged in: `gh auth login`
#   - Either run `npx wrangler login` interactively first, or export
#     CLOUDFLARE_API_TOKEN with Pages:Edit + Account Settings:Read scopes
#   - Export LEONARDO_API_KEY for image generation (optional but recommended)
#
# Usage:
#   export CLOUDFLARE_API_TOKEN=...         # optional if you ran `wrangler login`
#   export LEONARDO_API_KEY=...             # optional
#   ./scripts/bootstrap.sh

set -euo pipefail

PROJECT="mastulon-chat"
KV_NAME="${PROJECT}-kv"
REPO="oren001/lavyanim"

bold() { printf "\033[1m%s\033[0m\n" "$*"; }
info() { printf "→ %s\n" "$*"; }
err()  { printf "\033[31m✗ %s\033[0m\n" "$*" >&2; }

require() {
  command -v "$1" >/dev/null 2>&1 || { err "missing command: $1"; exit 1; }
}

require npx
require gh
require node

ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-}"
if [ -z "$ACCOUNT_ID" ]; then
  info "discovering Cloudflare account id..."
  ACCOUNT_ID=$(npx wrangler whoami 2>&1 | grep -oE '[a-f0-9]{32}' | head -1 || true)
fi
if [ -z "$ACCOUNT_ID" ]; then
  err "could not determine CLOUDFLARE_ACCOUNT_ID. Run \`npx wrangler login\` or export CLOUDFLARE_ACCOUNT_ID."
  exit 1
fi
export CLOUDFLARE_ACCOUNT_ID="$ACCOUNT_ID"
info "using Cloudflare account: $CLOUDFLARE_ACCOUNT_ID"

bold "1/5  Create or reuse KV namespace ($KV_NAME)"
KV_LIST=$(npx wrangler kv:namespace list 2>/dev/null || true)
KV_ID=$(echo "$KV_LIST" | node -e "
let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{
  try {
    const arr = JSON.parse(s);
    const m = arr.find(n => n.title === 'mastulon-chat-MASTULON_KV' || n.title === '${KV_NAME}');
    if (m) process.stdout.write(m.id);
  } catch {}
});" || true)

if [ -z "$KV_ID" ]; then
  info "creating new KV namespace..."
  CREATE_OUT=$(npx wrangler kv:namespace create "MASTULON_KV" 2>&1)
  echo "$CREATE_OUT"
  KV_ID=$(echo "$CREATE_OUT" | grep -oE 'id = "[a-f0-9]+"' | head -1 | grep -oE '[a-f0-9]{32}')
fi
[ -n "$KV_ID" ] || { err "could not derive KV id"; exit 1; }
info "KV id: $KV_ID"

bold "2/5  Patch wrangler.toml with KV id"
sed -i.bak -E "s/REPLACE_WITH_KV_NAMESPACE_ID/$KV_ID/g" wrangler.toml
rm -f wrangler.toml.bak
info "wrangler.toml updated"

bold "3/5  Create Pages project (idempotent)"
if npx wrangler pages project list 2>/dev/null | grep -q "$PROJECT"; then
  info "project '$PROJECT' already exists"
else
  npx wrangler pages project create "$PROJECT" --production-branch main
fi

bold "4/5  Set Cloudflare Pages secrets"
if [ -n "${LEONARDO_API_KEY:-}" ]; then
  echo "$LEONARDO_API_KEY" | npx wrangler pages secret put LEONARDO_API_KEY --project-name "$PROJECT" || true
  info "LEONARDO_API_KEY set on Pages"
else
  info "LEONARDO_API_KEY not exported — skipping (image generation will be disabled until set)"
fi

bold "5/5  Set GitHub Actions secrets"
if [ -n "${CLOUDFLARE_API_TOKEN:-}" ]; then
  printf "%s" "$CLOUDFLARE_API_TOKEN" | gh secret set CLOUDFLARE_API_TOKEN --repo "$REPO"
  info "CLOUDFLARE_API_TOKEN set"
else
  info "CLOUDFLARE_API_TOKEN not exported — set it manually with: gh secret set CLOUDFLARE_API_TOKEN --repo $REPO"
fi
printf "%s" "$CLOUDFLARE_ACCOUNT_ID" | gh secret set CLOUDFLARE_ACCOUNT_ID --repo "$REPO"
info "CLOUDFLARE_ACCOUNT_ID set"

bold "Done."
echo
echo "Next:"
echo "  - Commit the wrangler.toml change with the new KV id."
echo "  - Trigger a deploy:  gh workflow run deploy.yml --repo $REPO --ref main"
echo "  - After first deploy, provision push keys:"
echo "      curl -X POST https://${PROJECT}.pages.dev/api/admin/init-vapid"
