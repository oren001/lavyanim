"use client";

import { FRIENDS } from "../lib/users";
import { Avatar } from "./Avatar";

export function IdentityPicker({ onPick }: { onPick: (id: string) => void }) {
  return (
    <div className="min-h-dvh grid place-items-center px-6 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="text-5xl mb-2">☁︎</div>
          <h1 className="text-2xl font-bold text-smoke-100">הלווינים</h1>
          <p className="text-smoke-300 mt-1 text-sm">בחר/י את עצמך</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {FRIENDS.map((f) => (
            <button
              key={f.id}
              onClick={() => onPick(f.id)}
              className="flex items-center gap-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 px-4 py-3 transition-colors text-right"
            >
              <Avatar userId={f.id} size={40} />
              <span className="text-smoke-100 font-medium">{f.display}</span>
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-smoke-400 mt-6">לחיצה שומרת אותך מקומית עד היציאה</p>
      </div>
    </div>
  );
}
