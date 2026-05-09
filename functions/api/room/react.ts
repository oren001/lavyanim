import {
  type Env,
  FRIEND_IDS,
  jsonResponse,
  loadMessages,
  readJson,
  saveMessages,
} from "../../_shared";

const ALLOWED = new Set(["👍", "❤️", "😂", "🔥", "😮"]);

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { msgId, userId, emoji } = await readJson<{ msgId?: string; userId?: string; emoji?: string }>(
    ctx.request,
  );
  if (!msgId || !emoji || !userId) {
    return jsonResponse({ ok: false, error: "missing fields" }, { status: 400 });
  }
  if (!(FRIEND_IDS as readonly string[]).includes(userId)) {
    return jsonResponse({ ok: false, error: "bad userId" }, { status: 400 });
  }
  if (!ALLOWED.has(emoji)) {
    return jsonResponse({ ok: false, error: "emoji not allowed" }, { status: 400 });
  }

  const kv = ctx.env.MASTULON_KV;
  const messages = await loadMessages(kv);
  const idx = messages.findIndex((m) => m.id === msgId);
  if (idx < 0) return jsonResponse({ ok: false, error: "not found" }, { status: 404 });

  const m = messages[idx];
  const reactions = { ...(m.reactions ?? {}) };
  const list = reactions[emoji] ?? [];
  if (list.includes(userId)) {
    const next = list.filter((u) => u !== userId);
    if (next.length) reactions[emoji] = next;
    else delete reactions[emoji];
  } else {
    reactions[emoji] = [...list, userId];
  }
  messages[idx] = { ...m, reactions };
  await saveMessages(kv, messages);
  return jsonResponse({ ok: true, messages });
};
