"use client";

import { THEMES } from "../lib/themes";

interface ThemeSheetProps {
  current: string;
  onPick: (id: string) => void;
  onClose: () => void;
}

export function ThemeSheet({ current, onPick, onClose }: ThemeSheetProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end" onClick={onClose}>
      <div
        className="w-full max-w-lg mx-auto bg-[var(--theme-from)] rounded-t-2xl p-4 pb-[calc(env(safe-area-inset-bottom,0)+16px)] border-t border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">בחר/י וייב</h2>
          <button onClick={onClose} className="text-smoke-300">✕</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={() => onPick(t.id)}
              className={`rounded-xl p-3 text-right border ${
                current === t.id ? "border-emerald-400" : "border-white/10"
              }`}
              style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
            >
              <div className="font-bold" style={{ color: t.accent }}>{t.name}</div>
              <div className="text-xs text-smoke-200/80">{t.vibe}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
