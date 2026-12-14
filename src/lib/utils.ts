export const MAX_POST_LENGTH = 280;
export const MAX_BIO_LENGTH = 160;
export const MAX_MOOD_TEXT_LENGTH = 60;
export const MAX_WALL_NOTE_LENGTH = 160;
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

export function getProfileDisplayName(profile: {
  display_name: string | null;
  username: string;
}): string {
  return profile.display_name?.trim() || profile.username;
}
