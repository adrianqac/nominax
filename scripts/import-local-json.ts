/**
 * Importa los datos de la versión anterior (payroll-app.html) a la BD.
 *
 * La app vieja guardaba todo en localStorage bajo la clave "payroll-tn-v1".
 * Para exportarlo: abrir payroll-app.html en el navegador, abrir la consola
 * (F12) y correr:
 *
 *   copy(localStorage.getItem("payroll-tn-v1"))
 *
 * Pegar el resultado en un archivo (p. ej. payroll-backup.json) y correr:
 *
 *   npm run db:import-json -- <usuario> payroll-backup.json
 *
 * La cuenta <usuario> debe existir ya (créala desde /register).
 */
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, employees, payRuns, users } from "@/db/schema";

/* eslint-disable @typescript-eslint/no-explicit-any */
const n = (v: unknown) => (Number.isFinite(parseFloat(String(v))) ? parseFloat(String(v)) : 0);

async function main() {
  const [username, file] = process.argv.slice(2);
  if (!username || !file) throw new Error("Uso: npm run db:import-json -- <usuario> <archivo.json>");
  const data = JSON.parse(readFileSync(file, "utf8"));
  const [user] = await db.select().from(users).where(eq(users.username, username.toLowerCase())).limit(1);
  if (!user) throw new Error(`No existe la cuenta "${username}". Créala primero en /register.`);

  const coIds = new Map<string, string>();
  const empIds = new Map<string, string>();

  await db.transaction(async (tx) => {
    for (const c of data.companies ?? []) {
      const [row] = await tx.insert(companies).values({
        userId: user.id, name: c.name || "My company", addr1: c.addr1 ?? "", addr2: c.addr2 ?? "",
        nextCheck: Math.max(1, Math.floor(n(c.nextCheck)) || 1001), offX: n(c.offX), offY: n(c.offY),
        depositSchedule: c.depositSchedule === "semiweekly" ? "semiweekly" : "monthly",
        sutaRate: c.sutaRate == null ? 2.7 : n(c.sutaRate),
      }).returning({ id: companies.id });
      coIds.set(c.id, row.id);
    }
    const firstCo = [...coIds.values()][0];
    if (!firstCo) throw new Error("El archivo no trae empresas.");

    // Empleados activos + empleados borrados que todavía tienen talones (se importan archivados).
    const emps: any[] = [...(data.employees ?? [])];
    for (const r of data.runs ?? []) {
      if (!emps.find((e) => e.id === r.empId)) {
        emps.push({ id: r.empId, companyId: r.companyId, name: r.name, payType: r.payType, rate: r.rate, freq: r.freq, tipped: r.tipped, _archived: true });
      }
    }
    for (const e of emps) {
      const [row] = await tx.insert(employees).values({
        companyId: coIds.get(e.companyId) ?? firstCo, name: e.name, addr1: e.addr1 ?? "", addr2: e.addr2 ?? "",
        payType: e.payType === "salary" ? "salary" : "hourly", rate: n(e.rate) || 0.01, freq: e.freq ?? "biweekly",
        status: e.status ?? "single", step2: !!e.step2, w4credits: n(e.w4credits), w4a: n(e.w4a), w4b: n(e.w4b), w4c: n(e.w4c),
        exempt: !!e.exempt, tipped: !!e.tipped, tipsOnCheck: !!e.tipsOnCheck, noTaxTips: !!e.noTaxTips,
        archivedAt: e._archived ? new Date() : null,
      }).returning({ id: employees.id });
      empIds.set(e.id, row.id);
    }

    // Talones en el mismo orden en que se capturaron (importa para el YTD de talones del mismo día).
    for (const [i, r] of (data.runs ?? []).entries()) {
      await tx.insert(payRuns).values({
        companyId: coIds.get(r.companyId) ?? firstCo, employeeId: empIds.get(r.empId)!, employeeName: r.name,
        payType: r.payType === "salary" ? "salary" : "hourly", freq: r.freq ?? "biweekly", rate: n(r.rate), tipped: !!r.tipped,
        payDate: r.date, periodStart: r.periodStart || r.date, periodEnd: r.periodEnd || r.date, checkNo: r.checkNo ?? null,
        regH: n(r.regH ?? r.reg), otH: n(r.otH ?? r.ot), regPay: n(r.regPay), otPay: n(r.otPay), extra: n(r.extra), tips: n(r.tips),
        tipOff: r.tipOff != null ? n(r.tipOff) : n(r.tips), cash: n(r.cash), gross: n(r.gross), fed: n(r.fed), ss: n(r.ss),
        med: n(r.med), addMed: n(r.addMed), net: n(r.net), erSS: n(r.erSS), erMed: n(r.erMed),
        ssWages: r.ssWages != null ? n(r.ssWages) : Math.round((n(r.ss) / 0.062) * 100) / 100,
        ssTips: n(r.ssTips), addMedWages: r.addMedWages != null ? n(r.addMedWages) : Math.round((n(r.addMed) / 0.009) * 100) / 100,
        uncSS: n(r.uncSS), uncMed: n(r.uncMed), fedShort: n(r.fedShort), qualOT: n(r.qualOT), noTaxTips: n(r.noTaxTips), short: n(r.short),
        createdAt: new Date(Date.now() - ((data.runs.length - i) * 1000)),
      });
    }
    await tx.update(users).set({ activeCompanyId: coIds.get(data.active) ?? firstCo }).where(eq(users.id, user.id));
  });

  console.log(`Importado: ${coIds.size} empresa(s), ${empIds.size} empleado(s), ${(data.runs ?? []).length} talón(es).`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
