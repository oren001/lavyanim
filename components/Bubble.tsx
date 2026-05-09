"use client";

import { useEffect, useRef, useState } from "react";
import type { Message } from "../lib/types";
import { friendOrUnknown } from "../lib/users";
import { Avatar } from "./Avatar";

interface BubbleProps {
  msg: Message;
  meId: string;
  showAvatar: boolean;
  photoUrl?: string;
  onReact: (msgId: string, emoji: string) => void;
  onReply: (msg: Message) => void;
  onDelete: (msgId: string) => void;
  onShare: (msgId: string) => void;
  highlighted?: boolean;
}

const EMOJIS = ["👍", "❤️", "😂", "🔥", "😮"] as const;

function formatTime(ts: number): string {
  const d = new Date(ts);
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function Bubble({ msg, meId, showAvatar, photoUrl, onReact, onReply, onDelete, onShare, highlighted }: BubbleProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!highlighted) return;
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);

  if (msg.role === "system") {
    return (
      <div className="text-center text-xs text-smoke-400 py-1.5" ref={ref} data-mid={msg.id}>
        {msg.text}
      </div>
    );
  }

  const isMine = msg.role === "user" && msg.author?.id === meId;
  const isBot = msg.role === "bot";
  const friend = msg.author ? friendOrUnknown(msg.author.id) : null;
  const align = isMine ? "self-end" : "self-start";
  const bg = isMine
    ? "bg-emerald-700/30 border-emerald-600/40"
    : isBot
    ? "bg-emerald-900/40 border-emerald-700/50 italic"
    : "bg-white/5 border-white/10";
  const tail = isMine ? "rounded-tr-sm" : "rounded-tl-sm";

  return (
    <div
      ref={ref}
      data-mid={msg.id}
      id={`m-${msg.id}`}
      className={`flex gap-2 max-w-[88%] ${align} ${highlighted ? "highlight-flash rounded-2xl" : ""}`}
      style={isMine ? { flexDirection: "row-reverse" } : undefined}
    >
      <div className="w-9 shrink-0">
        {showAvatar ? <Avatar userId={msg.author?.id} size={36} photoUrl={photoUrl} isBot={isBot} /> : null}
      </div>
      <div
        className={`relative group rounded-2xl ${tail} border ${bg} px-3 py-2 text-smoke-100`}
        style={{ minWidth: 60 }}
      >
        {showAvatar && !isMine && (
          <div
            className="text-xs font-semibold mb-0.5"
            style={{ color: friend?.color ?? "#86efac" }}
          >
            {isBot ? "המסטולון" : msg.author?.name}
          </div>
        )}
        {msg.replyTo && (
          <div className="border-r-2 border-emerald-400/60 pr-2 mb-1.5 text-xs text-smoke-300">
            <div className="font-semibold">{msg.replyTo.authorName}</div>
            <div className="opacity-80 line-clamp-2">{msg.replyTo.snippet}</div>
          </div>
        )}
        {msg.deleted ? (
          <span className="text-smoke-400 italic">הודעה נמחקה</span>
        ) : (
          <>
            {msg.text && <div className="whitespace-pre-wrap break-words">{msg.text}</div>}
            {msg.image && <BubbleImage image={msg.image} />}
            {msg.voice && <BubbleVoice url={msg.voice.url} duration={msg.voice.duration} />}
          </>
        )}
        {msg.mood && isBot && (
          <div className="text-[10px] text-emerald-300/70 mt-0.5 italic">— {msg.mood}</div>
        )}
        <div className="text-[10px] text-smoke-400 mt-1 opacity-70 text-left">{formatTime(msg.ts)}</div>

        {!msg.deleted && (
          <div className={`absolute ${isMine ? "left-2" : "right-2"} top-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity`}>
            <button
              className="text-xs bg-black/40 rounded-full px-1.5 py-0.5"
              onClick={() => setPickerOpen((v) => !v)}
              aria-label="הוסף תגובה"
            >
              😊
            </button>
            <button
              className="text-xs bg-black/40 rounded-full px-1.5 py-0.5"
              onClick={() => onReply(msg)}
              aria-label="השב"
            >
              ↩
            </button>
            <button
              className="text-xs bg-black/40 rounded-full px-1.5 py-0.5"
              onClick={() => onShare(msg.id)}
              aria-label="שתף"
            >
              ↗
            </button>
            {isMine && (
              <button
                className="text-xs bg-black/40 rounded-full px-1.5 py-0.5"
                onClick={() => onDelete(msg.id)}
                aria-label="מחק"
              >
                🗑
              </button>
            )}
          </div>
        )}

        {pickerOpen && (
          <div className="absolute -top-9 right-0 flex gap-1 bg-black/70 backdrop-blur rounded-full px-2 py-1 z-10">
            {EMOJIS.map((e) => (
              <button
                key={e}
                className="text-base hover:scale-125 transition-transform"
                onClick={() => {
                  onReact(msg.id, e);
                  setPickerOpen(false);
                }}
              >
                {e}
              </button>
            ))}
          </div>
        )}

        {msg.reactions && Object.keys(msg.reactions).length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {Object.entries(msg.reactions).map(([emoji, users]) => {
              const mine = users.includes(meId);
              return (
                <button
                  key={emoji}
                  onClick={() => onReact(msg.id, emoji)}
                  className={`text-xs rounded-full px-1.5 py-0.5 border ${
                    mine ? "bg-emerald-500/30 border-emerald-400/60" : "bg-white/5 border-white/10"
                  }`}
                >
                  {emoji} {users.length}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function BubbleImage({ image }: { image: NonNullable<Message["image"]> }) {
  if (image.status === "pending") {
    return (
      <div className="mt-1 rounded-xl bg-black/40 px-3 py-6 text-center text-sm text-smoke-300 min-w-[200px]">
        🎨 מצייר: <span className="opacity-80">{image.prompt}</span>
        <div className="text-xs mt-2 opacity-70">זה לוקח עד דקה…</div>
      </div>
    );
  }
  if (image.status === "error") {
    return (
      <div className="mt-1 rounded-xl bg-red-900/30 border border-red-700/50 px-3 py-2 text-sm text-red-200">
        🚫 לא הצלחתי לצייר: {image.error || "שגיאה"}
      </div>
    );
  }
  return (
    <a href={image.url} target="_blank" rel="noreferrer" className="block mt-1">
      <img
        src={image.url}
        alt={image.prompt}
        className="rounded-xl max-w-full w-[280px] h-auto"
        loading="lazy"
      />
      <div className="text-xs mt-1 text-smoke-300 italic">🎨 {image.prompt}</div>
    </a>
  );
}

function BubbleVoice({ url, duration }: { url: string; duration: number }) {
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function ensureAudio(): HTMLAudioElement {
    if (!audioRef.current) {
      const a = new Audio(url);
      a.preload = "none";
      a.addEventListener("timeupdate", () => setPos(a.currentTime));
      a.addEventListener("ended", () => setPlaying(false));
      audioRef.current = a;
    }
    return audioRef.current;
  }

  function toggle() {
    const a = ensureAudio();
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      a.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  }

  const pct = duration > 0 ? Math.min(100, (pos / duration) * 100) : 0;

  return (
    <div className="mt-1 flex items-center gap-2 min-w-[180px]">
      <button
        onClick={toggle}
        className="w-9 h-9 grid place-items-center rounded-full bg-emerald-500/30 border border-emerald-400/40"
        aria-label={playing ? "השהה" : "נגן"}
      >
        {playing ? "⏸" : "▶"}
      </button>
      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden" dir="rtl">
        <div className="h-full bg-emerald-400/80" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[11px] text-smoke-300 tabular-nums">
        {Math.floor(pos)}/{Math.max(1, Math.floor(duration))}s
      </span>
    </div>
  );
}
