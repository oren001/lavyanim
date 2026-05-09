import {
  type Env,
  FRIEND_IDS,
  jsonResponse,
  loadMessages,
  readJson,
  saveMessages,
} from "../../_shared";

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { msgId, userId, text } = await readJson<{ msgId?: string; userId?: string; text?: string }>(ctx.request);
  if (!msgId || !userId || typeof text !== "string") {
    return jsonResponse({ ok: false, error: "missing fields" }, { status: 400 });
  }
  if (!(FRIEND_IDS as readonly string[]).includes(userId)) {
    return jsonResponse({ ok: false, error: "bad userId" }, { status: 400 });
  }

  const trimmed = text.trim();
  if (!trimmed) return jsonResponse({ ok: false, error: "empty" }, { status: 400 });

  const kv = ctx.env.MASTULON_KV;
  const messages = await loadMessages(kv);
  const idx = messages.findIndex((m) => m.id === msgId);
  if (idx < 0) return jsonResponse({ ok: false, error: "not found" }, { status: 404 });

  const m = messages[idx];
  if (m.deleted) return jsonResponse({ ok: false, error: "deleted" }, { status: 400 });
  if (m.author?.id !== userId) return jsonResponse({ ok: false, error: "forbidden" }, { status: 403 });

  messages[idx] = { ...m, text: trimmed };
  await saveMessages(kv, messages);
  return jsonResponse({ ok: true, messages });
};
