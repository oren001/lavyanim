import {
  type Env,
  jsonResponse,
  loadMessages,
  readJson,
  saveMessages,
} from "../../../_shared";

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { msgId, imageUrl, error } = await readJson<{ msgId?: string; imageUrl?: string; error?: string }>(
    ctx.request,
  );
  if (!msgId) return jsonResponse({ ok: false, error: "missing msgId" }, { status: 400 });
  const kv = ctx.env.MASTULON_KV;
  const messages = await loadMessages(kv);
  const idx = messages.findIndex((m) => m.id === msgId);
  if (idx < 0) return jsonResponse({ ok: false, error: "not found" }, { status: 404 });

  const m = messages[idx];
  if (!m.image) return jsonResponse({ ok: false, error: "no image" }, { status: 400 });
  if (m.image.status !== "pending") return jsonResponse({ ok: true, alreadyFinalized: true });

  if (imageUrl) {
    messages[idx] = { ...m, image: { ...m.image, status: "ready", url: imageUrl } };
  } else {
    messages[idx] = { ...m, image: { ...m.image, status: "error", error: error || "failed" } };
  }
  await saveMessages(kv, messages);
  return jsonResponse({ ok: true });
};
