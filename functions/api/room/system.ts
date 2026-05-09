import {
  type Env,
  FRIEND_IDS,
  jsonResponse,
  loadMessages,
  readJson,
  saveMessages,
  shortId,
} from "../../_shared";
import type { Message } from "../../../lib/types";

const FRIEND_DISPLAYS: Record<string, string> = {
  oren: "אורן", itai: "איתי", michal: "מיכל", philip: "פיליפ", neta: "נטע", eran: "ערן", elad: "אלעד",
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { userId } = await readJson<{ userId?: string }>(ctx.request);
  if (!userId || !(FRIEND_IDS as readonly string[]).includes(userId)) {
    return jsonResponse({ ok: false, error: "bad userId" }, { status: 400 });
  }
  const kv = ctx.env.MASTULON_KV;
  const now = Date.now();

  const lastReturnRaw = await kv.get(`last_return:${userId}`, "text");
  const lastReturn = lastReturnRaw ? Number(lastReturnRaw) : 0;
  if (lastReturn && now - lastReturn < 90_000) {
    const messages = await loadMessages(kv);
    return jsonResponse({ ok: true, suppressed: true, messages });
  }

  const firstSeenRaw = await kv.get(`first_seen:${userId}`, "text");
  const firstSeen = firstSeenRaw ? Number(firstSeenRaw) : 0;
  const display = FRIEND_DISPLAYS[userId] ?? userId;
  const text = firstSeen ? `${display} חזר/ה` : `${display} הצטרף/ה`;

  const messages = await loadMessages(kv);
  const sysMsg: Message = {
    id: shortId(),
    ts: now,
    role: "system",
    text,
  };
  messages.push(sysMsg);
  await Promise.all([
    saveMessages(kv, messages),
    kv.put(`last_return:${userId}`, String(now), { expirationTtl: 60 * 60 * 24 }),
    firstSeen ? Promise.resolve() : kv.put(`first_seen:${userId}`, String(now)),
  ]);
  return jsonResponse({ ok: true, messages });
};
