export const TIMEZONE = "Africa/Dakar";

const MONTHS_FR_SHORT = [
  "Janv",
  "Févr",
  "Mars",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Août",
  "Sept",
  "Oct",
  "Nov",
  "Déc",
];

const MONTHS_FR_FULL = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export function getDakarNow(): Date {
  return new Date();
}

export function getDakarTodayISO(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function getDakarCurrentMonth(date: Date = new Date()): string {
  return getDakarTodayISO(date).slice(0, 7);
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function addMonths(billingMonth: string, delta: number): string {
  const [yStr, mStr] = billingMonth.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const totalMonths = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

/**
 * Calcule la date d'échéance YYYY-MM-DD pour un mois de consommation donné (YYYY-MM)
 * et un jour habituel de paiement (1..31).
 * Règle métier : la consommation du mois M est payable le mois suivant (M+1).
 * Exemple : consommation de décembre 2026 (2026-12) -> échéance en janvier 2027 (2027-01-XX).
 * Gère automatiquement les mois courts (ex: consommation janvier jour 30/31 -> 28 ou 29 février).
 */
export function computeDueDate(billingMonth: string, billingDay: number): string {
  const paymentMonth = addMonths(billingMonth, 1);
  const [yStr, mStr] = paymentMonth.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const maxDay = daysInMonth(year, month);
  const clampedDay = Math.max(1, Math.min(billingDay, maxDay));
  return `${year}-${String(month).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function formatXof(amount: number): string {
  const rounded = Math.round(Number(amount) || 0);
  const formatted = rounded
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  return `${formatted} FCFA`;
}

export function formatMonthShort(billingMonth: string): string {
  const [y, m] = billingMonth.split("-");
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return billingMonth;
  return `${MONTHS_FR_SHORT[idx]}-${y.slice(2)}`;
}

export function formatMonthFull(billingMonth: string): string {
  const [y, m] = billingMonth.split("-");
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return billingMonth;
  return `${MONTHS_FR_FULL[idx]} ${y}`;
}

export function formatDateFr(isoDate: string | null | undefined): string {
  if (!isoDate) return "Inconnue";
  const datePart = isoDate.slice(0, 10);
  const [y, m, d] = datePart.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatDateTimeFr(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return "Inconnue";
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function listMonthsBetween(startMonth: string, endMonth: string): string[] {
  const result: string[] = [];
  let [y, m] = startMonth.split("-").map(Number);
  const [ey, em] = endMonth.split("-").map(Number);
  if (!y || !m || !ey || !em) return result;
  while (y < ey || (y === ey && m <= em)) {
    result.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return result;
}

export function compareBillingMonths(a: string, b: string): number {
  return a.localeCompare(b);
}

export function parseFrenchExcelMonth(label: string): string | null {
  const normalized = label
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const map: Record<string, string> = {
    janv: "01",
    jan: "01",
    fevr: "02",
    fev: "02",
    mars: "03",
    mar: "03",
    avr: "04",
    mai: "05",
    juin: "06",
    juil: "07",
    aout: "08",
    sept: "09",
    sep: "09",
    oct: "10",
    nov: "11",
    dec: "12",
  };
  const match = normalized.match(/^([a-z]+)[\s\-/](\d{2,4})$/);
  if (!match) return null;
  const monthNum = map[match[1]];
  if (!monthNum) return null;
  const year = match[2].length === 2 ? `20${match[2]}` : match[2];
  return `${year}-${monthNum}`;
}

export function parseFrenchDateToISO(value: string): string | null {
  const trimmed = value.trim();
  const dmy = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return trimmed;
  return null;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
