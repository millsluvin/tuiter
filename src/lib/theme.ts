export type AppTheme = "dark" | "light" | "christmas" | "batman";

export const THEME_STORAGE_KEY = "tuiter:theme";
export const DEFAULT_THEME: AppTheme = "dark";

export interface ThemeMeta {
  id: AppTheme;
  name: string;
  subtitle: string;
  themeColor: string;
  bgHex: string;
  surfaceHex: string;
  borderHex: string;
  textHex: string;
  accentHex: string;
  accentSecondaryHex?: string;
  accentGoldHex?: string;
  isDark: boolean;
}

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: "dark",
    name: "Oscuro",
    subtitle: "Estilo X clásico (#000000)",
    themeColor: "#000000",
    bgHex: "#000000",
    surfaceHex: "#0F1419",
    borderHex: "#2F3336",
    textHex: "#E7E9EA",
    accentHex: "#1D9BF0",
    isDark: true,
  },
  {
    id: "light",
    name: "Claro",
    subtitle: "Blanco puro y pizarra",
    themeColor: "#FFFFFF",
    bgHex: "#FFFFFF",
    surfaceHex: "#F7F9F9",
    borderHex: "#EFF3F4",
    textHex: "#0F1419",
    accentHex: "#1D9BF0",
    isDark: false,
  },
  {
    id: "christmas",
    name: "Claro Navideño",
    subtitle: "Nieve, carmesí y abeto",
    themeColor: "#FAF8F5",
    bgHex: "#FAF8F5",
    surfaceHex: "#F3EFEA",
    borderHex: "#E5DDD3",
    textHex: "#14281D",
    accentHex: "#C41E3A",
    accentSecondaryHex: "#1B6B46",
    accentGoldHex: "#D4AF37",
    isDark: false,
  },
  {
    id: "batman",
    name: "Modo Batman",
    subtitle: "Gotham grafito y Bat-señal",
    themeColor: "#08090C",
    bgHex: "#08090C",
    surfaceHex: "#12151C",
    borderHex: "#232834",
    textHex: "#F1F5F9",
    accentHex: "#F5C518",
    isDark: true,
  },
];

export function isValidAppTheme(value: unknown): value is AppTheme {
  return (
    value === "dark" ||
    value === "light" ||
    value === "christmas" ||
    value === "batman"
  );
}

export function getThemeMeta(theme: AppTheme): ThemeMeta {
  return THEME_OPTIONS.find((item) => item.id === theme) ?? THEME_OPTIONS[0];
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === "undefined") return;

  const meta = getThemeMeta(theme);
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.classList.toggle("dark", meta.isDark);
  root.style.backgroundColor = meta.bgHex;
  root.style.color = meta.textHex;
  root.style.colorScheme = meta.isDark ? "dark" : "light";

  if (document.body) {
    document.body.style.backgroundColor = meta.bgHex;
    document.body.style.color = meta.textHex;
  }

  const themeColorMetas = document.querySelectorAll('meta[name="theme-color"]');
  if (themeColorMetas.length > 0) {
    themeColorMetas.forEach((el) => {
      el.setAttribute("content", meta.themeColor);
    });
  } else {
    const newMeta = document.createElement("meta");
    newMeta.setAttribute("name", "theme-color");
    newMeta.setAttribute("content", meta.themeColor);
    document.head.appendChild(newMeta);
  }

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignorar si localStorage no está disponible
  }
}

export function getThemeInitScript(): string {
  return `(function(){try{var k='${THEME_STORAGE_KEY}';var t=localStorage.getItem(k);var m={dark:{bg:'#000000',tx:'#e7e9ea',d:1},light:{bg:'#ffffff',tx:'#0f1419',d:0},christmas:{bg:'#faf8f5',tx:'#14281d',d:0},batman:{bg:'#08090c',tx:'#f1f5f9',d:1}};var c=m[t]||m.dark;if(!m[t])t='dark';var r=document.documentElement;r.setAttribute('data-theme',t);if(c.d){r.classList.add('dark')}else{r.classList.remove('dark')}r.style.backgroundColor=c.bg;r.style.color=c.tx;r.style.colorScheme=c.d?'dark':'light';var metas=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<metas.length;i++){metas[i].setAttribute('content',c.bg)}}catch(e){}})();`;
}
