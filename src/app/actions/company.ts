"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, payRuns, users } from "@/db/schema";
import { assertCompanyOwner, verifySession } from "@/lib/dal";
import { companySchema, type CompanyInput } from "@/lib/validation";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Cambia la empresa activa del selector, o crea una nueva con "__new". */
export async function selectCompany(companyId: string): Promise<{ created: boolean }> {
  const { userId } = await verifySession();
  let id = companyId;
  let created = false;
  if (companyId === "__new") {
    const [row] = await db.insert(companies).values({ userId, name: "New company" }).returning({ id: companies.id });
    id = row.id;
    created = true;
  } else {
    await assertCompanyOwner(id);
  }
  await db.update(users).set({ activeCompanyId: id, updatedAt: new Date() }).where(eq(users.id, userId));
  revalidatePath("/", "layout");
  return { created };
}

export async function saveCompany(input: CompanyInput): Promise<ActionResult> {
  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "invalid" };
  const { id, ...data } = parsed.data;
  await assertCompanyOwner(id);
  await db.update(companies).set({ ...data, updatedAt: new Date() }).where(eq(companies.id, id));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Borra la empresa con sus empleados y talones (cascade). No deja borrar la última. */
export async function deleteCompany(companyId: string): Promise<ActionResult> {
  const { userId } = await verifySession();
  await assertCompanyOwner(companyId);
  const [{ n }] = await db.select({ n: count() }).from(companies).where(eq(companies.userId, userId));
  if (n <= 1) return { ok: false, error: "lastCompany" };
  await db.transaction(async (tx) => {
    // pay_runs -> employees es RESTRICT; se borran los talones primero.
    await tx.delete(payRuns).where(eq(payRuns.companyId, companyId));
    await tx.delete(companies).where(and(eq(companies.id, companyId), eq(companies.userId, userId)));
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
