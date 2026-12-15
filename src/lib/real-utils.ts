export const REAL_DAILY_PROMPTS = [
  "Hora de Tuiter Real · Enseña qué tienes delante ahora mismo",
  "Momento del día · Foto rápida sin filtros con el grupo",
  "Tuiter Real · ¿Dónde estás y con quién?",
  "Reto diario · Captura tu escritorio, setup o paseo ahora",
  "Hora del momento · Que se note lo que estás haciendo",
  "Tuiter Real · Dos cámaras, cero postureo",
];

export const REALMOJI_PRESETS = ["⚡", "🔥", "😂", "❤️", "👀", "😮"] as const;

export function getTodayDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getDailyRealPrompt(dateKey: string): string {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) | 0;
  }
  return REAL_DAILY_PROMPTS[Math.abs(hash) % REAL_DAILY_PROMPTS.length];
}

/**
 * Hora diaria determinista (entre 11:00 y 20:45) a la que "sonó" el Tuiter Real del día.
 * Si el momento se sube dentro de los primeros 20 minutos tras esa hora (o antes),
 * cuenta como "A tiempo"; en caso contrario, marca los minutos de retraso.
 */
export function getDailyTriggerMinutes(dateKey: string): number {
  let hash = 7;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 37 + dateKey.charCodeAt(i)) | 0;
  }
  const minMinute = 11 * 60;
  const span = 9 * 60 + 45;
  return minMinute + (Math.abs(hash) % span);
}

export function formatTriggerClock(totalMinutes: number): string {
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mins = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${mins}`;
}

export function computeLatenessForDate(
  dateKey: string,
  now = new Date()
): {
  isLate: boolean;
  lateMinutes: number;
  triggerClock: string;
} {
  const triggerMinutes = getDailyTriggerMinutes(dateKey);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const diff = currentMinutes - triggerMinutes;
  const graceWindowMinutes = 20;

  if (diff <= graceWindowMinutes) {
    return {
      isLate: false,
      lateMinutes: 0,
      triggerClock: formatTriggerClock(triggerMinutes),
    };
  }

  return {
    isLate: true,
    lateMinutes: diff,
    triggerClock: formatTriggerClock(triggerMinutes),
  };
}

export function formatLateLabel(isLate: boolean, lateMinutes: number): string {
  if (!isLate || lateMinutes <= 0) {
    return "A tiempo";
  }
  if (lateMinutes < 60) {
    return `${lateMinutes} min tarde`;
  }
  const hours = Math.floor(lateMinutes / 60);
  const mins = lateMinutes % 60;
  return mins > 0 ? `${hours} h ${mins} min tarde` : `${hours} h tarde`;
}

export function formatMomentTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  const hours = String(date.getHours()).padStart(2, "0");
  const mins = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${mins}`;
}

const MONTH_NAMES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export function formatMonthYearTitle(year: number, monthIndex: number): string {
  return `${MONTH_NAMES_ES[monthIndex] ?? ""} ${year}`;
}

export interface CalendarCell {
  day: number | null;
  dateKey: string | null;
}

export function getMonthCalendarCells(
  year: number,
  monthIndex: number
): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  // Lunes = 0 ... Domingo = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: CalendarCell[] = [];

  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ day: null, dateKey: null });
  }

  const mm = String(monthIndex + 1).padStart(2, "0");
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dd = String(d).padStart(2, "0");
    cells.push({
      day: d,
      dateKey: `${year}-${mm}-${dd}`,
    });
  }

  return cells;
}
