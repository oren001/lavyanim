export interface Friend {
  id: string;
  display: string;
  color: string;
  defaultPhoto: string;
}

export const FRIENDS: Friend[] = [
  { id: "oren",   display: "אורן",   color: "#7dd3fc", defaultPhoto: "/avatars/oren.svg" },
  { id: "itai",   display: "איתי",   color: "#fbbf24", defaultPhoto: "/avatars/itai.svg" },
  { id: "michal", display: "מיכל",   color: "#f9a8d4", defaultPhoto: "/avatars/michal.svg" },
  { id: "philip", display: "פיליפ",  color: "#c4b5fd", defaultPhoto: "/avatars/philip.svg" },
  { id: "neta",   display: "נטע",    color: "#86efac", defaultPhoto: "/avatars/neta.svg" },
  { id: "eran",   display: "ערן",    color: "#fca5a5", defaultPhoto: "/avatars/eran.svg" },
  { id: "elad",   display: "אלעד",   color: "#fdba74", defaultPhoto: "/avatars/elad.svg" },
];

export const FRIEND_BY_ID: Record<string, Friend> = Object.fromEntries(
  FRIENDS.map((f) => [f.id, f])
);

export function friendOrUnknown(id: string | undefined): Friend | null {
  if (!id) return null;
  return FRIEND_BY_ID[id] ?? null;
}
