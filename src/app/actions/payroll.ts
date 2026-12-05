"use server";

import { revalidatePath } from "next/cache";
import { and, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { companies, employees, payRuns } from "@/db/schema";
import { assertCompanyOwner } from "@/lib/dal";
import { toEmployee } from "@/lib/mappers";
import { calcStub } from "@/lib/payroll/tax";
import { num } from "@/lib/payroll/format";
import { yearOf } from "@/lib/payroll/dates";
import { payrollSchema, type PayrollInput } from "@/lib/validation";

export type PayrollResult = { ok: true; count: number } | { ok: false; error: string };

/**
 * Guarda uno o varios talones (Run payroll / Batch payroll). El cliente solo
 * manda lo capturado (horas, propinas, bono...); el cálculo se repite aquí
 * con el YTD real de la BD, así lo guardado nunca depende de cifras que
 * vengan del navegador.
 */
export async function savePayroll(input: PayrollInput): Promise<PayrollResult> {
  const parsed = payrollSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "invalid" };
  const { companyId, date, periodStart, periodEnd, lines } = parsed.data;
  await assertCompanyOwner(companyId);

  const empIds = lines.map((l) => l.empId);
  const emps = (
    await db
      .select()
      .from(employees)
      .where(and(eq(employees.companyId, companyId), inArray(employees.id, empIds), isNull(employees.archivedAt)))
  ).map(toEmployee);
  if (emps.length !== new Set(empIds).size) return { ok: false, error: "employeeNotFound" };

  const year = yearOf(date);
  const count = await db.transaction(async (tx) => {
    const ytdRows = await tx
      .select({
        empId: payRuns.employeeId,
        gross: sql<string>`coalesce(sum(${payRuns.gross}), 0)`,
        tips: sql<string>`coalesce(sum(${payRuns.tips}), 0)`,
      })
      .from(payRuns)
      .where(
        and(
          inArray(payRuns.employeeId, empIds),
          gte(payRuns.payDate, `${year}-01-01`),
          lt(payRuns.payDate, `${year + 1}-01-01`)
        )
      )
      .groupBy(payRuns.employeeId);
    const ytd = new Map(ytdRows.map((r) => [r.empId, { gross: num(r.gross), tips: num(r.tips) }]));

    const values = lines.flatMap((line) => {
      const base = emps.find((e) => e.id === line.empId)!;
      const rate = base.payType === "hourly" && line.rate && line.rate.trim() !== "" ? num(line.rate) : base.rate;
      const emp = { ...base, rate };
      const y = ytd.get(emp.id) ?? { gross: 0, tips: 0 };
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { ssCapped, ...s } = calcStub(emp, line, y.gross, y.tips);
      if (s.gross <= 0) return [];
      return [{
        companyId, employeeId: emp.id, employeeName: emp.name, payType: emp.payType, freq: emp.freq, rate: emp.rate,
        tipped: emp.tipped, payDate: date, periodStart, periodEnd, ...s,
      }];
    });
    if (!values.length) return 0;
    await tx.insert(payRuns).values(values);
    return values.length;
  });

  if (!count) return { ok: false, error: "nothingToSave" };
  revalidatePath("/", "layout");
  return { ok: true, count };
}

export async function deletePayRun(id: string) {
  const [run] = await db.select({ companyId: payRuns.companyId }).from(payRuns).where(eq(payRuns.id, id)).limit(1);
  if (!run) return;
  await assertCompanyOwner(run.companyId);
  await db.delete(payRuns).where(eq(payRuns.id, id));
  revalidatePath("/", "layout");
}

/**
 * Marca cheques como impresos después de que el PDF se descargó: guarda el
 * número asignado a cada talón y avanza el siguiente número de cheque.
 */
export async function markChecksPrinted(companyId: string, assigned: { runId: string; checkNo: number }[]) {
  await assertCompanyOwner(companyId);
  if (!assigned.length) return;
  await db.transaction(async (tx) => {
    for (const { runId, checkNo } of assigned) {
      if (!Number.isInteger(checkNo) || checkNo < 1) continue;
      await tx
        .update(payRuns)
        .set({ checkNo })
        .where(and(eq(payRuns.id, runId), eq(payRuns.companyId, companyId)));
    }
    const maxNo = Math.max(...assigned.map((a) => a.checkNo));
    await tx
      .update(companies)
      .set({ nextCheck: sql`greatest(${companies.nextCheck}, ${maxNo + 1})`, updatedAt: new Date() })
      .where(eq(companies.id, companyId));
  });
  revalidatePath("/", "layout");
}
