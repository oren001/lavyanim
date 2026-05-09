import { type Env, jsonResponse } from "../../../_shared";

export const onRequestGet: PagesFunction<Env, "photoId"> = async (ctx) => {
  const id = ctx.params.photoId as string;
  if (!id || /[^a-z0-9]/i.test(id)) return jsonResponse({ ok: false }, { status: 400 });
  const result = await ctx.env.MASTULON_KV.getWithMetadata(`profile_photo:${id}`, "arrayBuffer");
  if (!result.value) return new Response("not found", { status: 404 });
  const meta = (result.metadata as { mime?: string } | null) ?? {};
  return new Response(result.value, {
    headers: {
      "content-type": meta.mime || "image/jpeg",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
};
