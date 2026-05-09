import { type Env, FRIEND_IDS, jsonResponse, readJson } from "../../_shared";

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { userId } = await readJson<{ userId?: string }>(ctx.request);
  if (!userId || !(FRIEND_IDS as readonly string[]).includes(userId)) {
    return jsonResponse({ ok: false, error: "bad userId" }, { status: 400 });
  }
  const now = Date.now();
  const kv = ctx.env.MASTULON_KV;
  const first = await kv.get(`first_seen:${userId}`, "text");
  await Promise.all([
    first ? Promise.resolve() : kv.put(`first_seen:${userId}`, String(now)),
    kv.put(`last_return:${userId}`, String(now), { expirationTtl: 60 * 60 * 24 }),
  ]);
  return jsonResponse({ ok: true });
};
