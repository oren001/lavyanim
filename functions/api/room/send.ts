import {
  type Env,
  FRIEND_IDS,
  jsonResponse,
  loadMessages,
  readJson,
  saveMessages,
  shortId,
} from "../../_shared";
import type { Message, Mood, ReplyTo } from "../../../lib/types";

interface SendBody {
  text?: string;
  authorId?: string;
  authorName?: string;
  replyTo?: ReplyTo;
}

const ERAN_RE = /(?:@?ערן|@eran\b)/i;
const MENTION_RE = /@([֐-׿\w]{1,40})/g;

const REPLIES: Record<Mood, string[]> = {
  chill: [
    "טאקה טאקה.",
    "אחי איזה ווייב.",
    "🛸 קלטתי.",
    "מסטולון אומר: כן.",
    "זרום, זרום.",
  ],
  hungry: [
    "מי הזמין פיצה?",
    "אני רעב פתאום.",
    "שניים עם הכל בבקשה.",
    "🥙 חומוס עכשיו.",
  ],
  "eran-disses": [
    "ערן שוב מתחיל.",
    "ערן, אחי, די.",
    "אזהרת ערן הופעלה 🚨",
    "מישהו יכול להחזיק את ערן?",
  ],
};

function pickMood(text: string, authorId: string | undefined): Mood | null {
  if (ERAN_RE.test(text)) return "eran-disses";
  if (authorId === "eran") return Math.random() < 0.15 ? "hungry" : "chill";
  if (/@[֐-׿\w]/.test(text)) return "chill";
  return null;
}

function extractMentions(text: string): string[] {
  const FRIEND_DISPLAYS: Record<string, string> = {
    "אורן": "oren", "איתי": "itai", "מיכל": "michal", "פיליפ": "philip",
    "נטע": "neta", "ערן": "eran", "אלעד": "elad",
    oren: "oren", itai: "itai", michal: "michal", philip: "philip",
    neta: "neta", eran: "eran", elad: "elad",
  };
  const out = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = MENTION_RE.exec(text)) !== null) {
    const id = FRIEND_DISPLAYS[m[1]];
    if (id) out.add(id);
  }
  return Array.from(out);
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const body = await readJson<SendBody>(ctx.request);
  const text = (body.text ?? "").trim();
  const authorId = body.authorId;
  const authorName = body.authorName ?? authorId ?? "";

  if (!text) return jsonResponse({ ok: false, error: "empty text" }, { status: 400 });
  if (!authorId || !(FRIEND_IDS as readonly string[]).includes(authorId)) {
    return jsonResponse({ ok: false, error: "bad authorId" }, { status: 400 });
  }

  const kv = ctx.env.MASTULON_KV;
  const messages = await loadMessages(kv);
  const now = Date.now();

  const userMsg: Message = {
    id: shortId(),
    ts: now,
    role: "user",
    author: { id: authorId, name: authorName },
    text,
    ...(body.replyTo ? { replyTo: body.replyTo } : {}),
  };
  messages.push(userMsg);

  const mood = pickMood(text, authorId);
  let botMsg: Message | undefined;
  if (mood) {
    const lines = REPLIES[mood];
    const reply = lines[Math.floor(Math.random() * lines.length)] ?? "🛸";
    botMsg = {
      id: shortId(),
      ts: now + 1,
      role: "bot",
      text: reply,
      mood,
    };
    messages.push(botMsg);
  }

  await saveMessages(kv, messages);

  // Fire mention pushes off the request critical path.
  const mentions = extractMentions(text).filter((id) => id !== authorId);
  if (mentions.length) {
    ctx.waitUntil(notifyMentions(ctx.env, mentions, authorName, text, userMsg.id).catch(() => {}));
  }

  return jsonResponse({ messages, autoImage: null });
};

async function notifyMentions(
  env: Env,
  userIds: string[],
  fromName: string,
  text: string,
  msgId: string,
): Promise<void> {
  // Web push impl arrives in the push module; safe no-op when keys are absent.
  try {
    const mod = await import("../../_push");
    await mod.sendMentionPushes(env, { userIds, fromName, text, msgId });
  } catch {
    /* push module optional */
  }
}
