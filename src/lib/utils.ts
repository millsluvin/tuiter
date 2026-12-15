import type {
  ChatReactionEmoji,
  ProfileCardBgColor,
  WallNoteColor,
} from "@/types/database";

export const MAX_POST_LENGTH = 280;
export const MAX_BIO_LENGTH = 160;
export const MAX_MOOD_TEXT_LENGTH = 60;
export const MAX_WALL_NOTE_LENGTH = 160;
export const MAX_ANON_QUESTION_LENGTH = 240;
export const MAX_PROFILE_CARD_IMAGES = 3;
export const MAX_CHAT_MESSAGE_LENGTH = 1000;
export const MAX_CHAT_POLL_QUESTION_LENGTH = 180;
export const MAX_CHAT_POLL_OPTION_LENGTH = 80;
export const CHAT_REACTION_EMOJIS: readonly ChatReactionEmoji[] = [
  "❤️",
  "😂",
  "👀",
  "🔥",
  "👍",
];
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

export const PROFILE_CARD_THEMES: Array<{
  key: ProfileCardBgColor;
  label: string;
  modalClass: string;
  swatchClass: string;
}> = [
  {
    key: "obsidian",
    label: "Negro puro",
    modalClass: "border-[#2f3336] bg-[#08090c]",
    swatchClass: "bg-[#0d0f14] border-[#536471]",
  },
  {
    key: "midnight",
    label: "Azul noche",
    modalClass:
      "border-sky-500/35 bg-gradient-to-br from-[#071426] via-[#0a192f] to-[#08101c]",
    swatchClass: "bg-[#0d2747] border-sky-400",
  },
  {
    key: "amethyst",
    label: "Amatista",
    modalClass:
      "border-purple-500/35 bg-gradient-to-br from-[#160b29] via-[#1c1033] to-[#0c0818]",
    swatchClass: "bg-[#311859] border-purple-400",
  },
  {
    key: "rosewood",
    label: "Rosa neón",
    modalClass:
      "border-pink-500/35 bg-gradient-to-br from-[#230b1b] via-[#2b0f22] to-[#120710]",
    swatchClass: "bg-[#4d1839] border-pink-400",
  },
  {
    key: "emerald",
    label: "Esmeralda",
    modalClass:
      "border-emerald-500/35 bg-gradient-to-br from-[#071f17] via-[#0a291e] to-[#06130f]",
    swatchClass: "bg-[#114533] border-emerald-400",
  },
  {
    key: "amber",
    label: "Ámbar cálido",
    modalClass:
      "border-amber-500/35 bg-gradient-to-br from-[#241606] via-[#2c1b09] to-[#120c05]",
    swatchClass: "bg-[#4f300d] border-amber-400",
  },
  {
    key: "crimson",
    label: "Carmesí",
    modalClass:
      "border-rose-500/35 bg-gradient-to-br from-[#240a0e] via-[#2e0e14] to-[#130609]",
    swatchClass: "bg-[#541822] border-rose-400",
  },
  {
    key: "slate",
    label: "Grafito",
    modalClass:
      "border-slate-400/35 bg-gradient-to-br from-[#141923] via-[#1b2230] to-[#0e121a]",
    swatchClass: "bg-[#283246] border-slate-300",
  },
];

export function getProfileCardThemeClasses(color: ProfileCardBgColor): string {
  return (
    PROFILE_CARD_THEMES.find((item) => item.key === color)?.modalClass ??
    PROFILE_CARD_THEMES[0].modalClass
  );
}

export function getLocalDateKey(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatChatDateDivider(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const key = getLocalDateKey(dateString);
  if (key === getLocalDateKey(now.toISOString())) return "Hoy";
  if (key === getLocalDateKey(yesterday.toISOString())) return "Ayer";

  const day = date.getDate();
  const month = FULL_MONTHS_ES[date.getMonth()];
  if (date.getFullYear() === now.getFullYear()) {
    return `${day} de ${month}`;
  }
  return `${day} de ${month} de ${date.getFullYear()}`;
}

export function formatChatShortTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function formatChatTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";

  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  const now = new Date();
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isSameDay) {
    return `${hours}:${minutes}`;
  }

  const day = date.getDate();
  const month = SHORT_MONTHS_ES[date.getMonth()];
  return `${day} ${month} · ${hours}:${minutes}`;
}

export function getProfileDisplayName(profile: {
  display_name: string | null;
  username: string;
}): string {
  return profile.display_name?.trim() || profile.username;
}

export const DEFAULT_BANNER_COLOR = "blue";

export interface ProfileBannerPreset {
  key: string;
  label: string;
  hex: string;
}

export const PROFILE_BANNER_PRESETS: ProfileBannerPreset[] = [
  { key: "blue", label: "Azul eléctrico", hex: "#1d9bf0" },
  { key: "indigo", label: "Índigo", hex: "#6366f1" },
  { key: "purple", label: "Morado neón", hex: "#9333ea" },
  { key: "pink", label: "Rosa fucsia", hex: "#ec4899" },
  { key: "rose", label: "Frambuesa", hex: "#f43f5e" },
  { key: "crimson", label: "Rojo navideño", hex: "#dc2626" },
  { key: "orange", label: "Naranja vibrante", hex: "#f97316" },
  { key: "amber", label: "Ámbar cálido", hex: "#f59e0b" },
  { key: "yellow", label: "Amarillo Bat-señal", hex: "#eab308" },
  { key: "lime", label: "Lima", hex: "#84cc16" },
  { key: "emerald", label: "Esmeralda", hex: "#10b981" },
  { key: "teal", label: "Verde azulado", hex: "#14b8a6" },
  { key: "cyan", label: "Cian ártico", hex: "#06b6d4" },
  { key: "slate", label: "Gris acero", hex: "#64748b" },
  { key: "obsidian", label: "Grafito oscuro", hex: "#3f3f46" },
  { key: "charcoal", label: "Carbón profundo", hex: "#18181b" },
];

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
    return withHash.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function getProfileBannerPresentation(
  bannerColor: string | null | undefined
): {
  className: string;
  style: { backgroundColor: string };
  label: string;
  hexFallback: string;
} {
  const normalized = (bannerColor ?? "").trim();
  const preset = PROFILE_BANNER_PRESETS.find((item) => item.key === normalized);
  if (preset) {
    return {
      className: "",
      style: { backgroundColor: preset.hex },
      label: preset.label,
      hexFallback: preset.hex,
    };
  }

  const parsedHex = normalizeHexColor(normalized);
  if (parsedHex) {
    return {
      className: "",
      style: { backgroundColor: parsedHex },
      label: parsedHex.toUpperCase(),
      hexFallback: parsedHex,
    };
  }

  const fallback = PROFILE_BANNER_PRESETS[0];
  return {
    className: "",
    style: { backgroundColor: fallback.hex },
    label: fallback.label,
    hexFallback: fallback.hex,
  };
}
