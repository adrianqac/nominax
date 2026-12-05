// Fechas como texto ISO "YYYY-MM-DD" (mismo formato que la columna `date` de
// Postgres), siempre en hora local para no correr el día por zona horaria.
import type { PayFreq, PayRun } from "./types";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December"];

export function dateToIso(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
export function isoToDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function today(): string {
  return dateToIso(new Date());
}
export function addDays(s: string, n: number): string {
  const d = isoToDate(s);
  d.setDate(d.getDate() + n);
  return dateToIso(d);
}
/** "Oct 14, 2026" (en-US) o "14 oct 2026" (es-MX). */
export function niceDate(s: string, intl = "en-US"): string {
  return isoToDate(s).toLocaleDateString(intl, { month: "short", day: "numeric", year: "numeric" });
}
/** Nombre del mes (0-based) en el idioma dado, con mayúscula inicial. */
export function monthName(i: number, intl = "en-US", style: "long" | "short" = "long"): string {
  const name = new Date(2026, i, 1).toLocaleDateString(intl, { month: style }).replace(".", "");
  return name.charAt(0).toUpperCase() + name.slice(1);
}
/** "10/14/2026" */
export function checkDate(s: string): string {
  const [y, m, d] = s.split("-");
  return `${m}/${d}/${y}`;
}
export function periodText(a?: string | null, b?: string | null): string {
  return a && b ? `${checkDate(a)} - ${checkDate(b)}` : "";
}
export function yearOf(s: string): number {
  return +String(s).slice(0, 4);
}
export function monthOf(s: string): number {
  return +String(s).slice(5, 7);
}

/**
 * Sugiere el siguiente periodo de pago: el día después del último guardado
 * para ese empleado, o el periodo que termina en la fecha de pago.
 */
export function defaultPeriod(emp: { id: string; freq: PayFreq }, payDate: string, runs: Pick<PayRun, "empId" | "periodEnd">[]) {
  const last = runs
    .filter((r) => r.empId === emp.id && r.periodEnd)
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0];
  const lengthFrom = (start: string) => {
    if (emp.freq === "weekly") return addDays(start, 6);
    if (emp.freq === "biweekly") return addDays(start, 13);
    const d = isoToDate(start);
    if (emp.freq === "semimonthly")
      return d.getDate() <= 15
        ? dateToIso(new Date(d.getFullYear(), d.getMonth(), 15))
        : dateToIso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    return dateToIso(new Date(d.getFullYear(), d.getMonth() + 1, d.getDate() - 1));
  };
  if (last) {
    const start = addDays(last.periodEnd, 1);
    return { start, end: lengthFrom(start) };
  }
  const end = payDate;
  if (emp.freq === "weekly") return { start: addDays(end, -6), end };
  if (emp.freq === "biweekly") return { start: addDays(end, -13), end };
  const d = isoToDate(payDate);
  const start = dateToIso(new Date(d.getFullYear(), d.getMonth(), emp.freq === "semimonthly" && d.getDate() > 15 ? 16 : 1));
  return {
    start,
    end: emp.freq === "semimonthly" ? lengthFrom(start) : dateToIso(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
  };
}

/** Siguiente día hábil (salta fines de semana, no feriados). */
export function nextBiz(d: Date): Date {
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}
/** Vencimiento del depósito mensual: el 15 del mes siguiente (`month` 0-based ya es "el mes siguiente"). */
export function monthlyDue(year: number, month: number): string {
  return dateToIso(nextBiz(new Date(year, month, 15)));
}
/** Depósito semisemanal: pago miércoles-viernes → miércoles siguiente; sábado-martes → viernes siguiente. */
export function semiweeklyDue(payIso: string): string {
  const d = isoToDate(payIso);
  const w = d.getDay();
  const add = w >= 3 && w <= 5 ? (3 - w + 7) % 7 || 7 : (5 - w + 7) % 7 || 7;
  d.setDate(d.getDate() + add);
  return dateToIso(nextBiz(d));
}

// Las etiquetas viven en lib/i18n (reports.employee.presets).
export const PRESETS = ["this-month", "last-month", "this-quarter", "last-quarter", "ytd", "last-year", "custom"] as const;
export type Preset = (typeof PRESETS)[number];

export function presetRange(k: Preset, current: [string, string] = ["", ""]): [string, string] {
  const d = new Date();
  const y = d.getFullYear();
  const m = d.getMonth();
  const q0 = Math.floor(m / 3) * 3;
  const D = (yy: number, mm: number, dd: number) => dateToIso(new Date(yy, mm, dd));
  switch (k) {
    case "this-month": return [D(y, m, 1), D(y, m + 1, 0)];
    case "last-month": return [D(y, m - 1, 1), D(y, m, 0)];
    case "this-quarter": return [D(y, q0, 1), D(y, q0 + 3, 0)];
    case "last-quarter": return [D(y, q0 - 3, 1), D(y, q0, 0)];
    case "ytd": return [D(y, 0, 1), today()];
    case "last-year": return [D(y - 1, 0, 1), D(y - 1, 11, 31)];
  }
  return current;
}
