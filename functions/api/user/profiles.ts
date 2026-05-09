import { type Env, FRIEND_IDS, jsonResponse } from "../../_shared";

interface ProfileMeta {
  photoId?: string;
  mime?: string;
  ts?: number;
  leonardoId?: string;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const reads = FRIEND_IDS.map(async (id) => {
    try {
      const raw = await ctx.env.MASTULON_KV.get(`profile:${id}`, "text");
      if (!raw) return [id, { url: undefined, hasRef: false }] as const;
      const meta = JSON.parse(raw) as ProfileMeta;
      return [
        id,
        {
          url: meta.photoId ? `/api/user/profile/${meta.photoId}` : undefined,
          hasRef: !!meta.leonardoId,
        },
      ] as const;
    } catch {
      return [id, { url: undefined, hasRef: false }] as const;
    }
  });
  const entries = await Promise.all(reads);
  const profiles = Object.fromEntries(entries);
  return jsonResponse({ profiles });
};
