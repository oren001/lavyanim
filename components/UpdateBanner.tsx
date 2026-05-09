"use client";

import { useEffect, useState } from "react";
import { BUILD_SHA } from "../lib/client";

export function UpdateBanner() {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        const res = await fetch("/build.json", { cache: "no-store" });
        if (!res.ok) return;
        const j = (await res.json()) as { sha?: string };
        if (!cancelled && j.sha && j.sha !== BUILD_SHA) setStale(true);
      } catch {
        /* offline / transient */
      }
    }
    check();
    const id = setInterval(check, 60_000);
    const onFocus = () => check();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  if (!stale) return null;
  return (
    <div className="sticky top-0 z-40 bg-amber-500 text-amber-950 text-sm font-semibold px-3 py-2 flex items-center justify-between gap-2">
      <span>גרסה חדשה זמינה</span>
      <button
        className="rounded-lg bg-amber-950 text-amber-100 px-3 py-1"
        onClick={() => location.reload()}
      >
        רענן עכשיו
      </button>
    </div>
  );
}
