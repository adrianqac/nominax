// Agregados para talones (YTD), reportes mensuales/trimestrales (Form 941),
// W-2 y pasivo de impuestos. Funciones puras sobre la lista de talones.
import { MONTHS, dateToIso, monthOf, monthlyDue, nextBiz, yearOf } from "./dates";
import { r2 } from "./format";
import { FUTA_RATE, UNEMP_BASE } from "./tax";
import type { Company, PayRun } from "./types";

export interface Ytd {
  gross: number;
  qualOT: number;
  tips: number;
}

/** Acumulado del año para un empleado (antes de este talón). */
export function ytdFor(runs: PayRun[], empId: string, year: number): Ytd {
  return runs
    .filter((r) => r.empId === empId && yearOf(r.date) === year)
    .reduce((t, r) => {
      t.gross += r.gross;
      t.qualOT += r.qualOT || 0;
      t.tips += r.tips || 0;
      return t;
    }, { gross: 0, qualOT: 0, tips: 0 });
}

const YTD_KEYS = ["gross", "regPay", "otPay", "extra", "tips", "tipOff", "fed", "ss", "med", "addMed", "net", "qualOT",
  "uncSS", "uncMed"] as const;
export type YtdThrough = Record<(typeof YTD_KEYS)[number], number>;

/**
 * Acumulado del año HASTA este talón inclusive (para imprimirlo en el talón).
 * Los talones de la misma fecha se ordenan por `createdOrder` (posición en
 * la lista, que viene ordenada por fecha de creación desde la BD).
 */
export function ytdThrough(runs: PayRun[], run: PayRun): YtdThrough {
  const y = yearOf(run.date);
  const t = Object.fromEntries(YTD_KEYS.map((k) => [k, 0])) as YtdThrough;
  const self = runs.findIndex((r) => r.id === run.id);
  runs.forEach((r, i) => {
    if (r.empId !== run.empId || yearOf(r.date) !== y) return;
    if (r.date < run.date || (r.date === run.date && (self < 0 || i <= self))) {
      for (const k of YTD_KEYS) t[k] += r[k] || 0;
    }
  });
  if (self < 0) for (const k of YTD_KEYS) t[k] += run[k] || 0;
  return t;
}

export interface RunTotals {
  gross: number; tips: number; fed: number; eeSS: number; erSS: number; eeMed: number; erMed: number; addMed: number;
  net: number; ssWages: number; ssTips: number; addMedWages: number; uncSS: number; uncMed: number; qualOT: number;
  emps: Set<string>; count: number; taxes: number;
}

export function sumRuns(runs: PayRun[]): RunTotals {
  const t: RunTotals = { gross: 0, tips: 0, fed: 0, eeSS: 0, erSS: 0, eeMed: 0, erMed: 0, addMed: 0, net: 0, ssWages: 0,
    ssTips: 0, addMedWages: 0, uncSS: 0, uncMed: 0, qualOT: 0, emps: new Set(), count: runs.length, taxes: 0 };
  runs.forEach((r) => {
    t.gross += r.gross; t.tips += r.tips; t.fed += r.fed; t.eeSS += r.ss; t.erSS += r.erSS; t.eeMed += r.med;
    t.erMed += r.erMed; t.addMed += r.addMed; t.net += r.net; t.ssWages += r.ssWages; t.ssTips += r.ssTips;
    t.addMedWages += r.addMedWages; t.uncSS += r.uncSS; t.uncMed += r.uncMed; t.qualOT += r.qualOT;
    t.emps.add(r.empId);
  });
  t.taxes = t.fed + t.eeSS + t.erSS + t.eeMed + t.erMed + t.addMed;
  return t;
}

/** Líneas del Form 941 para un trimestre. */
export function form941(t: RunTotals) {
  const l5a = r2(t.ssWages * 0.124);
  const l5b = r2(t.ssTips * 0.124);
  const l5c = r2(t.gross * 0.029);
  const l5d = r2(t.addMedWages * 0.009);
  const l5e = r2(l5a + l5b + l5c + l5d);
  const l6 = r2(t.fed + l5e);
  const l9 = -r2(t.uncSS + t.uncMed);
  const l10 = r2(t.taxes);
  const l7 = r2(l10 - l6 - l9);
  return { l5a, l5b, l5c, l5d, l5e, l6, l7, l9, l10 };
}

export interface EmpTotals {
  count: number; regH: number; otH: number; regPay: number; otPay: number; tips: number; extra: number; gross: number;
  fed: number; ss: number; med: number; addMed: number; tipOff: number; net: number; erSS: number; erMed: number;
  qualOT: number; unc: number; taxes: number;
}

