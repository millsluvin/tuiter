"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { performToggleFollow } from "@/lib/post-actions";

interface FollowButtonProps {
  targetUserId: string;
  currentUserId: string | null;
  initialFollowing: boolean;
  size?: "sm" | "md";
  onChange?: (following: boolean) => void;
}

export function FollowButton({
  targetUserId,
  currentUserId,
  initialFollowing,
  size = "md",
  onChange,
}: FollowButtonProps) {
  const [following, setFollowing] = useState(initialFollowing);
  const [hovered, setHovered] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFollowing(initialFollowing);
  }, [initialFollowing]);

  if (!currentUserId || currentUserId === targetUserId) {
    return null;
  }

  async function handleClick(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (busy || !currentUserId) return;

    const nextState = !following;
    setFollowing(nextState);
    onChange?.(nextState);
    setBusy(true);

    const supabase = createClient();
    const { error } = await performToggleFollow(
      supabase,
      currentUserId,
      targetUserId,
      following
    );

    setBusy(false);

    if (error) {
      setFollowing(following);
      onChange?.(following);
    }
  }

  const sizeClasses =
    size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm";

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      disabled={busy}
      className={`shrink-0 rounded-full font-bold transition disabled:opacity-60 ${sizeClasses} ${
        following
          ? hovered
            ? "border border-rose-500/50 bg-rose-500/10 text-rose-400"
            : "border border-[var(--border-subtle)] bg-transparent text-[var(--text-strong)]"
          : "bg-[var(--contrast-btn-bg)] text-[var(--contrast-btn-fg)] hover:opacity-90"
      }`}
    >
      {following ? (hovered ? "Dejar de seguir" : "Siguiendo") : "Seguir"}
    </button>
  );
}
