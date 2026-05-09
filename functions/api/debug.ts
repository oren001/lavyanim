import { type Env, jsonResponse, loadMessages } from "../_shared";

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const t0 = Date.now();
  let kvStatus: "ok" | "error" = "ok";
  let messageCount = 0;
  let kvError: string | undefined;
  try {
    const msgs = await loadMessages(ctx.env.MASTULON_KV);
    messageCount = msgs.length;
  } catch (e) {
    kvStatus = "error";
    kvError = (e as Error).message;
  }
  return jsonResponse({
    ok: true,
    sha: globalThis.process?.env?.NEXT_PUBLIC_BUILD_SHA ?? null,
    now: new Date().toISOString(),
    kvStatus,
    kvError,
    messageCount,
    kvElapsedMs: Date.now() - t0,
    runtime: "cloudflare-pages-functions",
  });
};
