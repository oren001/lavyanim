import {
  bumpDaily,
  DAILY_IMAGE_LIMIT,
  type Env,
  FRIEND_IDS,
  jsonResponse,
  loadMessages,
  readDaily,
  readJson,
  saveMessages,
  shortId,
} from "../../../_shared";
import { startGeneration } from "../../../_leonardo";
import type { Message, ReplyTo } from "../../../../lib/types";

interface Body {
  prompt?: string;
  authorId?: string;
  authorName?: string;
  refImageId?: string;
  useMyProfile?: boolean;
  modelId?: string;
  replyTo?: ReplyTo;
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const body = await readJson<Body>(ctx.request);
  const prompt = (body.prompt ?? "").trim();
  const authorId = body.authorId ?? "";
  const authorName = body.authorName ?? authorId;
  if (!prompt) return jsonResponse({ ok: false, error: "empty prompt" }, { status: 400 });
  if (!(FRIEND_IDS as readonly string[]).includes(authorId)) {
    return jsonResponse({ ok: false, error: "bad authorId" }, { status: 400 });
  }

  const used = await readDaily(ctx.env.MASTULON_KV);
  if (used >= DAILY_IMAGE_LIMIT) {
    return jsonResponse({ ok: false, error: "daily quota exceeded" }, { status: 429 });
  }

  let initBytes: ArrayBuffer | null = null;
  let initMime: string | undefined;
  let refUsed = false;

  if (body.refImageId) {
    const r = await ctx.env.MASTULON_KV.getWithMetadata(`imagine_ref:${body.refImageId}`, "arrayBuffer");
    if (r.value) {
      initBytes = r.value;
      initMime = (r.metadata as { mime?: string } | null)?.mime;
      refUsed = true;
    }
  } else if (body.useMyProfile) {
    const meta = await ctx.env.MASTULON_KV.get(`profile:${authorId}`, "json").catch(() => null) as { photoId?: string; mime?: string } | null;
    if (meta?.photoId) {
      const r = await ctx.env.MASTULON_KV.getWithMetadata(`profile_photo:${meta.photoId}`, "arrayBuffer");
      if (r.value) {
        initBytes = r.value;
        initMime = (r.metadata as { mime?: string } | null)?.mime ?? meta.mime;
        refUsed = true;
      }
    }
  }

  let generationId: string;
  try {
    const gen = await startGeneration(ctx.env, {
      prompt,
      initImageBytes: initBytes,
      initImageMime: initMime,
      modelId: body.modelId,
    });
    generationId = gen.generationId;
  } catch (err) {
    return jsonResponse({ ok: false, error: (err as Error).message }, { status: 502 });
  }

  await bumpDaily(ctx.env.MASTULON_KV).catch(() => {});

  const messages = await loadMessages(ctx.env.MASTULON_KV);
  const now = Date.now();
  const userMsg: Message = {
    id: shortId(),
    ts: now,
    role: "user",
    author: { id: authorId, name: authorName },
    text: `🎨 ${prompt}`,
    ...(body.replyTo ? { replyTo: body.replyTo } : {}),
  };
  const botMsg: Message = {
    id: shortId(),
    ts: now + 1,
    role: "bot",
    image: { prompt, refUsed, status: "pending", generationId },
  };
  messages.push(userMsg, botMsg);
  await saveMessages(ctx.env.MASTULON_KV, messages);

  return jsonResponse({ ok: true, msgId: botMsg.id, generationId });
};