export function empAgg(list: PayRun[]): EmpTotals {
  const t: EmpTotals = { count: list.length, regH: 0, otH: 0, regPay: 0, otPay: 0, tips: 0, extra: 0, gross: 0, fed: 0,
    ss: 0, med: 0, addMed: 0, tipOff: 0, net: 0, erSS: 0, erMed: 0, qualOT: 0, unc: 0, taxes: 0 };
  list.forEach((r) => {
    t.regH += r.payType === "hourly" ? r.regH : 0;
    t.otH += r.otH;
    for (const k of ["regPay", "otPay", "tips", "extra", "gross", "fed", "ss", "med", "addMed", "net", "erSS", "erMed",
      "qualOT"] as const) t[k] += r[k] || 0;
    t.tipOff += r.tipOff;
    t.unc += r.uncSS + r.uncMed;
  });
  t.taxes = t.fed + t.ss + t.med + t.addMed;
  return t;
}

export interface EmpGroup { empId: string; name: string; list: PayRun[]; t: EmpTotals }

export function empReportData(runs: PayRun[], from: string, to: string, empId: string) {
  const sel = runs
    .filter((r) => r.date >= from && r.date <= to && (empId === "all" || r.empId === empId))
    .sort((a, b) => a.name.localeCompare(b.name) || a.date.localeCompare(b.date));
  const groups: EmpGroup[] = [];
  sel.forEach((r) => {
    let g = groups.find((x) => x.empId === r.empId);
    if (!g) groups.push((g = { empId: r.empId, name: r.name, list: [], t: empAgg([]) }));
    g.list.push(r);
  });
  groups.forEach((g) => (g.t = empAgg(g.list)));
  return { runs: sel, groups, total: empAgg(sel) };
}

export interface LiabilityMonth {
  name: string; i: number; fed: number; ss: number; med: number; futa: number; suta: number; futaWages: number;
  byDate: Record<string, number>; dep: number; due: string;
}
export interface LiabilityQuarter {
  q: number; dep: number; futa: number; suta: number; due: string; futaCum: number; futaDeposit: boolean;
}

export function liabilityData(company: Company, runsAll: PayRun[], year: number) {
  const suta = company.sutaRate / 100;
  const runs = runsAll.filter((r) => yearOf(r.date) === year).sort((a, b) => a.date.localeCompare(b.date));
  const ytdU: Record<string, number> = {};
  const months: LiabilityMonth[] = MONTHS.map((name, i) => ({
    name, i, fed: 0, ss: 0, med: 0, futa: 0, suta: 0, futaWages: 0, byDate: {}, dep: 0, due: "",
  }));
  runs.forEach((r) => {
    const m = months[monthOf(r.date) - 1];
    const ss = r.ss + r.erSS;
    const med = r.med + r.erMed + r.addMed;
    m.fed += r.fed; m.ss += ss; m.med += med;
    const prior = ytdU[r.empId] || 0;
    const uw = Math.min(r.gross, Math.max(0, UNEMP_BASE - prior));
    ytdU[r.empId] = prior + r.gross;
    m.futaWages += uw; m.futa += uw * FUTA_RATE; m.suta += uw * suta;
    m.byDate[r.date] = (m.byDate[r.date] || 0) + r.fed + ss + med;
  });
  months.forEach((m) => {
    m.dep = r2(m.fed + m.ss + m.med);
    m.futa = r2(m.futa);
    m.suta = r2(m.suta);
    m.due = monthlyDue(year, m.i + 1);
  });
  const quarters: LiabilityQuarter[] = [0, 1, 2, 3].map((q) => {
    const ms = months.slice(q * 3, q * 3 + 3);
    return {
      q: q + 1,
      dep: r2(ms.reduce((s, m) => s + m.dep, 0)),
      futa: r2(ms.reduce((s, m) => s + m.futa, 0)),
      suta: r2(ms.reduce((s, m) => s + m.suta, 0)),
      due: dateToIso(nextBiz(new Date(year, q * 3 + 4, 0))),
      futaCum: 0,
      futaDeposit: false,
    };
  });
  // FUTA se deposita cuando lo acumulado pasa de $500, o en Q4 sin importar el monto.
  let carry = 0;
  quarters.forEach((q) => {
    carry = r2(carry + q.futa);
    q.futaCum = carry;
    q.futaDeposit = q.q === 4 || carry > 500;
    if (q.futaDeposit) carry = 0;
  });
  return { runs, months, quarters, sched: company.depositSchedule, sutaRate: company.sutaRate };
}
export type LiabilityData = ReturnType<typeof liabilityData>;

/** Años con talones, más el año fiscal actual, de más reciente a más viejo. */
export function yearsWithRuns(runs: PayRun[], current: number): number[] {
  return [...new Set(runs.map((r) => yearOf(r.date)).concat([current]))].sort((a, b) => b - a);
}
