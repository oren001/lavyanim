import type { Message } from "../lib/types";

export interface Env {
  MASTULON_KV: KVNamespace;
  LEONARDO_API_KEY?: string;
  LEONARDO_MODEL?: string;
}

export const FRIEND_IDS = ["oren", "itai", "michal", "philip", "neta", "eran", "elad"] as const;
export type FriendId = (typeof FRIEND_IDS)[number];

export const ROOM_KEY = "room:main:msgs";
export const MAX_MESSAGES = 500;
export const DAILY_IMAGE_LIMIT = 30;

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      ...((init.headers as Record<string, string> | undefined) ?? {}),
    },
  });
}

export async function loadMessages(kv: KVNamespace): Promise<Message[]> {
  const raw = await kv.get(ROOM_KEY, "text");
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Message[]) : [];
  } catch {
    return [];
  }
}

export async function saveMessages(kv: KVNamespace, msgs: Message[]): Promise<void> {
  const trimmed = msgs.length > MAX_MESSAGES ? msgs.slice(-MAX_MESSAGES) : msgs;
  await kv.put(ROOM_KEY, JSON.stringify(trimmed));
}

export function utcDayKey(d = new Date()): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function readDaily(kv: KVNamespace): Promise<number> {
  const raw = await kv.get(`room:main:cap:${utcDayKey()}`, "text");
  const n = raw ? Number(raw) : 0;
  return Number.isFinite(n) ? n : 0;
}

export async function bumpDaily(kv: KVNamespace, by = 1): Promise<number> {
  const key = `room:main:cap:${utcDayKey()}`;
  const cur = await readDaily(kv);
  const next = cur + by;
  await kv.put(key, String(next), { expirationTtl: 60 * 60 * 36 });
  return next;
}

export async function loadPresence(kv: KVNamespace): Promise<Record<string, { firstSeen?: number; lastReturn?: number }>> {
  const reads = FRIEND_IDS.flatMap((id) => [
    kv.get(`first_seen:${id}`, "text").then((v) => ({ id, kind: "first" as const, v })),
    kv.get(`last_return:${id}`, "text").then((v) => ({ id, kind: "last" as const, v })),
  ]);
  const out: Record<string, { firstSeen?: number; lastReturn?: number }> = {};
  const results = await Promise.all(reads);
  for (const r of results) {
    out[r.id] = out[r.id] ?? {};
    if (!r.v) continue;
    const n = Number(r.v);
    if (!Number.isFinite(n)) continue;
    if (r.kind === "first") out[r.id].firstSeen = n;
    else out[r.id].lastReturn = n;
  }
  return out;
}

export function shortId(): string {
  const a = Math.random().toString(36).slice(2, 7);
  const b = Math.random().toString(36).slice(2, 7);
  return (a + b).slice(0, 10);
}

export function longId(): string {
  return shortId() + shortId().slice(0, 2);
}

export function readJson<T = unknown>(req: Request): Promise<T> {
  return req.json() as Promise<T>;
}

export function corsPreflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type",
      "access-control-max-age": "86400",
    },
  });
}
