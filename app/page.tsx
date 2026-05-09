"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "../components/Avatar";
import { Bubble } from "../components/Bubble";
import { DiagBar, reportStats } from "../components/DiagBar";
import { IdentityPicker } from "../components/IdentityPicker";
import { InputRow } from "../components/InputRow";
import { ProfileSheet } from "../components/ProfileSheet";
import { ThemeSheet } from "../components/ThemeSheet";
import { UpdateBanner } from "../components/UpdateBanner";
import { VoiceRecorder } from "../components/VoiceRecorder";
import {
  STORAGE_THEME_KEY,
  STORAGE_USER_KEY,
  getRoom,
  isAtBottom,
  postJson,
} from "../lib/client";
import { DEFAULT_THEME_ID, applyTheme } from "../lib/themes";
import type { Message, ReplyTo, RoomGetResponse } from "../lib/types";
import { friendOrUnknown } from "../lib/users";

const POLL_INTERVAL = 3000;
const PROFILE_POLL_INTERVAL = 60_000;
const HEARTBEAT_INTERVAL = 60_000;

interface ProfilesMap {
  [uid: string]: { url?: string; hasRef?: boolean };
}

export default function Page() {
  const [meId, setMeId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [profiles, setProfiles] = useState<ProfilesMap>({});
  const [reply, setReply] = useState<ReplyTo | null>(null);
  const [showTheme, setShowTheme] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [recording, setRecording] = useState(false);
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pushStatus, setPushStatus] = useState<"default" | "granted" | "denied">(
    typeof Notification !== "undefined" ? Notification.permission : "default",
  );
  const [useProfileInPics, setUseProfileInPics] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const lastBottomRef = useRef(true);
  const pendingImagineRef = useRef<Set<string>>(new Set());

  // Boot: load identity, theme, deep-link target.
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_USER_KEY);
    if (stored) setMeId(stored);
    const storedTheme = localStorage.getItem(STORAGE_THEME_KEY) || DEFAULT_THEME_ID;
    setThemeId(storedTheme);
    applyTheme(storedTheme);

    const url = new URL(location.href);
    const m = url.searchParams.get("m");
    if (m) setHighlightId(m);

    const stored2 = localStorage.getItem("halviinim:useProfileInPics");
    if (stored2 === "1") setUseProfileInPics(true);
  }, []);

  useEffect(() => {
    localStorage.setItem("halviinim:useProfileInPics", useProfileInPics ? "1" : "0");
  }, [useProfileInPics]);

  // Install prompt
  useEffect(() => {
    const onBefore = (e: BeforeInstallPromptEvent) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", onBefore);
    return () => window.removeEventListener("beforeinstallprompt", onBefore);
  }, []);

  // Service worker -> deep link
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data?.type === "open-url" && typeof event.data.url === "string") {
        const u = new URL(event.data.url, location.origin);
        const m = u.searchParams.get("m");
        if (m) setHighlightId(m);
      }
    };
    navigator.serviceWorker.addEventListener("message", handler);
    return () => navigator.serviceWorker.removeEventListener("message", handler);
  }, []);

  const refreshProfiles = useCallback(async () => {
    try {
      const j = (await fetch("/api/user/profiles", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { profiles: {} }))
        .catch(() => ({ profiles: {} }))) as { profiles?: ProfilesMap };
      setProfiles(j.profiles ?? {});
    } catch {
      /* offline */
    }
  }, []);

  // Polling for /api/room
  useEffect(() => {
    if (!meId) return;
    let cancelled = false;
    let watchdog: number | undefined;

    async function tick() {
      if (cancelled || inFlightRef.current) return;
      inFlightRef.current = true;
      const t0 = performance.now();
      const ac = new AbortController();
      const timeout = setTimeout(() => ac.abort("timeout"), 10_000);
      watchdog = window.setTimeout(() => {
        inFlightRef.current = false;
      }, 11_500);
      try {
        const res = await fetch("/api/room", { cache: "no-store", signal: ac.signal });
        const text = await res.text();
        const data = JSON.parse(text) as RoomGetResponse;
        if (cancelled) return;
        setMessages((prev) => mergeMessages(prev, data.messages));
        reportStats({
          lastPollOk: true,
          lastPollMs: Math.round(performance.now() - t0),
          lastBytes: text.length,
          msgCount: data.messages.length,
          lastError: data._errors?.[0],
        });
      } catch (e) {
        if (!cancelled) {
          reportStats({
            lastPollOk: false,
            lastPollMs: Math.round(performance.now() - t0),
            lastError: (e as Error).message,
          });
        }
      } finally {
        clearTimeout(timeout);
        if (watchdog) clearTimeout(watchdog);
        inFlightRef.current = false;
      }
    }

    tick();
    const id = window.setInterval(tick, POLL_INTERVAL);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [meId]);

  // Heartbeat + system message + profiles
  useEffect(() => {
    if (!meId) return;
    let cancelled = false;
    void postJson("/api/room/system", { userId: meId }).catch(() => {});
    const beat = () => void postJson("/api/room/heartbeat", { userId: meId }).catch(() => {});
    beat();
    const id = window.setInterval(beat, HEARTBEAT_INTERVAL);
    void refreshProfiles();
    const pid = window.setInterval(() => {
      if (!cancelled) void refreshProfiles();
    }, PROFILE_POLL_INTERVAL);
    const onFocus = () => void refreshProfiles();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(id);
      clearInterval(pid);
      window.removeEventListener("focus", onFocus);
    };
  }, [meId, refreshProfiles]);

  // Auto-scroll if at bottom; also handle deep link.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (highlightId) {
      const node = el.querySelector(`[data-mid="${highlightId}"]`);
      if (node) {
        (node as HTMLElement).scrollIntoView({ block: "center" });
        const t = setTimeout(() => {
          setHighlightId(null);
          history.replaceState(null, "", "/");
        }, 4000);
        return () => clearTimeout(t);
      }
    }
    if (lastBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, highlightId]);

  // Track scroll position
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onScroll = () => {
      lastBottomRef.current = isAtBottom(el);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [meId]);

  // Imagine polling for any pending bot messages
  useEffect(() => {
    let cancelled = false;
    const pending = messages
      .filter((m) => m.role === "bot" && m.image?.status === "pending" && m.image.generationId)
      .map((m) => ({ msgId: m.id, gen: m.image!.generationId! }));

    if (pending.length === 0) return;

    async function pollOne(msgId: string, gen: string, deadline: number) {
      while (!cancelled && Date.now() < deadline) {
        await sleep(2500 + Math.random() * 1000);
        try {
          const r = await fetch(`/api/imagine/${gen}`, { cache: "no-store" });
          const j = (await r.json()) as { status: string; imageUrl?: string; reason?: string };
          if (j.status === "COMPLETE" && j.imageUrl) {
            await postJson("/api/room/imagine/finalize", { msgId, imageUrl: j.imageUrl });
            return;
          }
          if (j.status === "FAILED") {
            await postJson("/api/room/imagine/finalize", { msgId, error: j.reason || "failed" });
            return;
          }
        } catch {
          /* swallow, retry */
        }
      }
      if (!cancelled) {
        await postJson("/api/room/imagine/finalize", { msgId, error: "timeout" }).catch(() => {});
      }
    }

    for (const p of pending) {
      const k = `${p.msgId}:${p.gen}`;
      if (pendingImagineRef.current.has(k)) continue;
      pendingImagineRef.current.add(k);
      const deadline = Date.now() + 150_000;
      void pollOne(p.msgId, p.gen, deadline).finally(() => {
        pendingImagineRef.current.delete(k);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [messages]);

  // Actions
  const onPickIdentity = (id: string) => {
    localStorage.setItem(STORAGE_USER_KEY, id);
    setMeId(id);
  };

  const onLogout = () => {
    localStorage.removeItem(STORAGE_USER_KEY);
    setMeId(null);
    setShowProfile(false);
  };

  const sendText = async (text: string, replyTo: ReplyTo | null) => {
    if (!meId) return;
    const friend = friendOrUnknown(meId);
    try {
      const res = await postJson<{ messages: Message[] }>("/api/room/send", {
        text,
        authorId: meId,
        authorName: friend?.display ?? meId,
        replyTo: replyTo ?? undefined,
      });
      setMessages(res.messages ?? messages);
    } catch (err) {
      alert("שליחה נכשלה: " + (err as Error).message);
    }
  };

  const sendImagine = async (prompt: string, replyTo: ReplyTo | null) => {
    if (!meId) return;
    const friend = friendOrUnknown(meId);
    try {
      await postJson("/api/room/imagine", {
        prompt,
        authorId: meId,
        authorName: friend?.display ?? meId,
        useMyProfile: useProfileInPics,
        replyTo: replyTo ?? undefined,
      });
      // The next poll picks up the messages.
    } catch (err) {
      alert("יצירה נכשלה: " + (err as Error).message);
    }
  };

  const onReact = async (msgId: string, emoji: string) => {
    if (!meId) return;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        const reactions = { ...(m.reactions ?? {}) };
        const list = reactions[emoji] ?? [];
        if (list.includes(meId)) {
          const next = list.filter((u) => u !== meId);
          if (next.length) reactions[emoji] = next;
          else delete reactions[emoji];
        } else {
          reactions[emoji] = [...list, meId];
        }
        return { ...m, reactions };
      }),
    );
    try {
      await postJson("/api/room/react", { msgId, userId: meId, emoji });
    } catch {
      /* polling will reconcile */
    }
  };

  const onReply = (m: Message) => {
    if (m.deleted) return;
    setReply({
      id: m.id,
      authorName: m.author?.name ?? (m.role === "bot" ? "המסטולון" : "מערכת"),
      snippet: (m.text ?? m.image?.prompt ?? (m.voice ? "🎤" : "")).slice(0, 80),
    });
  };

  const onDelete = async (msgId: string) => {
    if (!meId) return;
    if (!confirm("למחוק את ההודעה?")) return;
    try {
      const res = await postJson<{ messages: Message[] }>("/api/room/delete", { msgId, userId: meId });
      setMessages(res.messages ?? messages);
    } catch (err) {
      alert("מחיקה נכשלה: " + (err as Error).message);
    }
  };

  const onShare = async (msgId: string) => {
    const url = `${location.origin}/?m=${msgId}`;
    try {
      if (navigator.share) {
        await navigator.share({ url });
        return;
      }
    } catch {
      /* fall through */
    }
    try {
      await navigator.clipboard.writeText(url);
      alert("הקישור הועתק");
    } catch {
      prompt("העתק/י קישור:", url);
    }
  };

  const onUploadPhoto = async (file: File) => {
    if (!meId) throw new Error("not logged in");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("userId", meId);
    const res = await fetch("/api/user/profile", { method: "POST", body: fd });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await refreshProfiles();
  };

  const onInstall = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  };

  const onEnablePush = async () => {
    if (!meId) return;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      alert("הדפדפן לא תומך בהתראות");
      return;
    }
    const perm = await Notification.requestPermission();
    setPushStatus(perm);
    if (perm !== "granted") return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const vapidRes = await fetch("/api/push/vapid").then((r) => r.json() as Promise<{ publicKey: string }>);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidRes.publicKey),
      });
      await postJson("/api/push/subscribe", { userId: meId, subscription: sub.toJSON() });
    } catch (err) {
      alert("נכשל בהפעלת התראות: " + (err as Error).message);
    }
  };

  const onSeedAvatars = async () => {
    if (!confirm("לסנכרן אווטרים מתמונות אחרונות בצ'אט?")) return;
    try {
      await fetch("/api/admin/seed-avatars", { method: "POST" });
      await refreshProfiles();
      alert("✅ סונכרן");
    } catch (err) {
      alert("נכשל: " + (err as Error).message);
    }
  };

  const onSendVoice = async (blob: Blob, duration: number) => {
    if (!meId) return;
    const friend = friendOrUnknown(meId);
    const fd = new FormData();
    fd.append("file", blob, "voice.webm");
    fd.append("authorId", meId);
    fd.append("authorName", friend?.display ?? meId);
    fd.append("duration", String(duration));
    if (reply) fd.append("replyTo", JSON.stringify(reply));
    const res = await fetch("/api/room/voice", { method: "POST", body: fd });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { messages: Message[] };
    setMessages(j.messages ?? messages);
    setRecording(false);
    setReply(null);
  };

  // ---- render ----
  const grouped = useMemo(() => groupMessages(messages), [messages]);

  if (!meId) return <IdentityPicker onPick={onPickIdentity} />;

  const myFriend = friendOrUnknown(meId);

  return (
    <div className="flex flex-col" style={{ minHeight: "100dvh" }}>
      <UpdateBanner />

      <header className="sticky top-0 z-30 backdrop-blur bg-black/30 border-b border-white/10">
        <div className="max-w-3xl mx-auto px-3 py-2 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="font-bold text-smoke-100">הלווינים</div>
            <div className="text-xs text-smoke-400">{messages.length} הודעות</div>
          </div>
          <button
            aria-label="עיצוב"
            onClick={() => setShowTheme(true)}
            className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/5"
          >
            🎨
          </button>
          <button
            aria-label="פרופיל"
            onClick={() => setShowProfile(true)}
            className="flex items-center gap-2 rounded-full hover:bg-white/5 pr-2 pl-1 py-1"
          >
            <Avatar userId={meId} size={32} photoUrl={profiles[meId]?.url} />
            <span className="text-sm">{myFriend?.display ?? meId}</span>
          </button>
        </div>
      </header>

      <main
        ref={scrollerRef}
        className="flex-1 overflow-y-auto px-3 py-4"
      >
        <div className="max-w-3xl mx-auto flex flex-col gap-1.5">
          {grouped.map((group, gi) =>
            group.kind === "day" ? (
              <div key={`d-${gi}`} className="text-center text-xs text-smoke-400 my-3">
                {group.label}
              </div>
            ) : (
              <Bubble
                key={group.msg.id}
                msg={group.msg}
                meId={meId}
                showAvatar={group.first}
                photoUrl={group.msg.author ? profiles[group.msg.author.id]?.url : undefined}
                onReact={onReact}
                onReply={onReply}
                onDelete={onDelete}
                onShare={onShare}
                highlighted={highlightId === group.msg.id}
              />
            ),
          )}
        </div>
      </main>

      <InputRow
        meId={meId}
        reply={reply}
        onClearReply={() => setReply(null)}
        onSendText={sendText}
        onSendImagine={sendImagine}
        onStartVoice={() => setRecording(true)}
        imagineEnabled
      />

      <DiagBar />

      {showTheme && (
        <ThemeSheet
          current={themeId}
          onPick={(id) => {
            setThemeId(id);
            applyTheme(id);
            localStorage.setItem(STORAGE_THEME_KEY, id);
            setShowTheme(false);
          }}
          onClose={() => setShowTheme(false)}
        />
      )}

      {showProfile && (
        <ProfileSheet
          meId={meId}
          photoUrl={profiles[meId]?.url}
          onClose={() => setShowProfile(false)}
          onLogout={onLogout}
          onUploadPhoto={onUploadPhoto}
          installPrompt={installPrompt}
          onInstall={onInstall}
          pushStatus={pushStatus}
          onEnablePush={onEnablePush}
          useProfileInPics={useProfileInPics}
          setUseProfileInPics={setUseProfileInPics}
          onSeedAvatars={onSeedAvatars}
        />
      )}

      {recording && (
        <VoiceRecorder
          onCancel={() => setRecording(false)}
          onSend={onSendVoice}
        />
      )}
    </div>
  );
}

type Group =
  | { kind: "msg"; msg: Message; first: boolean }
  | { kind: "day"; label: string };

function groupMessages(msgs: Message[]): Group[] {
  const out: Group[] = [];
  let prev: Message | null = null;
  let prevDay = "";
  for (const m of msgs) {
    const day = dayLabel(m.ts);
    if (day !== prevDay) {
      out.push({ kind: "day", label: day });
      prevDay = day;
      prev = null;
    }
    const sameAuthor =
      prev &&
      prev.role === m.role &&
      prev.author?.id === m.author?.id &&
      m.ts - prev.ts < 60_000;
    out.push({ kind: "msg", msg: m, first: !sameAuthor });
    prev = m;
  }
  return out;
}

function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 24 * 3600_000);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return "היום";
  if (sameDay(d, yesterday)) return "אתמול";
  return d.toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function mergeMessages(prev: Message[], next: Message[]): Message[] {
  // If lengths and last id match, prefer the freshly fetched array as source of truth.
  if (prev.length === next.length) {
    const lastSame = prev[prev.length - 1]?.id === next[next.length - 1]?.id;
    if (lastSame) return next;
  }
  return next;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const base = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
