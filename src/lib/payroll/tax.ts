// Cálculo de nómina: tablas federales 2026 (IRS Pub. 15-T, método de
// porcentaje para nómina automatizada) + reglas de Tennessee (sin impuesto
// estatal sobre salarios). Funciones puras: las usa el cliente para la vista
// previa y el servidor para recalcular antes de guardar (ver
// app/actions/payroll.ts), así un cliente manipulado no puede guardar cifras
// inventadas.
import { num, parseHours, r2 } from "./format";
import type { Employee, FilingStatus, PayFreq, StubInput, Stub } from "./types";

export const TAX = {
  year: 2026,
  ssRate: 0.062,
  ssBase: 184500,
  medRate: 0.0145,
  addMedRate: 0.009,
  addMedThreshold: 200000,
  stdAdj: { single: 8600, mfj: 12900, hoh: 8600 } as Record<FilingStatus, number>,
  stdDed: { single: 16100, mfj: 32200, hoh: 24150 } as Record<FilingStatus, number>,
  brackets: {
    single: [12400, 50400, 105700, 201775, 256225, 640600],
    mfj: [24800, 100800, 211400, 403550, 512450, 768700],
    hoh: [17700, 67450, 105700, 201750, 256200, 640600],
  } as Record<FilingStatus, number[]>,
  rates: [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37],
};

export const PERIODS: Record<PayFreq, number> = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
export const PERIOD_LABEL: Record<PayFreq, string> = {
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  semimonthly: "Twice a month",
  monthly: "Monthly",
};
export const STATUS_LABEL: Record<FilingStatus, string> = {
  single: "Single or married filing separately",
  mfj: "Married filing jointly",
  hoh: "Head of household",
};

export const MIN_WAGE = 7.25;
/** Deducción "no tax on tips": primeros $25,000 de propinas del año. */
export const NO_TAX_TIPS_CAP = 25000;
/** FUTA después del crédito estatal completo. */
export const FUTA_RATE = 0.006;
/** Base salarial de FUTA y de SUTA de Tennessee. */
export const UNEMP_BASE = 7000;

type W4 = Pick<Employee, "status" | "step2" | "w4credits" | "w4a" | "w4b" | "w4c" | "exempt" | "freq">;

export function annualTax(amount: number, status: FilingStatus, checkbox: boolean): number {
  const std = TAX.stdDed[status];
  const adj = TAX.stdAdj[status];
  const offset = checkbox ? std / 2 : std - adj;
  const br = TAX.brackets[status].map((x) => (checkbox ? x / 2 : x));
  const taxable = amount - offset;
  if (taxable <= 0) return 0;
  let tax = 0;
  let prev = 0;
  for (let i = 0; i < TAX.rates.length; i++) {
    const top = i < br.length ? br[i] : Infinity;
    tax += (Math.min(taxable, top) - prev) * TAX.rates[i];
    if (taxable <= top) break;
    prev = top;
  }
  return tax;
}

export function fedWithholding(emp: W4, periodWages: number): number {
  if (emp.exempt) return 0;
  const n = PERIODS[emp.freq];
  let annual = periodWages * n + num(emp.w4a);
  annual -= num(emp.w4b) + (emp.step2 ? 0 : TAX.stdAdj[emp.status]);
  annual = Math.max(0, annual);
  let per = annualTax(annual, emp.status, !!emp.step2) / n;
  per = Math.max(0, per - num(emp.w4credits) / n);
  return per + num(emp.w4c);
}

/** Empleados con crédito de propinas: el overtime (FLSA) se calcula sobre el salario mínimo completo. */
export function otRateFor(emp: Pick<Employee, "rate" | "tipped">): number {
  const r = num(emp.rate);
  return emp.tipped && r < MIN_WAGE ? r + MIN_WAGE * 0.5 : r * 1.5;
}
export function premiumFor(emp: Pick<Employee, "rate" | "tipped">): number {
  const r = num(emp.rate);
  return emp.tipped && r < MIN_WAGE ? MIN_WAGE * 0.5 : r * 0.5;
}

export function calcStub(emp: Employee, input: StubInput, ytdGross: number, ytdTips = 0): Stub {
  const n = PERIODS[emp.freq];
  const rate = num(emp.rate);
  const hourly = emp.payType === "hourly";
  const regH = hourly ? parseHours(input.reg) : 0;
  const otH = hourly ? parseHours(input.ot) : 0;
  const regPay = r2(hourly ? regH * rate : rate / n);
  const otPay = r2(otH * otRateFor(emp));
  const extra = r2(num(input.extra));
  const tips = r2(num(input.tips));
  const offset = input.offset !== false; // true: el empleado ya tiene las propinas en efectivo
  const base = r2(regPay + otPay + extra); // salarios
  const cash = r2(base + (offset ? 0 : tips)); // dinero en este cheque antes de impuestos
  const gross = r2(base + tips); // salario gravable incluyendo propinas
  const noTaxTips = emp.noTaxTips ? r2(Math.min(tips, Math.max(0, NO_TAX_TIPS_CAP - ytdTips))) : 0;
  const fedAll = r2(fedWithholding(emp, gross - noTaxTips));
  const fedWage = Math.min(fedAll, r2(fedWithholding(emp, base)));
  const fedTip = r2(fedAll - fedWage);
  const room = Math.max(0, TAX.ssBase - ytdGross);
  const ssWages = r2(Math.min(base, room));
  const ssTips = r2(Math.min(tips, Math.max(0, room - ssWages)));
  const ssDue = r2((ssWages + ssTips) * TAX.ssRate);
  const medDue = r2(gross * TAX.medRate);
  const over = (t: number) => Math.max(0, t - TAX.addMedThreshold);
  const addMedWages = r2(over(ytdGross + gross) - over(ytdGross));
  const addMedDue = r2(addMedWages * TAX.addMedRate);
  // Se retiene solo del efectivo, en el orden del IRS: ISR sobre salario,
  // luego SS/Medicare, luego ISR sobre propinas.
  let avail = cash;
  const take = (x: number) => {
    const t = r2(Math.min(x, Math.max(0, avail)));
    avail = r2(avail - t);
    return t;
  };
  const fedW = take(fedWage);
  const ss = take(ssDue);
  const med = take(medDue);
  const addMed = take(addMedDue);
  const fedT = take(fedTip);
  const fed = r2(fedW + fedT);
  const net = r2(cash - fed - ss - med - addMed);
  let short = 0;
  if (emp.tipped && hourly && rate < MIN_WAGE && regH + otH > 0) {
    short = r2(Math.max(0, regH * MIN_WAGE + otH * MIN_WAGE * 1.5 - (regPay + otPay + tips)));
  }
  return {
    regH, otH, regPay, otPay, extra, tips,
    tipOff: offset ? tips : 0,
    cash, gross, fed, ss, med, addMed, net,
    erSS: ssDue,
    erMed: medDue,
    ssWages, ssTips, addMedWages,
    uncSS: r2(ssDue - ss),
    uncMed: r2(medDue + addMedDue - med - addMed),
    fedShort: r2(fedAll - fed),
    qualOT: r2(otH * premiumFor(emp)),
    noTaxTips,
    short,
    ssCapped: ssWages + ssTips < gross,
  };
}
