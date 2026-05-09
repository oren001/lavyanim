"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  onCancel: () => void;
  onSend: (blob: Blob, duration: number) => Promise<void>;
}

export function VoiceRecorder({ onCancel, onSend }: Props) {
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(new Array(16).fill(0));
  const [busy, setBusy] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) return;
        const mr = new MediaRecorder(stream, { mimeType: pickMime() });
        recRef.current = mr;
        mr.ondataavailable = (e) => {
          if (e.data && e.data.size) chunksRef.current.push(e.data);
        };
        mr.start();
        startedRef.current = Date.now();

        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        ctxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteFrequencyData(data);
          const bars: number[] = [];
          const step = Math.floor(data.length / 16);
          for (let i = 0; i < 16; i++) {
            let s = 0;
            for (let j = 0; j < step; j++) s += data[i * step + j] ?? 0;
            bars.push(Math.min(1, s / step / 200));
          }
          setLevels(bars);
          setSeconds(Math.floor((Date.now() - startedRef.current) / 1000));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch (err) {
        alert("לא ניתן לגשת למיקרופון: " + (err as Error).message);
        onCancel();
      }
    })();

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recRef.current && recRef.current.state !== "inactive") {
        try { recRef.current.stop(); } catch {}
      }
      if (ctxRef.current) {
        try { void ctxRef.current.close(); } catch {}
      }
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cancel() {
    if (recRef.current && recRef.current.state !== "inactive") {
      try { recRef.current.stop(); } catch {}
    }
    onCancel();
  }

  async function stopAndSend() {
    if (busy) return;
    setBusy(true);
    const mr = recRef.current;
    if (!mr) return onCancel();
    const duration = Math.max(1, Math.round((Date.now() - startedRef.current) / 1000));
    await new Promise<void>((resolve) => {
      mr.onstop = () => resolve();
      try { mr.stop(); } catch { resolve(); }
    });
    const mime = mr.mimeType || "audio/webm";
    const blob = new Blob(chunksRef.current, { type: mime });
    try {
      await onSend(blob, duration);
    } catch (err) {
      alert("שליחה נכשלה: " + (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur grid place-items-center px-6">
      <div className="bg-[var(--theme-from)] border border-white/10 rounded-2xl p-6 w-full max-w-sm text-center">
        <div className="text-5xl mb-2">🎤</div>
        <div className="text-xl font-bold tabular-nums mb-3">{formatDuration(seconds)}</div>
        <div className="flex items-end gap-1 justify-center h-16 mb-4">
          {levels.map((l, i) => (
            <div
              key={i}
              className="w-1.5 bg-emerald-400/80 rounded-full"
              style={{ height: `${Math.max(6, l * 64)}px` }}
            />
          ))}
        </div>
        <div className="flex gap-2 justify-center">
          <button
            onClick={cancel}
            className="px-4 py-2 rounded-xl bg-red-500/20 border border-red-400/30 text-red-200"
            disabled={busy}
          >
            בטל
          </button>
          <button
            onClick={stopAndSend}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-emerald-950 font-bold"
            disabled={busy}
          >
            {busy ? "שולח…" : "שלח"}
          </button>
        </div>
      </div>
    </div>
  );
}

function pickMime(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

function formatDuration(s: number): string {
  const m = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, "0");
  return `${m}:${ss}`;
}
