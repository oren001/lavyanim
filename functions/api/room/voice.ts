import {
  type Env,
  FRIEND_IDS,
  jsonResponse,
  loadMessages,
  longId,
  saveMessages,
  shortId,
} from "../../_shared";
import type { Message, ReplyTo } from "../../../lib/types";

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const fd = await ctx.request.formData();
  const file = fd.get("file");
  const authorId = fd.get("authorId")?.toString() ?? "";
  const authorName = fd.get("authorName")?.toString() ?? authorId;
  const durationRaw = fd.get("duration")?.toString() ?? "0";
  const replyToRaw = fd.get("replyTo")?.toString();

  if (!(file instanceof Blob)) return jsonResponse({ ok: false, error: "no file" }, { status: 400 });
  if (!(FRIEND_IDS as readonly string[]).includes(authorId)) {
    return jsonResponse({ ok: false, error: "bad authorId" }, { status: 400 });
  }
  const duration = Math.max(1, Math.min(600, Number(durationRaw) || 1));

  let replyTo: ReplyTo | undefined;
  if (replyToRaw) {
    try {
      replyTo = JSON.parse(replyToRaw) as ReplyTo;
    } catch { /* ignore */ }
  }

  const voiceId = longId();
  const buf = await file.arrayBuffer();
  await ctx.env.MASTULON_KV.put(`voice:${voiceId}`, buf, {
    metadata: { mime: file.type || "audio/webm" },
  });

  const messages = await loadMessages(ctx.env.MASTULON_KV);
  const msg: Message = {
    id: shortId(),
    ts: Date.now(),
    role: "user",
    author: { id: authorId, name: authorName },
    voice: { url: `/api/voice/${voiceId}`, duration },
    ...(replyTo ? { replyTo } : {}),
  };
  messages.push(msg);
  await saveMessages(ctx.env.MASTULON_KV, messages);
  return jsonResponse({ ok: true, messages });
};
