import "server-only";
import type { companies, employees, payRuns } from "@/db/schema";
import type { Company, Employee, PayRun } from "@/lib/payroll/types";

// Filas de la BD -> DTO que viajan al cliente (sin userId, timestamps, etc.).

export function toCompany(r: typeof companies.$inferSelect): Company {
  return {
    id: r.id,
    name: r.name,
    addr1: r.addr1,
    addr2: r.addr2,
    nextCheck: r.nextCheck,
    offX: r.offX,
    offY: r.offY,
    depositSchedule: r.depositSchedule,
    sutaRate: r.sutaRate,
  };
}

export function toEmployee(r: typeof employees.$inferSelect): Employee {
  return {
    id: r.id,
    companyId: r.companyId,
    name: r.name,
    addr1: r.addr1,
    addr2: r.addr2,
    payType: r.payType,
    rate: r.rate,
    freq: r.freq,
    status: r.status,
    step2: r.step2,
    w4credits: r.w4credits,
    w4a: r.w4a,
    w4b: r.w4b,
    w4c: r.w4c,
    exempt: r.exempt,
    tipped: r.tipped,
    tipsOnCheck: r.tipsOnCheck,
    noTaxTips: r.noTaxTips,
  };
}

export function toPayRun(r: typeof payRuns.$inferSelect): PayRun {
  return {
    id: r.id,
    companyId: r.companyId,
    empId: r.employeeId,
    name: r.employeeName,
    date: r.payDate,
    payType: r.payType,
    freq: r.freq,
    rate: r.rate,
    tipped: r.tipped,
    checkNo: r.checkNo,
    periodStart: r.periodStart,
    periodEnd: r.periodEnd,
    regH: r.regH, otH: r.otH, regPay: r.regPay, otPay: r.otPay, extra: r.extra, tips: r.tips, tipOff: r.tipOff,
    cash: r.cash, gross: r.gross, fed: r.fed, ss: r.ss, med: r.med, addMed: r.addMed, net: r.net,
    erSS: r.erSS, erMed: r.erMed, ssWages: r.ssWages, ssTips: r.ssTips, addMedWages: r.addMedWages,
    uncSS: r.uncSS, uncMed: r.uncMed, fedShort: r.fedShort, qualOT: r.qualOT, noTaxTips: r.noTaxTips, short: r.short,
  };
}
