# הלווינים — Mastulon Chat

Private Hebrew RTL group chat for the 7-friend "satellites" group. Static Next.js export served from Cloudflare Pages, with API behavior in Pages Functions and one KV namespace.

See `SPEC.md` for the full product + technical spec. This README covers operator setup.

## One-shot setup

After cloning, run:

```bash
npm install
gh auth login                              # one-time
export CLOUDFLARE_API_TOKEN=...            # Pages:Edit + Account Settings:Read
export LEONARDO_API_KEY=...                # optional: image generation
./scripts/bootstrap.sh
git commit -am "wrangler: set KV id" && git push
gh workflow run deploy.yml --ref main
```

The bootstrap script creates the Cloudflare Pages project, the KV namespace
(filling its id into `wrangler.toml`), sets the `LEONARDO_API_KEY` Pages
secret, and sets the `CLOUDFLARE_*` GitHub Actions secrets. It is idempotent.

After the first successful deploy, provision the VAPID keypair (one-time):

```bash
curl -X POST https://mastulon-chat.pages.dev/api/admin/init-vapid
```

## Local dev

```bash
npm install
npm run dev          # client only (Next.js dev server, no Functions)
npm run build        # static export to ./out + ./out/build.json
npm run pages:dev    # serve out/ + functions/ via wrangler (requires KV namespace)
```

For the Functions side to work locally you need wrangler logged in and the KV namespace
referenced in `wrangler.toml` to exist (or use `--kv MASTULON_KV` for a local-only namespace).

## Cloudflare setup (one-time)

1. Create a Cloudflare Pages project named `mastulon-chat` (or change `wrangler.toml` and the workflow).
2. Create a KV namespace `mastulon-chat-kv`. Put its id into `wrangler.toml` (`id` and `preview_id`).
3. Bind the KV namespace to the Pages project as `MASTULON_KV` (Pages dashboard → Settings → Functions → KV bindings).
4. Set Pages production environment variable `LEONARDO_API_KEY` (and optionally `LEONARDO_MODEL`).
5. Disable the Pages git auto-deploy. Deploy via GitHub Actions only.

## GitHub Actions secrets

- `CLOUDFLARE_API_TOKEN` — Pages: Edit + Account Settings: Read.
- `CLOUDFLARE_ACCOUNT_ID` — 32-char hex.

The workflow at `.github/workflows/deploy.yml` runs `tsc --noEmit`, builds, deploys, then polls
`/build.json` until it matches `${{ github.sha }}`. A green check means users see this code.

## Push notifications (one-time)

After the first deploy, provision the VAPID keypair:

```bash
curl -X POST https://mastulon-chat.pages.dev/api/admin/init-vapid
```

The keypair is stored in KV at `vapid:keys`. Subsequent calls are no-ops.

## Hard rules

- One branch ships: `main`.
- One KV namespace bound as `MASTULON_KV`.
- Never `KV.list` against the room — use the 7 hardcoded user ids.
- Bump `CACHE_NAME` in `public/sw.js` whenever the service worker logic changes.
- The diag bar at the bottom is permanent. The amber refresh banner is mandatory.
