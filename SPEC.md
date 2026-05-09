# Mastulon Chat — Product & Technical Spec (v1, fresh build)

A self-contained spec to rebuild the project on a clean codebase. Designed for an agent or developer with **no prior context**.

---

## 1. Product summary

**What it is:** A private, password-less group chat for a fixed set of 7 Hebrew-speaking friends (the "satellites" / "הלווינים"). It's a single shared public room, in Hebrew, RTL, dark themed. Installable as a PWA.

**What makes it different:**
- AI image generation in-line (`🎨 prompt` produces a picture).
- Voice messages.
- A bot ("המסטולון") that reactively replies based on mood-matching of incoming messages.
- Profile photos that double as references for image generation ("draw me as X").
- Native @-mention autocomplete with web push notifications.
- Per-user theme picker (10 vibes).

**Non-goals:**
- Multi-room. There is exactly one room (`main`).
- Auth. Identity is "pick yourself from a 7-button screen and stay logged in via localStorage." Acceptable because the URL is shared privately.
- Multi-tenancy / multi-deployment. One CF Pages project, one KV namespace.
- Mobile app. PWA only.

---

## 2. The 7 users (hardcoded)

| id | display | color | defaultPhoto |
|---|---|---|---|
| `oren` | אורן | `#7dd3fc` | `/avatars/oren.svg` |
| `itai` | איתי | `#fbbf24` | `/avatars/itai.svg` |
| `michal` | מיכל | `#f9a8d4` | `/avatars/michal.svg` |
| `philip` | פיליפ | `#c4b5fd` | `/avatars/philip.svg` |
| `neta` | נטע | `#86efac` | `/avatars/neta.svg` |
| `eran` | ערן | `#fca5a5` | `/avatars/eran.svg` |
| `elad` | אלעד | `#fdba74` | `/avatars/elad.svg` |

The `defaultPhoto` SVG is a colored circle with the first Hebrew letter of the name, served from `public/avatars/`. The avatar fallback chain is: **KV-uploaded photo → `defaultPhoto` SVG → letter avatar component** (background = friend.color, text = first letter of display).

Bot ("המסטולון") shows a green cloud glyph (`☁︎`) in place of an avatar.

---

## 3. Features (user-visible)

### 3.1 Identity picker
- First load shows a 2-column grid of 7 buttons with name + letter avatar.
- Click → `localStorage.setItem("halviinim:userId", id)` and enter the room.
- Logout button in profile sheet clears the localStorage key and returns to the picker.

### 3.2 Chat room
- WhatsApp-style bubbles. RTL layout. Dark background driven by theme.
- Header: room name "הלווינים", message count, theme button (🎨 palette), profile button (avatar + name).
- Bubbles grouped by author when consecutive messages from same author within 60s.
- Day separators ("היום" / "אתמול" / locale-formatted date).
- "joined" / "is back" system messages emitted on activity (see §6.4).
- Bot replies appear in distinctive emerald bubbles.
- Per-bubble timestamp (HH:MM) shown faintly.
- Input row at bottom: ✨ toggle (prefix/strip 🎨), 🎤 voice record, text input with @-mention autocomplete, "שלח" (send) button.
- Sticky to dynamic viewport (`100dvh`) so the on-screen keyboard doesn't push the input off-screen.

### 3.3 Sending text
- POST `/api/room/send` with `{ text, authorId, authorName, replyTo? }`.
- Bot mood-replies are computed server-side based on text/author (see §6.3).

### 3.4 Image generation (`🎨` prefix)
- Typing `🎨 a cat in space` and pressing send goes through `/api/room/imagine`.
- Server creates a "user" message (with the 🎨 text) and a "bot" message in `pending` status with a `generationId`.
- Client polls `/api/imagine/{generationId}` every 2.5–3.5s for up to ~2.5 min.
- On COMPLETE, client posts to `/api/room/imagine/finalize` with the URL → bot bubble flips to `ready`.
- On FAILED or timeout → bot bubble flips to `error`.
- Daily quota per UTC day: 30 generations across all users (KV-tracked).
- Optional **"use my profile in pictures"** toggle in profile sheet: passes user's profile photo bytes as init image to Leonardo.
- Optional ad-hoc reference image via `POST /api/imagine/upload` (24h TTL ref blob).
- Models: `gemini-image-2` (Nano Banana Pro, premium) → falls back to Phoenix `de7d3faf-762f-48e0-b3b7-9d0ac3a3fcf3` on 4xx.

