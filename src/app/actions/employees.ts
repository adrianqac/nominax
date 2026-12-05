"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { employees, payRuns } from "@/db/schema";
import { assertCompanyOwner, getActiveCompany } from "@/lib/dal";
import { employeeSchema, type EmployeeInput } from "@/lib/validation";

export type SaveEmployeeResult = { ok: true; id: string } | { ok: false; error: string };

export async function saveEmployee(input: EmployeeInput): Promise<SaveEmployeeResult> {
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "invalid" };
  const { id, ...data } = parsed.data;
  const company = await getActiveCompany();

  if (id) {
    const [row] = await db
      .update(employees)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(employees.id, id), eq(employees.companyId, company.id), isNull(employees.archivedAt)))
      .returning({ id: employees.id });
    if (!row) return { ok: false, error: "employeeNotFound" };
    revalidatePath("/", "layout");
    return { ok: true, id: row.id };
  }

  const [row] = await db.insert(employees).values({ ...data, companyId: company.id }).returning({ id: employees.id });
  revalidatePath("/", "layout");
  return { ok: true, id: row.id };
}

/**
 * Quita a un empleado. Si ya tiene talones se archiva (el historial, los
 * reportes y los W-2 lo siguen necesitando); si no, se borra.
 */
export async function removeEmployee(id: string) {
  const [emp] = await db.select({ companyId: employees.companyId }).from(employees).where(eq(employees.id, id)).limit(1);
  if (!emp) return;
  await assertCompanyOwner(emp.companyId);
  const [hasRuns] = await db.select({ id: payRuns.id }).from(payRuns).where(eq(payRuns.employeeId, id)).limit(1);
  if (hasRuns) await db.update(employees).set({ archivedAt: new Date() }).where(eq(employees.id, id));
  else await db.delete(employees).where(eq(employees.id, id));
  revalidatePath("/", "layout");
}
