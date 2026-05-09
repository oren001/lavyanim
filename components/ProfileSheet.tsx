"use client";

import { useEffect, useRef, useState } from "react";
import { friendOrUnknown } from "../lib/users";
import { Avatar } from "./Avatar";

interface ProfileSheetProps {
  meId: string;
  photoUrl?: string;
  onClose: () => void;
  onLogout: () => void;
  onUploadPhoto: (file: File) => Promise<void>;
  installPrompt: BeforeInstallPromptEvent | null;
  onInstall: () => void;
  pushStatus: "default" | "granted" | "denied";
  onEnablePush: () => Promise<void>;
  useProfileInPics: boolean;
  setUseProfileInPics: (v: boolean) => void;
  onSeedAvatars: () => Promise<void>;
}

export function ProfileSheet({
  meId,
  photoUrl,
  onClose,
  onLogout,
  onUploadPhoto,
  installPrompt,
  onInstall,
  pushStatus,
  onEnablePush,
  useProfileInPics,
  setUseProfileInPics,
  onSeedAvatars,
}: ProfileSheetProps) {
  const friend = friendOrUnknown(meId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2500);
    return () => clearTimeout(id);
  }, [msg]);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      setBusy(true);
      await onUploadPhoto(f);
      setMsg("עודכנה תמונת פרופיל");
    } catch (err) {
      setMsg("נכשל: " + (err as Error).message);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end" onClick={onClose}>
      <div
        className="w-full max-w-lg mx-auto bg-[var(--theme-from)] rounded-t-2xl p-4 pb-[calc(env(safe-area-inset-bottom,0)+16px)] border-t border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">{friend?.display ?? meId}</h2>
          <button onClick={onClose} className="text-smoke-300">✕</button>
        </div>

        <div className="flex items-center gap-3 mb-4">
          <Avatar userId={meId} size={64} photoUrl={photoUrl} />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 text-sm"
          >
            {busy ? "מעלה…" : "📷 העלה תמונה"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFile}
            className="hidden"
          />
        </div>

        {msg && <div className="text-xs text-emerald-300 mb-2">{msg}</div>}

        <label className="flex items-center gap-2 text-sm py-2">
          <input
            type="checkbox"
            checked={useProfileInPics}
            onChange={(e) => setUseProfileInPics(e.target.checked)}
          />
          <span>השתמש/י בתמונת הפרופיל ביצירת תמונות (🎨)</span>
        </label>

        <div className="flex flex-col gap-2 mt-3">
          {pushStatus !== "granted" && (
            <button
              onClick={() => void onEnablePush()}
              className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 text-sm text-right"
            >
              🔔 הפעל התראות
            </button>
          )}
          {installPrompt && (
            <button
              onClick={onInstall}
              className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 text-sm text-right"
            >
              📲 התקן את האפליקציה
            </button>
          )}
          <button
            onClick={() => void onSeedAvatars()}
            className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 text-sm text-right"
          >
            🪄 סנכרן אווטרים מתמונות בצ'אט
          </button>
          <button
            onClick={onLogout}
            className="rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/30 text-red-200 px-3 py-2 text-sm text-right"
          >
            🚪 התנתק/י
          </button>
        </div>
      </div>
    </div>
  );
}

declare global {
  interface BeforeInstallPromptEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
  }
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}