### 3.5 Voice messages
- 🎤 button starts MediaRecorder. A full-screen recording overlay shows duration + 16-bar live FFT level meter.
- Stop sends; cancel discards.
- Audio uploaded as multipart to `/api/room/voice`. Stored as binary in KV. Played back with a custom RTL-aware play/seek bar.

### 3.6 Reactions
- Hovering a bubble exposes a small emoji trigger; tapping opens a 5-emoji picker (`👍 ❤️ 😂 🔥 😮`).
- Optimistic local toggle, server reconcile via `/api/room/react`.
- Reaction chips below the bubble show emoji + count and highlight when the current user is in the list.

### 3.7 Mentions and push notifications
- Typing `@` opens an autocomplete popup. Walks back from cursor to the nearest `@` to compute the query. Up/Down/Enter/Tab/Esc work. Click also picks.
- The accepted text is `@<display> ` (Hebrew display name with trailing space).
- Server extracts mentions from incoming `send` payloads and fires web push to mentioned users via VAPID. Notification opens the app and deep-links to the message via `?m=<msgId>`.
- Notification permission is requested explicitly from the profile sheet (not on first load).

### 3.8 Profile photos
- Profile sheet has Camera (live capture, 1080×1080 square, mirrored on front cam) and Gallery upload.
- POST to `/api/user/profile` stores bytes at `profile_photo:{photoId}` and metadata at `profile:{userId}`.
- The new photo URL becomes `/api/user/profile/{photoId}` and is broadcast to all clients via `/api/user/profiles` polling (60s + on focus).
- The "🪄 סנכרן אווטרים מתמונות בצ'אט" admin button posts to `/api/admin/seed-avatars`. For each friend, picks the most recent ready locally-stored chat image and sets it as their profile photo. Idempotent.

### 3.9 Themes
10 hardcoded themes with `id`, `name`, `vibe`, `from`, `to`, `accent`. Persisted in `localStorage` under `halviinim:theme`. Applied as CSS custom properties on `<html>`:
- `--theme-from`, `--theme-to`, `--theme-accent`.

The 10 themes are: `smoke` (default), `sunset`, `neon`, `ocean`, `dreamy`, `tropical`, `crimson`, `lemon`, `desert`, `psychedelic`. Theme picker shows a 2-column gradient preview grid.

### 3.10 Deep links / share
- Each message bubble has a tiny ↗ share button.
- Builds `${origin}/?m=${msgId}` and uses `navigator.share` (with clipboard fallback).
- On load, if `?m=<id>` is present and that message exists, the page scrolls to it and highlights it for 4s, then strips the param via `history.replaceState`.
- Disables auto-scroll-to-bottom while highlighting.

### 3.11 PWA install
- `beforeinstallprompt` is captured and deferred. Profile sheet shows "📲 התקן את האפליקציה" when installable.
- Manifest declares `display: standalone`, RTL Hebrew, theme color `#0a1908`, icons via `/icon` and `/apple-icon` (Next dynamic icon route).

### 3.12 Update-available banner
- Build pipeline writes a static file `/build.json` containing `{"sha":"<git sha>"}`.
- Same SHA is inlined into the bundle as `BUILD_SHA = process.env.NEXT_PUBLIC_BUILD_SHA`.
- Client polls `/build.json` every 60s and on window focus. When the live SHA differs from the bundled SHA, a sticky amber banner pops at the top with a "רענן עכשיו" button that calls `location.reload()`.
- Diag bar at the bottom of the page shows `build <sha>`, SW state, polling stats, last error. Always visible.

---

## 4. Architecture

