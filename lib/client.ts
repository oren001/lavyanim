import type { Message, RoomGetResponse } from "./types";

export const STORAGE_USER_KEY = "halviinim:userId";
export const STORAGE_THEME_KEY = "halviinim:theme";

export const BUILD_SHA = process.env.NEXT_PUBLIC_BUILD_SHA ?? "dev";

export async function fetchJson<T>(input: RequestInfo, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort("timeout"), init?.timeoutMs ?? 12_000);
  try {
    const res = await fetch(input, { ...init, signal: ac.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

export async function postJson<T>(url: string, body: unknown, opts: { timeoutMs?: number } = {}): Promise<T> {
  return fetchJson<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: opts.timeoutMs ?? 12_000,
  });
}

export async function getRoom(): Promise<RoomGetResponse> {
  return fetchJson<RoomGetResponse>("/api/room", { timeoutMs: 10_000 });
}

export function dedupeMessages(prev: Message[], next: Message[]): Message[] {
  if (prev.length === next.length && prev[prev.length - 1]?.id === next[next.length - 1]?.id) {
    // Cheap sameness check
    const samePrev = prev[0]?.id === next[0]?.id;
    if (samePrev) return next;
  }
  return next;
}

export function isAtBottom(el: HTMLElement, slack = 80): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < slack;
}
