import {
  DAILY_IMAGE_LIMIT,
  type Env,
  jsonResponse,
  loadMessages,
  loadPresence,
  readDaily,
} from "../../_shared";

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const errors: string[] = [];

  const [messages, used, presence] = await Promise.all([
    loadMessages(ctx.env.MASTULON_KV).catch((e) => {
      errors.push(`messages:${(e as Error).message}`);
      return [];
    }),
    readDaily(ctx.env.MASTULON_KV).catch((e) => {
      errors.push(`daily:${(e as Error).message}`);
      return 0;
    }),
    loadPresence(ctx.env.MASTULON_KV).catch((e) => {
      errors.push(`presence:${(e as Error).message}`);
      return {} as Record<string, never>;
    }),
  ]);

  return jsonResponse({
    messages,
    daily: { used, limit: DAILY_IMAGE_LIMIT, remaining: Math.max(0, DAILY_IMAGE_LIMIT - used) },
    presence,
    truncated: messages.length >= 500,
    ...(errors.length ? { _errors: errors } : {}),
  });
};