### 4.1 Stack
- **Framework:** Next.js (current major). Static export (`output: "export"`) — produces a fully static `out/` directory.
- **Styling:** Tailwind CSS v4 (no PostCSS config needed; uses `@tailwindcss/postcss`).
- **Server:** Cloudflare Pages Functions (the `functions/` directory). Each `.ts` file is a Worker that runs on the edge.
- **Storage:** A single Cloudflare KV namespace bound as `MASTULON_KV`.
- **External:** Leonardo.ai for image generation. Web Push (Mozilla / Chrome push services) for notifications.
- **PWA:** Hand-written `public/sw.js` (no Workbox). Notification + push handlers, no caching strategy.

### 4.2 Static export + Pages Functions split
- The Next app is a single client-rendered page (`app/page.tsx`). No SSR. Layout is in `app/layout.tsx`.
- Anything dynamic lives in `functions/api/**/*.ts`. CF Pages serves the static `out/` and routes `/api/*` to the Functions automatically.
- Therefore: **no `next.config.ts` rewrites for API**, **no Node-only Next.js features**.

### 4.3 The single message store
- All chat messages live in **one KV key**: `room:main:msgs`, JSON-encoded `Message[]`.
- Every write is read-modify-write (load array, mutate, put). This is fine at this scale (7 users, occasional bursts) but is the obvious bottleneck if usage grows.
- `/api/room` (GET) returns the last 500 messages plus daily quota and presence.
- **Important:** never use `KV.list` with a prefix to enumerate friends. The free-tier KV list quota is small. Always do 7 direct gets in parallel using the hardcoded user list. (This bit us in v0.)

---

## 5. Data model

### 5.1 KV key schema

