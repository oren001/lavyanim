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
  const caption = fd.get("caption")?.toString() ?? "";
  const replyToRaw = fd.get("replyTo")?.toString();

  if (!(file instanceof Blob)) return jsonResponse({ ok: false, error: "no file" }, { status: 400 });
  if (!(FRIEND_IDS as readonly string[]).includes(authorId)) {
    return jsonResponse({ ok: false, error: "bad authorId" }, { status: 400 });
  }

  let replyTo: ReplyTo | undefined;
  if (replyToRaw) {
    try { replyTo = JSON.parse(replyToRaw) as ReplyTo; } catch { /* ignore */ }
  }

  const photoId = longId();
  await ctx.env.MASTULON_KV.put(`profile_photo:${photoId}`, await file.arrayBuffer(), {
    metadata: { mime: file.type || "image/jpeg" },
  });

  const messages = await loadMessages(ctx.env.MASTULON_KV);
  const msg: Message = {
    id: shortId(),
    ts: Date.now(),
    role: "user",
    author: { id: authorId, name: authorName },
    text: caption || undefined,
    image: {
      prompt: caption || "תמונה",
      refUsed: false,
      status: "ready",
      url: `/api/user/profile/${photoId}`,
    },
    ...(replyTo ? { replyTo } : {}),
  };
  messages.push(msg);
  await saveMessages(ctx.env.MASTULON_KV, messages);
  return jsonResponse({ ok: true, messages });
};
