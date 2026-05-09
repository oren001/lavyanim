"use client";

import { useEffect, useRef, useState } from "react";
import type { ReplyTo } from "../lib/types";
import { FRIENDS } from "../lib/users";
import { Avatar } from "./Avatar";

interface InputRowProps {
  meId: string;
  reply: ReplyTo | null;
  onClearReply: () => void;
  onSendText: (text: string, replyTo: ReplyTo | null) => void;
  onSendImagine: (prompt: string, replyTo: ReplyTo | null) => void;
  onStartVoice: () => void;
  imagineEnabled: boolean;
}

export function InputRow({
  meId,
  reply,
  onClearReply,
  onSendText,
  onSendImagine,
  onStartVoice,
  imagineEnabled,
}: InputRowProps) {
  const [text, setText] = useState("");
  const [paint, setPaint] = useState(false);
  const [mentionState, setMentionState] = useState<{ open: boolean; q: string; idx: number; start: number }>({
    open: false,
    q: "",
    idx: 0,
    start: -1,
  });
  const inputRef = useRef<HTMLTextAreaElement>(null);

  function updateMention(value: string, caret: number) {
    let i = caret - 1;
    while (i >= 0 && value[i] && !/\s/.test(value[i]) && value[i] !== "@") i--;
    if (i >= 0 && value[i] === "@") {
      const q = value.slice(i + 1, caret);
      if (!/\s/.test(q)) {
        setMentionState({ open: true, q, idx: 0, start: i });
        return;
      }
    }
    setMentionState((s) => (s.open ? { ...s, open: false } : s));
  }

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const v = e.target.value;
    setText(v);
    updateMention(v, e.target.selectionStart ?? v.length);
  }

  const candidates = mentionState.open
    ? FRIENDS.filter((f) => f.id !== meId)
        .filter((f) => f.display.startsWith(mentionState.q) || f.id.startsWith(mentionState.q.toLowerCase()))
        .slice(0, 5)
    : [];

  function pickMention(idx: number) {
    const f = candidates[idx];
    if (!f) return;
    const before = text.slice(0, mentionState.start);
    const afterCaret = (inputRef.current?.selectionStart ?? text.length);
    const after = text.slice(afterCaret);
    const inserted = `@${f.display} `;
    const next = before + inserted + after;
    setText(next);
    setMentionState({ open: false, q: "", idx: 0, start: -1 });
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      const pos = before.length + inserted.length;
      el.setSelectionRange(pos, pos);
      el.focus();
    });
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionState.open && candidates.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionState((s) => ({ ...s, idx: (s.idx + 1) % candidates.length }));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionState((s) => ({ ...s, idx: (s.idx - 1 + candidates.length) % candidates.length }));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickMention(mentionState.idx);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionState((s) => ({ ...s, open: false }));
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  function submit() {
    const t = text.trim();
    if (!t) return;
    const isPaint = paint || t.startsWith("🎨");
    if (isPaint) {
      const prompt = t.replace(/^🎨\s*/, "").trim();
      if (!prompt) return;
      if (imagineEnabled) onSendImagine(prompt, reply);
    } else {
      onSendText(t, reply);
    }
    setText("");
    setPaint(false);
    onClearReply();
  }

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="sticky bottom-0 inset-x-0 bg-gradient-to-t from-[var(--theme-from)] to-transparent pt-3 pb-[calc(env(safe-area-inset-bottom,0)+12px)] px-3">
      {reply && (
        <div className="mx-auto max-w-3xl mb-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-start gap-2">
          <div className="border-r-2 border-emerald-400 pr-2 flex-1 text-xs">
            <div className="font-semibold text-emerald-300">{reply.authorName}</div>
            <div className="opacity-80 line-clamp-2">{reply.snippet}</div>
          </div>
          <button onClick={onClearReply} aria-label="בטל תגובה" className="text-smoke-300 px-1">✕</button>
        </div>
      )}

      <div className="mx-auto max-w-3xl bg-black/40 backdrop-blur rounded-2xl border border-white/10 flex items-end gap-1 p-1 relative">
        <button
          onClick={() => setPaint((v) => !v)}
          aria-label="הפעל/בטל יצירת תמונה"
          className={`w-10 h-10 grid place-items-center rounded-xl ${paint ? "bg-emerald-500/30" : "hover:bg-white/5"}`}
          title={paint ? "מצב יצירה (✨)" : "טקסט רגיל"}
        >
          {paint ? "✨" : "🎨"}
        </button>
        <button
          onClick={onStartVoice}
          aria-label="הקלט הודעה קולית"
          className="w-10 h-10 grid place-items-center rounded-xl hover:bg-white/5"
        >
          🎤
        </button>
        <textarea
          ref={inputRef}
          value={text}
          onChange={onChange}
          onKeyDown={onKey}
          rows={1}
          dir="rtl"
          placeholder={paint ? "תאר/י תמונה…" : "כתוב/י הודעה…"}
          className="flex-1 resize-none bg-transparent px-2 py-2 max-h-32 text-smoke-100 placeholder-smoke-400 leading-6"
          style={{ minHeight: 40 }}
        />
        <button
          onClick={submit}
          disabled={!text.trim()}
          className="rounded-xl bg-emerald-500 disabled:bg-emerald-500/30 text-emerald-950 font-bold px-4 h-10"
        >
          שלח
        </button>

        {mentionState.open && candidates.length > 0 && (
          <div className="absolute bottom-12 right-12 bg-black/85 backdrop-blur border border-white/10 rounded-xl shadow-xl py-1 min-w-[180px] z-30">
            {candidates.map((f, i) => (
              <button
                key={f.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickMention(i);
                }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-right ${
                  i === mentionState.idx ? "bg-white/10" : "hover:bg-white/5"
                }`}
              >
                <Avatar userId={f.id} size={24} />
                <span>{f.display}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
