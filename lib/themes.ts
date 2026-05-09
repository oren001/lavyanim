export interface Theme {
  id: string;
  name: string;
  vibe: string;
  from: string;
  to: string;
  accent: string;
}

export const THEMES: Theme[] = [
  { id: "smoke",       name: "סמוקי",   vibe: "ירוק כהה רגוע",        from: "#0a1908", to: "#142511", accent: "#86efac" },
  { id: "sunset",      name: "שקיעה",   vibe: "כתום-ורוד חמים",       from: "#3a0e2a", to: "#7c2d12", accent: "#fdba74" },
  { id: "neon",        name: "ניאון",   vibe: "סגול-ציאן ערני",       from: "#0b0726", to: "#3b0764", accent: "#22d3ee" },
  { id: "ocean",       name: "אוקיינוס",vibe: "כחול עמוק",            from: "#031430", to: "#082f49", accent: "#7dd3fc" },
  { id: "dreamy",      name: "חלומי",   vibe: "סגול לילה",            from: "#1e1147", to: "#3b1366", accent: "#c4b5fd" },
  { id: "tropical",    name: "טרופי",   vibe: "ג'ונגל-לילה",          from: "#062a1a", to: "#0f3d2a", accent: "#34d399" },
  { id: "crimson",     name: "ארגמן",   vibe: "אדום עז",              from: "#2b0309", to: "#4c0519", accent: "#fca5a5" },
  { id: "lemon",       name: "לימון",   vibe: "צהוב חמצמץ",           from: "#1a1903", to: "#3a3409", accent: "#fde047" },
  { id: "desert",      name: "מדבר",    vibe: "אדמה חמימה",           from: "#1a0f06", to: "#3a210d", accent: "#fbbf24" },
  { id: "psychedelic", name: "פסיכדלי",vibe: "כל הצבעים בבת אחת",     from: "#260b3a", to: "#4a1d70", accent: "#f9a8d4" },
];

export const THEME_BY_ID: Record<string, Theme> = Object.fromEntries(THEMES.map((t) => [t.id, t]));

export const DEFAULT_THEME_ID = "smoke";

export function applyTheme(id: string) {
  if (typeof document === "undefined") return;
  const t = THEME_BY_ID[id] ?? THEME_BY_ID[DEFAULT_THEME_ID]!;
  const root = document.documentElement;
  root.style.setProperty("--theme-from", t.from);
  root.style.setProperty("--theme-to", t.to);
  root.style.setProperty("--theme-accent", t.accent);
}
