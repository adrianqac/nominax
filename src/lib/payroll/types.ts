// Tipos compartidos entre servidor y cliente. Son los DTO que viajan de las
// Server Components a los componentes de cliente: montos ya como `number`
// (Drizzle los lee como numeric de Postgres, ver db/schema.ts).

export type PayType = "hourly" | "salary";
export type PayFreq = "weekly" | "biweekly" | "semimonthly" | "monthly";
export type FilingStatus = "single" | "mfj" | "hoh";
export type DepositSchedule = "monthly" | "semiweekly";

export interface Company {
  id: string;
  name: string;
  addr1: string;
  addr2: string;
  nextCheck: number;
  /** Ajuste de impresión del cheque, en pulgadas. */
  offX: number;
  offY: number;
  depositSchedule: DepositSchedule;
  /** Tasa SUTA de Tennessee, en porcentaje (2.7 = 2.7%). */
  sutaRate: number;
}

export interface Employee {
  id: string;
  companyId: string;
  name: string;
  addr1: string;
  addr2: string;
  payType: PayType;
  /** Tarifa por hora (hourly) o salario anual (salary). */
  rate: number;
  freq: PayFreq;
  status: FilingStatus;
  step2: boolean;
  w4credits: number;
  w4a: number;
  w4b: number;
  w4c: number;
  exempt: boolean;
  tipped: boolean;
  tipsOnCheck: boolean;
  noTaxTips: boolean;
}

/** Lo que se captura en pantalla para un talón (horas como "14:50" o "14.83"). */
export interface StubInput {
  reg?: string;
  ot?: string;
  extra?: string | number;
  tips?: string | number;
  /** true: el empleado ya tiene las propinas en efectivo (se descuentan del neto). */
  offset?: boolean;
}

/** Resultado del cálculo de un talón (ver calcStub en tax.ts). */
export interface Stub {
  regH: number;
  otH: number;
  regPay: number;
  otPay: number;
  extra: number;
  tips: number;
  tipOff: number;
  cash: number;
  gross: number;
  fed: number;
  ss: number;
  med: number;
  addMed: number;
  net: number;
  erSS: number;
  erMed: number;
  ssWages: number;
  ssTips: number;
  addMedWages: number;
  uncSS: number;
  uncMed: number;
  fedShort: number;
  qualOT: number;
  noTaxTips: number;
  short: number;
  ssCapped: boolean;
}

/** Talón guardado: el cálculo más una foto de los datos del empleado en ese momento. */
export interface PayRun extends Omit<Stub, "ssCapped"> {
  id: string;
  companyId: string;
  empId: string;
  name: string;
  date: string;
  payType: PayType;
  freq: PayFreq;
  rate: number;
  tipped: boolean;
  checkNo: number | null;
  periodStart: string;
  periodEnd: string;
}
