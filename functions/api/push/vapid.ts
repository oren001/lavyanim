import { type Env, jsonResponse } from "../../_shared";

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  try {
    const raw = await ctx.env.MASTULON_KV.get("vapid:keys", "text");
    if (!raw) return jsonResponse({ publicKey: "" });
    const parsed = JSON.parse(raw) as { publicRaw?: string };
    return jsonResponse({ publicKey: parsed.publicRaw ?? "" });
  } catch {
    return jsonResponse({ publicKey: "" });
  }
};