| Key | Type | TTL | Notes |
|---|---|---|---|
| `room:main:msgs` | JSON `Message[]` | none | Single source of truth for chat. |
| `room:main:cap:{YYYY-MM-DD}` | JSON number | ~36h | Daily image-gen counter (UTC). Limit 30/day. |
| `first_seen:{userId}` | string (ts) | none | Set once on first heartbeat. |
| `last_return:{userId}` | string (ts) | 24h | Updated on every heartbeat. |
| `vapid:keys` | JSON `{ privatePkcs8, publicRaw }` | none | Generated once via admin. |
| `push:sub:{userId}` | JSON subscription | none | Deleted on 404/410 push response. |
| `profile:{userId}` | JSON `{ photoId, mime?, ts, leonardoId? }` | none | Avatar metadata. |
| `profile_photo:{photoId}` | binary (image/*) | none | Avatar bytes. Same prefix used for in-chat photo uploads. |
| `voice:{voiceId}` | binary (audio/webm) | none | Voice message bytes. |
| `imagine_ref:{imageId}` | binary (image/*) | 24h | Ad-hoc reference image for one-shot generation. |

`shortId()` produces 10-char base36 random IDs. `voiceId` and `imageId` are 12 chars (two `shortId`s).

### 5.2 Message type
```ts
interface Message {
  id: string;
  ts: number;                // Date.now()
  author?: { id: string; name: string };
  role: "user" | "bot" | "system";
  text?: string;
  image?: {
    prompt: string;
    refUsed: boolean;
    status: "pending" | "ready" | "error";
    url?: string;
    generationId?: string;
    error?: string;
  };
  voice?: { url: string; duration: number };
  replyTo?: { id: string; authorName: string; snippet: string };
  reactions?: Record<string, string[]>;   // emoji → userId[]
  deleted?: boolean;
  mood?: "chill" | "hungry" | "eran-disses";
}
```

---

## 6. API reference

All under `/api`. JSON in/out unless noted. CORS handled in middleware. All responses are `Cache-Control: no-store`.

### 6.1 Room

| Method/Path | Body / Query | Response | Notes |
|---|---|---|---|
| GET `/api/room` | — | `{ messages, daily, presence, truncated?, _errors? }` | Polled every 3s by clients. Capped at 500 messages. Tolerates partial failures. |
| POST `/api/room/send` | `{ text, authorId, authorName, replyTo? }` | `{ messages, autoImage:null }` | Appends user msg, may append bot msg (mood reply), fires push to mentions via `waitUntil`. |
| POST `/api/room/react` | `{ msgId, userId, emoji }` | `{ ok, messages }` | Toggle reaction. |
| POST `/api/room/edit` | `{ msgId, userId, text }` | `{ ok, messages }` | Author only; not on deleted msgs. |
| POST `/api/room/delete` | `{ msgId, userId }` | `{ ok, messages }` | Soft-delete; clears text/image/voice. |
| POST `/api/room/heartbeat` | `{ userId }` | `{ ok }` | Sets `first_seen` (once) + `last_return` (TTL 24h). |
| POST `/api/room/system` | `{ userId }` | `{ ok, messages, suppressed? }` | Emits "joined" / "is back" if appropriate. Suppressed if `last_return` < 90s. |

### 6.2 Image generation

| Method/Path | Body / Query | Response | Notes |
|---|---|---|---|
| POST `/api/room/imagine` | `{ prompt, authorId, authorName, refImageId?, useMyProfile?, modelId? }` | `{ ok, msgId, generationId }` | 429 if daily cap hit. Bumps cap only on Leonardo accept. |
| POST `/api/imagine/upload` | multipart `file` | `{ ok, imageId }` | 24h TTL ref image. |
| GET `/api/imagine/{generationId}` | — | `{ status, imageUrl?, reason? }` | Wraps Leonardo polling. 5xx → `PENDING` (transient). |
| POST `/api/room/imagine/finalize` | `{ msgId, imageUrl?, error? }` | `{ ok }` | Flips bot msg from pending → ready/error. |

### 6.3 Voice

| Method/Path | Body / Query | Response | Notes |
|---|---|---|---|
| POST `/api/room/voice` | multipart `file`, `authorId`, `authorName`, `replyTo?` | `{ ok, messages }` | Stores bytes in KV. URL is `/api/voice/{voiceId}`. |
| GET `/api/voice/{voiceId}` | — | binary | `Cache-Control: public, max-age=31536000, immutable`. |

### 6.4 Profile / photos

| Method/Path | Body / Query | Response | Notes |
|---|---|---|---|
| POST `/api/user/profile` | multipart `file`, `userId` | `{ ok, photoUrl, leonardoLinked }` | Sets avatar. |
| GET `/api/user/profile/{photoId}` | — | binary | Same cache header as voice. |
| GET `/api/user/profiles` | — | `{ profiles: { [uid]: { url, hasRef } } }` | 7 direct KV gets, never `KV.list`. |
| POST `/api/room/photo` | multipart `file`, `authorId`, `authorName`, `caption?`, `replyTo?` | `{ ok, messages }` | Photo sent into the chat (not avatar). Stored under same `profile_photo:` prefix. |

### 6.5 Push

| Method/Path | Body / Query | Response | Notes |
|---|---|---|---|
| GET `/api/push/vapid` | — | `{ publicKey }` | Reads from KV; falls back to bundled constant if unset. |
| POST `/api/push/subscribe` | `{ userId, subscription }` | `{ ok }` | Overwrites prior subscription. |

### 6.6 Diagnostic / admin

| Method/Path | Body / Query | Response | Notes |
|---|---|---|---|
| GET `/api/debug` | — | `{ ok, sha, buildTime, now, kvStatus, messageCount, kvElapsedMs, runtime }` | Smoke test. |
| GET `/api/debug/push-test?userId=` | — | `{ userId, result }` | Synchronously sends a test notification. |
| GET `/api/debug/leo-gen?id=` | — | raw Leonardo response | For triaging failed generations. |
| POST `/api/admin/seed-avatars` | — | `{ ok, result }` | Sets each friend's avatar to their newest in-chat photo. Idempotent. |

### 6.7 Bot mood logic (server-side)

In `/api/room/send`:
- If text matches `/(?:@?ערן|@eran\b)/` → mood `eran-disses`.
- Else if author is `eran` → mood `chill` (15% chance `hungry`).
- Else if text contains any `@` followed by Hebrew or word char → mood `chill`.
- Else → no bot reply.

The `REPLIES` arrays per mood are short, hand-written Hebrew lines selected at random. The bot message gets `role: "bot"`, `author: undefined`, and `mood: <picked>` (used only for italic mood label in the UI).

---

## 7. External integrations

### 7.1 Leonardo.ai
- Bearer token `LEONARDO_API_KEY`.
- v2 endpoint for Nano Banana Pro start (`/v2/generations`); v1 for Phoenix and polling (`/v1/generations/{id}`).
- 2-step presigned upload for init images.
- Style suffix randomly chosen from 5 templates appended to user prompt.
- Retry: 6× exp-backoff on 5xx for start; 5× for poll. 4xx → fall back to Phoenix once, then `LeoError`.

### 7.2 Web Push (RFC 8030 / 8188 / 8291 / 8292)
- VAPID JWT (ES256, P-256, 12h). Signs with the keypair from `vapid:keys`.
- AES-128-GCM payload, ephemeral ECDH, HKDF-SHA256, 16-byte salt, padding `0x02`.
- TTL header: 86400.
- 410/404 responses delete the subscription.

---

## 8. Infrastructure

### 8.1 Build & deploy

**Recommended path (avoiding the v0 traps):**
- Single CF Pages project. Disable git auto-deploy. **Deploy via wrangler from GitHub Actions.**
- Workflow triggers: `push` to `main`, plus `workflow_dispatch`.
- Build steps: `npm ci` → `tsc --noEmit` (fast type fail) → `next build` with `NEXT_PUBLIC_BUILD_SHA=${{ github.sha }}` → `echo {"sha":"<sha>"} > out/build.json` → `wrangler pages deploy out --project-name=mastulon-chat --branch=main --commit-hash=${{ github.sha }}`.
- **Smoke test as the last step** (this was missing in v0): `curl /build.json` from the live URL and fail the run if it doesn't yet match the github SHA after ~2 min of polling. A green check then literally means "users see this code".
- Optional: deploy non-`main` branches to their own preview URL.

### 8.2 Wrangler

`wrangler.toml`:
```toml
name = "mastulon-chat"
pages_build_output_dir = "./out"
compatibility_date = "2024-11-01"
compatibility_flags = ["nodejs_compat"]

[[kv_namespaces]]
binding = "MASTULON_KV"
id = "<your kv id>"
preview_id = "<same or separate>"
```

### 8.3 Secrets

Set in CF Pages dashboard (production environment):

| Name | Required | Purpose |
|---|---|---|
| `LEONARDO_API_KEY` | for image gen | Leonardo bearer token |
| `LEONARDO_MODEL` | optional | overrides default model id |

Set in GitHub Actions (repository secrets):

| Name | Required | Purpose |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | yes | Pages: Edit + Account Settings: Read scopes |
| `CLOUDFLARE_ACCOUNT_ID` | yes | 32-char hex |

VAPID keys are generated once and written into KV at `vapid:keys` via a one-off admin path or out-of-band script.

### 8.4 Dependencies

Production: `next`, `react`, `react-dom`.
Dev: `typescript`, `@types/{node,react,react-dom}`, `tailwindcss`, `@tailwindcss/postcss`.

That's intentionally the entire dependency footprint — no auth lib, no UI kit, no state manager, no toast lib, no SWR, no socket.io. Don't add things lightly.

### 8.5 next.config.ts
```ts
output: "export"
images: { unoptimized: true }
trailingSlash: false
```

### 8.6 Service worker (`public/sw.js`)
- Cache name `halviinim-v<n>`. **Bump on every release.** On `activate`, delete all old caches and `clients.claim()`.
- No `fetch` handler (avoid breaking `/api/*` and the update banner). The browser handles caching.
- `push` handler: `JSON.parse(event.data.text())` with text fallback → `showNotification(title, { body, icon, tag, data: { url } })`.
- `notificationclick`: focus existing client or `clients.openWindow(data.url || "/")`.

### 8.7 Layout (`app/layout.tsx`)
- `<html lang="he" dir="rtl">`.
- Google Fonts: Assistant (Hebrew) + Inter.
- Viewport: `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no`.
- Theme color `#0a1908`. Apple web app capable.
- Inline script to register `/sw.js` after `load`.

---

## 9. UI behaviors / details that matter

These were learned the hard way in v0; bake them in from day one.

1. **Polling is hardened, not retried.** `/api/room` polling uses a fresh `AbortController` per tick + a watchdog that resets `inFlight=false` after `timeout+1.5s`, so a stuck abort doesn't freeze the loop.
2. **Optimistic local toggles for reactions** with the next poll reconciling.
3. **Auto-scroll only when the user was already at the bottom** (within 80px). Otherwise leave their scroll position alone.
4. **Mention popup uses `onMouseDown` with `preventDefault`** so click-to-pick fires before the input's blur clears the state.
5. **Camera capture mirrors the front camera horizontally** when drawing to canvas, to match the on-screen preview.
6. **Voice player is RTL-aware** (progress fills right-to-left) and only constructs an `Audio` element on first play to avoid downloading every voice message in the room up front.
7. **Diag bar is permanent** and shows BUILD_SHA, SW state, last poll status/bytes/ms, message count, last error. Don't gate it behind a debug flag.
8. **Bubble border classes are two separate Tailwind classes** (`border` + `border-smoke-700/60`), not a single concatenated string. Test visually.

---

## 10. Lessons from v0 — explicit guardrails

1. **Cloudflare Pages git auto-deploy is unreliable.** Never depend on it. Always deploy via `wrangler pages deploy` from GitHub Actions, with a post-deploy smoke test (`/build.json` SHA check) gating the green check.
2. **Have a build identifier you can see at all times.** The `BUILD_SHA` in the diag bar saved hours of "is my fix live yet?" on v0. Keep it. Tie it to `${{ github.sha }}` in CI; never to a hardcoded string.
3. **Show users when a new build is up.** The `/build.json` poll + amber refresh banner is mandatory. Without it, a service-worker-cached client can run yesterday's bundle indefinitely.
4. **No `KV.list` against the room.** Free tier limits are tight; the bug looks like random `/api/room` 500s. Always do 7 parallel `KV.get`s by hardcoded user id.
5. **One branch: `main`.** No long-lived feature branches. `workflow_dispatch` for manual redeploys.
6. **Fail fast in CI.** `tsc --noEmit` step before `next build`. A typo shouldn't reach production.
7. **Read the Cloudflare Functions logs before patching.** Don't add defensive try/catch wrappers to silence errors you haven't read. (v0 has multiple commits like "Defensive top-level catches so /api/room can never 500" — that's a code smell, not a fix.)
8. **Local dev must run.** A working `npm install && npm run dev` (with `wrangler pages dev` for the Functions side) is non-negotiable. Without it, every change is gambling on a deploy.

---

## 11. Acceptance checklist for v1

- [ ] Identity picker shows 7 friends; selecting persists.
- [ ] Sending a text message appears in <1s for all clients; bot mood-reply works for the three trigger cases.
- [ ] `🎨 prompt` produces a generated image within ~30s (Nano Banana Pro path) or falls back to Phoenix without user-visible failure.
- [ ] Voice record/send/play roundtrip works on iOS Safari and desktop Chrome.
- [ ] @-mention autocomplete works; mentioning a user with notifications enabled triggers a push that opens the app on the message.
- [ ] Profile photo upload (camera + gallery) replaces avatar everywhere within ~60s.
- [ ] "🪄 סנכרן אווטרים" sets each friend's avatar to their newest in-chat photo.
- [ ] Theme picker persists across reloads; CSS vars actually change.
- [ ] PWA installs on mobile; standalone display mode works.
- [ ] Pushing a new commit to main flips the live `BUILD_SHA` and triggers the refresh banner on running clients within ~2 min.
- [ ] Post-deploy CI smoke test fails the run if the new SHA doesn't propagate.
- [ ] `/api/debug` returns `kvStatus: "ok"` and a real `messageCount`.
- [ ] No use of `KV.list` anywhere in the codebase.

---

That's the full surface area. With this spec you can rebuild on a fresh repo, fresh CF Pages project, fresh KV namespace and arrive at functional parity without re-discovering the deploy and KV quota traps that ate v0's 48 hours.
