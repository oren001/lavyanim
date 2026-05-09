"use client";

import { useState } from "react";
import { friendOrUnknown } from "../lib/users";

interface AvatarProps {
  userId?: string;
  size?: number;
  photoUrl?: string;
  isBot?: boolean;
}

export function Avatar({ userId, size = 36, photoUrl, isBot }: AvatarProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [defaultFailed, setDefaultFailed] = useState(false);
  const friend = friendOrUnknown(userId);

  if (isBot) {
    return (
      <div
        className="grid place-items-center rounded-full"
        style={{
          width: size,
          height: size,
          background: "linear-gradient(135deg,#0a1908,#142511)",
          color: "#86efac",
          fontSize: size * 0.6,
        }}
        aria-label="המסטולון"
      >
        ☁︎
      </div>
    );
  }

  if (photoUrl && !photoFailed) {
    return (
      <img
        src={photoUrl}
        alt={friend?.display ?? userId ?? ""}
        width={size}
        height={size}
        className="rounded-full object-cover"
        onError={() => setPhotoFailed(true)}
        style={{ width: size, height: size }}
      />
    );
  }

  if (friend && !defaultFailed) {
    return (
      <img
        src={friend.defaultPhoto}
        alt={friend.display}
        width={size}
        height={size}
        className="rounded-full object-cover"
        onError={() => setDefaultFailed(true)}
        style={{ width: size, height: size }}
      />
    );
  }

  const initial = friend?.display?.[0] ?? userId?.[0] ?? "?";
  return (
    <div
      className="grid place-items-center rounded-full font-bold"
      style={{
        width: size,
        height: size,
        background: friend?.color ?? "#4a6a4a",
        color: "#0a1908",
        fontSize: size * 0.5,
      }}
      aria-label={friend?.display ?? userId ?? ""}
    >
      {initial}
    </div>
  );
}
