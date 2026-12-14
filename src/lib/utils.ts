import type { WallNoteColor } from "@/types/database";

export const MAX_POST_LENGTH = 280;
export const MAX_BIO_LENGTH = 160;
export const MAX_MOOD_TEXT_LENGTH = 60;
export const MAX_WALL_NOTE_LENGTH = 160;
export const MAX_ANON_QUESTION_LENGTH = 240;
export const MAX_PROFILE_CARD_IMAGES = 3;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const MOOD_PRESETS = [
  "🎮",
  "🎧",
  "☕",
  "🔥",
  "😴",
  "💻",
  "🍿",
  "👀",
  "💀",
  "✨",
  "📚",
  "🍕",
] as const;

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) return false;
  if (url.includes("tu-proyecto.supabase.co")) return false;
  if (anonKey.includes("tu-clave-anon")) return false;

  return true;
}

const SHORT_MONTHS_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

const FULL_MONTHS_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const diffSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffSeconds < 45) return "ahora";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `hace ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `hace ${diffDays} d`;

  const day = date.getDate();
  const month = SHORT_MONTHS_ES[date.getMonth()];
  if (date.getFullYear() === now.getFullYear()) {
    return `${day} ${month}`;
  }

  return `${day} ${month} ${date.getFullYear()}`;
}

export function formatFullDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";

  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const day = date.getDate();
  const month = SHORT_MONTHS_ES[date.getMonth()];
  const year = date.getFullYear();

  return `${hours}:${minutes} · ${day} ${month} ${year}`;
}

export function formatJoinMonth(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return `${FULL_MONTHS_ES[date.getMonth()]} de ${date.getFullYear()}`;
}

export function extractStoragePath(publicUrl: string): string | null {
  const marker = "/storage/v1/object/public/post-images/";
  const index = publicUrl.indexOf(marker);
  if (index === -1) return null;

  const rawPath = publicUrl.slice(index + marker.length).split("?")[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

export const WALL_NOTE_COLORS: Array<{
  key: WallNoteColor;
  label: string;
  cardClass: string;
  swatchClass: string;
}> = [
  {
    key: "default",
    label: "Oscuro",
    cardClass: "border-[#2f3336] bg-[#16181c]/50",
    swatchClass: "bg-[#16181c] border-[#536471]",
  },
  {
    key: "yellow",
    label: "Amarillo",
    cardClass: "border-amber-400/35 bg-amber-400/10",
    swatchClass: "bg-amber-300 border-amber-200",
  },
  {
    key: "pink",
    label: "Rosa",
    cardClass: "border-pink-400/35 bg-pink-500/10",
    swatchClass: "bg-pink-400 border-pink-200",
  },
  {
    key: "blue",
    label: "Azul",
    cardClass: "border-sky-400/35 bg-sky-500/10",
    swatchClass: "bg-sky-400 border-sky-200",
  },
  {
    key: "green",
    label: "Verde",
    cardClass: "border-emerald-400/35 bg-emerald-500/10",
    swatchClass: "bg-emerald-400 border-emerald-200",
  },
  {
    key: "purple",
    label: "Morado",
    cardClass: "border-purple-400/35 bg-purple-500/10",
    swatchClass: "bg-purple-400 border-purple-200",
  },
  {
    key: "orange",
    label: "Naranja",
    cardClass: "border-orange-400/35 bg-orange-500/10",
    swatchClass: "bg-orange-400 border-orange-200",
  },
];

export function getWallNoteColorClasses(color: WallNoteColor): string {
  return (
    WALL_NOTE_COLORS.find((item) => item.key === color)?.cardClass ??
    WALL_NOTE_COLORS[0].cardClass
  );
}

export function getProfileDisplayName(profile: {
  display_name: string | null;
  username: string;
}): string {
  return profile.display_name?.trim() || profile.username;
}
