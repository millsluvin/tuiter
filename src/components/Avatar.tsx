"use client";

import { useEffect, useState } from "react";

interface AvatarProps {
  src: string | null | undefined;
  alt: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
  xl: "h-24 w-24 text-2xl",
};

const BG_PALETTE = [
  "bg-[#1d9bf0]",
  "bg-[#5865F2]",
  "bg-[#00ba7c]",
  "bg-[#f91880]",
  "bg-[#7856ff]",
  "bg-[#ff7a00]",
];

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getColorClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return BG_PALETTE[Math.abs(hash) % BG_PALETTE.length];
}

export function Avatar({
  src,
  alt,
  size = "md",
  className = "",
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const sizeClass = SIZE_CLASSES[size];

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full bg-[#16181c] object-cover ring-1 ring-white/10 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={alt}
      data-solid-bg="true"
      className={`${sizeClass} ${getColorClass(alt)} flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-1 ring-white/10 select-none ${className}`}
    >
      {getInitials(alt)}
    </div>
  );
}
