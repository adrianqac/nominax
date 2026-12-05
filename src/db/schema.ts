import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  date,
  index,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import { createId } from "@/lib/id";

// Montos en numeric(12,2) (centavos exactos, nunca float) y horas en
// numeric(9,4). `mode: "number"` hace que Drizzle los entregue como number
// en vez de string; para nómina de una PyME el rango de un double sobra.
const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" }).notNull().default(0);
const hours = (name: string) => numeric(name, { precision: 9, scale: 4, mode: "number" }).notNull().default(0);
const ts = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();

// ---------------------------------------------------------------------------
// Cuentas y sesiones (mismo esquema que betX: usuario + contraseña, sesión
// revocable guardada en BD y referenciada desde una cookie firmada).
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  // Empresa seleccionada en el selector del encabezado. Sin FK a propósito
  // (evita un ciclo users <-> companies); si apunta a una empresa borrada,
  // dal.ts cae en la primera empresa de la cuenta.
  activeCompanyId: text("active_company_id"),
  // Idioma de la interfaz ("en" | "es"). Se guarda en la cuenta para que
  // acompañe al usuario en cualquier dispositivo (ver actions/locale.ts).
  locale: text("locale", { enum: ["en", "es"] }).notNull().default("en"),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: ts("created_at"),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)]
);

// ---------------------------------------------------------------------------
// Nómina
// ---------------------------------------------------------------------------

export const companies = pgTable(
  "companies",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    addr1: text("addr1").notNull().default(""),
    addr2: text("addr2").notNull().default(""),
    // Número del siguiente cheque en el papel de la impresora.
    nextCheck: integer("next_check").notNull().default(1001),
    // Ajuste de alineación al imprimir, en pulgadas (negativo = izquierda/arriba).
    offX: numeric("off_x", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
    offY: numeric("off_y", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
    depositSchedule: text("deposit_schedule", { enum: ["monthly", "semiweekly"] }).notNull().default("monthly"),
    // Tasa SUTA de Tennessee en %, la de la notificación del Departamento del Trabajo.
    sutaRate: numeric("suta_rate", { precision: 6, scale: 3, mode: "number" }).notNull().default(2.7),
    createdAt: ts("created_at"),
    updatedAt: ts("updated_at"),
  },
  (t) => [index("companies_user_id_idx").on(t.userId)]
);

export const employees = pgTable(
  "employees",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    addr1: text("addr1").notNull().default(""),
    addr2: text("addr2").notNull().default(""),
    payType: text("pay_type", { enum: ["hourly", "salary"] }).notNull(),
    // Tarifa por hora (hourly) o salario anual (salary).
    rate: money("rate"),
    freq: text("freq", { enum: ["weekly", "biweekly", "semimonthly", "monthly"] }).notNull(),
    // Datos del W-4
    status: text("status", { enum: ["single", "mfj", "hoh"] }).notNull().default("single"),
    step2: boolean("step2").notNull().default(false),
    w4credits: money("w4_credits"),
    w4a: money("w4_other_income"),
    w4b: money("w4_deductions"),
    w4c: money("w4_extra_withholding"),
    exempt: boolean("exempt").notNull().default(false),
    // Propinas
    tipped: boolean("tipped").notNull().default(false),
    tipsOnCheck: boolean("tips_on_check").notNull().default(false),
    noTaxTips: boolean("no_tax_tips").notNull().default(false),
    // Baja lógica: un empleado con talones guardados no se borra (rompería
    // el historial y los W-2), solo deja de aparecer en las listas.
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: ts("created_at"),
    updatedAt: ts("updated_at"),
  },
  (t) => [index("employees_company_id_idx").on(t.companyId), check("employees_rate_positive", sql`${t.rate} > 0`)]
);

// Cada fila es un talón de pago guardado. Las columnas de cálculo son el
// resultado de calcStub (lib/payroll/tax.ts) y se guardan tal cual -no se
// recalculan después- porque un talón emitido no debe cambiar si mañana se
// corrige una tabla de impuestos o la tarifa del empleado. Por lo mismo se
// guarda una foto del nombre/tipo/frecuencia/tarifa del empleado.
export const payRuns = pgTable(
  "pay_runs",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    employeeName: text("employee_name").notNull(),
    payType: text("pay_type", { enum: ["hourly", "salary"] }).notNull(),
    freq: text("freq", { enum: ["weekly", "biweekly", "semimonthly", "monthly"] }).notNull(),
    rate: money("rate"),
    tipped: boolean("tipped").notNull().default(false),
    payDate: date("pay_date").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    checkNo: integer("check_no"),

    regH: hours("reg_hours"),
    otH: hours("ot_hours"),
    regPay: money("reg_pay"),
    otPay: money("ot_pay"),
    extra: money("extra_pay"),
    tips: money("tips"),
    tipOff: money("tips_offset"),
    cash: money("cash"),
    gross: money("gross"),
    fed: money("fed_withheld"),
    ss: money("ss_withheld"),
    med: money("medicare_withheld"),
    addMed: money("add_medicare_withheld"),
    net: money("net"),
    erSS: money("employer_ss"),
    erMed: money("employer_medicare"),
    ssWages: money("ss_wages"),
    ssTips: money("ss_tips"),
    addMedWages: money("add_medicare_wages"),
    uncSS: money("uncollected_ss"),
    uncMed: money("uncollected_medicare"),
    fedShort: money("fed_short"),
    qualOT: money("qualified_ot"),
    noTaxTips: money("no_tax_tips"),
    short: money("min_wage_shortfall"),

    createdAt: ts("created_at"),
  },
  (t) => [
    index("pay_runs_company_date_idx").on(t.companyId, t.payDate),
    index("pay_runs_employee_date_idx").on(t.employeeId, t.payDate),
    check("pay_runs_period_valid", sql`${t.periodStart} <= ${t.periodEnd}`),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  companies: many(companies),
  sessions: many(sessions),
}));
export const companiesRelations = relations(companies, ({ one, many }) => ({
  user: one(users, { fields: [companies.userId], references: [users.id] }),
  employees: many(employees),
  payRuns: many(payRuns),
}));
export const employeesRelations = relations(employees, ({ one, many }) => ({
  company: one(companies, { fields: [employees.companyId], references: [companies.id] }),
  payRuns: many(payRuns),
}));
export const payRunsRelations = relations(payRuns, ({ one }) => ({
  company: one(companies, { fields: [payRuns.companyId], references: [companies.id] }),
  employee: one(employees, { fields: [payRuns.employeeId], references: [employees.id] }),
}));
