import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { companies, employees, payRuns, users } from "@/db/schema";
import { decryptSessionCookie, getSessionCookieValue, isSessionRowActive } from "@/lib/session";
import { toCompany, toEmployee, toPayRun } from "@/lib/mappers";

/**
 * Data Access Layer: TODA lectura pasa por aquí y se filtra por la cuenta
 * de la sesión, así ninguna página ni acción puede ver datos de otra cuenta
 * por olvidar un WHERE.
 */

/** Sesión vigente o null, sin redirigir (p. ej. el cambio de idioma en /login). */
export const getOptionalSession = cache(async () => {
  const payload = await decryptSessionCookie(await getSessionCookieValue());
  if (!payload?.sessionId || !payload?.userId) return null;
  if (!(await isSessionRowActive(payload.sessionId))) return null;
  return { userId: payload.userId };
});

/** Verifica la sesión contra la BD (no solo la firma de la cookie). Redirige a /login si no hay. */
export const verifySession = cache(async () => {
  const payload = await decryptSessionCookie(await getSessionCookieValue());
  if (!payload?.sessionId || !payload?.userId) redirect("/login");
  if (!(await isSessionRowActive(payload.sessionId))) redirect("/login");
  return { userId: payload.userId };
});

export const getUser = cache(async () => {
  const { userId } = await verifySession();
  const [row] = await db
    .select({ id: users.id, username: users.username, activeCompanyId: users.activeCompanyId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) redirect("/login");
  return row;
});

/** Empresas de la cuenta. Si no tiene ninguna, crea "My company" (igual que la app original). */
export const getCompanies = cache(async () => {
  const { userId } = await verifySession();
  let rows = await db.select().from(companies).where(eq(companies.userId, userId)).orderBy(asc(companies.createdAt));
  if (!rows.length) {
    rows = await db.insert(companies).values({ userId, name: "My company" }).returning();
  }
  return rows.map(toCompany);
});

/** Empresa activa (la del selector del encabezado). */
export const getActiveCompany = cache(async () => {
  const [user, list] = await Promise.all([getUser(), getCompanies()]);
  return list.find((c) => c.id === user.activeCompanyId) ?? list[0];
});

/** Lanza si la empresa no es de la cuenta. Lo usan las Server Actions antes de escribir. */
export async function assertCompanyOwner(companyId: string) {
  const { userId } = await verifySession();
  const [row] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(and(eq(companies.id, companyId), eq(companies.userId, userId)))
    .limit(1);
  if (!row) throw new Error("Company not found.");
}

export const getEmployees = cache(async (companyId: string) => {
  await assertCompanyOwner(companyId);
  const rows = await db
    .select()
    .from(employees)
    .where(and(eq(employees.companyId, companyId), isNull(employees.archivedAt)))
    .orderBy(asc(employees.name));
  return rows.map(toEmployee);
});

/** Todos los talones de la empresa, en orden de captura (importa para el YTD de talones del mismo día). */
export const getPayRuns = cache(async (companyId: string) => {
  await assertCompanyOwner(companyId);
  const rows = await db
    .select()
    .from(payRuns)
    .where(eq(payRuns.companyId, companyId))
    .orderBy(asc(payRuns.createdAt));
  return rows.map(toPayRun);
});

/** Atajo para las páginas: empresa activa + sus empleados + sus talones. */
export async function getWorkspace() {
  const [user, list, company] = await Promise.all([getUser(), getCompanies(), getActiveCompany()]);
  const [emps, runs] = await Promise.all([getEmployees(company.id), getPayRuns(company.id)]);
  return { user, companies: list, company, employees: emps, runs };
}
