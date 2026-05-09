import { type Env, jsonResponse, longId } from "../../_shared";

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const fd = await ctx.request.formData();
  const file = fd.get("file");
  if (!(file instanceof Blob)) return jsonResponse({ ok: false, error: "no file" }, { status: 400 });
  const id = longId();
  const buf = await file.arrayBuffer();
  await ctx.env.MASTULON_KV.put(`imagine_ref:${id}`, buf, {
    metadata: { mime: file.type || "image/jpeg" },
    expirationTtl: 60 * 60 * 24,
  });
  return jsonResponse({ ok: true, imageId: id });
};
