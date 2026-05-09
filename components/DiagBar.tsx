"use client";

import { useEffect, useState } from "react";
import { BUILD_SHA } from "../lib/client";

interface Stats {
  lastPollOk?: boolean;
  lastPollMs?: number;
  lastBytes?: number;
  msgCount?: number;
  lastError?: string;
}

let stats: Stats = {};
const listeners = new Set<(s: Stats) => void>();

export function reportStats(patch: Stats) {
  stats = { ...stats, ...patch };
  listeners.forEach((l) => l(stats));
}

export function DiagBar() {
  const [s, setS] = useState<Stats>(stats);
  const [swState, setSwState] = useState<string>("?");

  useEffect(() => {
    const fn = (next: Stats) => setS({ ...next });
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setSwState("none");
      return;
    }
    navigator.serviceWorker.ready
      .then((reg) => setSwState(reg.active?.state ?? "registered"))
      .catch(() => setSwState("err"));
  }, []);

  return (
    <div className="text-[10px] text-smoke-400/80 px-3 py-1 text-center select-none border-t border-white/5">
      build {BUILD_SHA.slice(0, 7)} · sw:{swState} · poll:
      {s.lastPollOk === undefined ? "—" : s.lastPollOk ? "ok" : "err"}
      {s.lastPollMs ? ` ${s.lastPollMs}ms` : ""}
      {s.lastBytes ? ` ${Math.round(s.lastBytes / 1024)}kb` : ""}
      {typeof s.msgCount === "number" ? ` · msgs:${s.msgCount}` : ""}
      {s.lastError ? ` · ${s.lastError}` : ""}
    </div>
  );
}
