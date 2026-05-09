import {
  type Env,
  FRIEND_IDS,
  jsonResponse,
  readJson,
} from "../../_shared";

interface Body {
  userId?: string;
  subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { userId, subscription } = await readJson<Body>(ctx.request);
  if (!userId || !(FRIEND_IDS as readonly string[]).includes(userId)) {
    return jsonResponse({ ok: false, error: "bad userId" }, { status: 400 });
  }
  if (!subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys.auth) {
    return jsonResponse({ ok: false, error: "bad subscription" }, { status: 400 });
  }
  await ctx.env.MASTULON_KV.put(`push:sub:${userId}`, JSON.stringify(subscription));
  return jsonResponse({ ok: true });
};
