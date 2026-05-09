import { type Env, FRIEND_IDS, jsonResponse, longId } from "../../_shared";

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const fd = await ctx.request.formData();
  const file = fd.get("file");
  const userId = fd.get("userId")?.toString() ?? "";
  if (!(file instanceof Blob)) return jsonResponse({ ok: false, error: "no file" }, { status: 400 });
  if (!(FRIEND_IDS as readonly string[]).includes(userId)) {
    return jsonResponse({ ok: false, error: "bad userId" }, { status: 400 });
  }
  const photoId = longId();
  const buf = await file.arrayBuffer();
  await ctx.env.MASTULON_KV.put(`profile_photo:${photoId}`, buf, {
    metadata: { mime: file.type || "image/jpeg" },
  });
  await ctx.env.MASTULON_KV.put(
    `profile:${userId}`,
    JSON.stringify({ photoId, mime: file.type || "image/jpeg", ts: Date.now() }),
  );
  return jsonResponse({ ok: true, photoUrl: `/api/user/profile/${photoId}`, leonardoLinked: false });
};
