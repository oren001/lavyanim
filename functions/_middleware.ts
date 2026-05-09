import { corsPreflight, jsonResponse } from "./_shared";

export const onRequest: PagesFunction = async (ctx) => {
  if (ctx.request.method === "OPTIONS") return corsPreflight();
  try {
    const res = await ctx.next();
    const headers = new Headers(res.headers);
    if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
    headers.set("access-control-allow-origin", "*");
    return new Response(res.body, { status: res.status, headers });
  } catch (err) {
    return jsonResponse({ ok: false, error: String((err as Error)?.message ?? err) }, { status: 500 });
  }
};
