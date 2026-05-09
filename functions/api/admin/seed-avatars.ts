import {
  type Env,
  FRIEND_IDS,
  jsonResponse,
  loadMessages,
} from "../../_shared";

// For each friend, find the most recent ready message authored by them with an in-chat photo
// (image with a /api/user/profile/<photoId> URL) and set it as their avatar. Idempotent.
export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const messages = await loadMessages(ctx.env.MASTULON_KV);
  const result: Record<string, string | null> = {};

  for (const id of FRIEND_IDS) {
    let pickedPhotoId: string | null = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.author?.id !== id) continue;
      // Photo posted into chat — see /api/room/photo (when present) — or any image.url that points
      // to /api/user/profile/<photoId>
      const url = m.image?.url;
      if (!url) continue;
      const match = url.match(/\/api\/user\/profile\/([a-z0-9]+)/i);
      if (match) {
        pickedPhotoId = match[1];
        break;
      }
    }
    if (pickedPhotoId) {
      const existing = await ctx.env.MASTULON_KV.get(`profile:${id}`, "json").catch(() => null) as { photoId?: string } | null;
      if (existing?.photoId === pickedPhotoId) {
        result[id] = pickedPhotoId;
        continue;
      }
      await ctx.env.MASTULON_KV.put(
        `profile:${id}`,
        JSON.stringify({ photoId: pickedPhotoId, ts: Date.now() }),
      );
      result[id] = pickedPhotoId;
    } else {
      result[id] = null;
    }
  }

  return jsonResponse({ ok: true, result });
};
