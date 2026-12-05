import { z } from "zod";

// Los mensajes son llaves de lib/i18n (errors.*), no texto: el cliente los
// traduce con errorText() al idioma de quien los ve.

export const credentialsSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "usernameShort")
    .max(32, "usernameLong")
    .regex(/^[a-z0-9_.-]+$/, "usernameChars"),
  password: z.string().min(8, "passwordShort").max(200),
});

export const registerSchema = credentialsSchema
  .extend({ confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: "passwordMismatch", path: ["confirmPassword"] });

const money = z.coerce.number().finite().min(0).max(1e9);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalidDate");

export const employeeSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "nameRequired").max(120),
  addr1: z.string().trim().max(200).default(""),
  addr2: z.string().trim().max(200).default(""),
  payType: z.enum(["hourly", "salary"]),
  rate: z.coerce.number().finite().gt(0, "rateRequired").max(1e8),
  freq: z.enum(["weekly", "biweekly", "semimonthly", "monthly"]),
  status: z.enum(["single", "mfj", "hoh"]),
  step2: z.boolean(),
  w4credits: money,
  w4a: money,
  w4b: money,
  w4c: money,
  exempt: z.boolean(),
  tipped: z.boolean(),
  tipsOnCheck: z.boolean(),
  noTaxTips: z.boolean(),
});
export type EmployeeInput = z.input<typeof employeeSchema>;

export const companySchema = z.object({
  id: z.string(),
  name: z.string().trim().max(160).transform((s) => s || "Untitled company"),
  addr1: z.string().trim().max(200),
  addr2: z.string().trim().max(200),
  nextCheck: z.coerce.number().int().min(1).max(99999999).catch(1001),
  offX: z.coerce.number().finite().min(-5).max(5).catch(0),
  offY: z.coerce.number().finite().min(-5).max(5).catch(0),
  depositSchedule: z.enum(["monthly", "semiweekly"]),
  sutaRate: z.coerce.number().finite().min(0).max(100).catch(2.7),
});
export type CompanyInput = z.input<typeof companySchema>;

const stubLine = z.object({
  empId: z.string(),
  reg: z.string().max(20).default(""),
  ot: z.string().max(20).default(""),
  extra: z.string().max(20).default(""),
  tips: z.string().max(20).default(""),
  offset: z.boolean(),
  /** Tarifa solo para este cheque (nómina por lote); vacío = la del empleado. */
  rate: z.string().max(20).optional(),
});

export const payrollSchema = z
  .object({
    companyId: z.string(),
    date: isoDate,
    periodStart: isoDate,
    periodEnd: isoDate,
    lines: z.array(stubLine).min(1).max(500),
  })
  .refine((d) => d.periodStart <= d.periodEnd, { message: "badPeriod" });
export type PayrollInput = z.input<typeof payrollSchema>;
