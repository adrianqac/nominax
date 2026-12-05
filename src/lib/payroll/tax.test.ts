import { describe, expect, it } from "vitest";
import { calcStub, fedWithholding } from "./tax";
import { amountWords, fmtHM, parseHours } from "./format";
import { defaultPeriod, semiweeklyDue } from "./dates";
import type { Employee } from "./types";

const base: Employee = {
  id: "e1", companyId: "c1", name: "Test", addr1: "", addr2: "", payType: "hourly", rate: 20, freq: "biweekly",
  status: "single", step2: false, w4credits: 0, w4a: 0, w4b: 0, w4c: 0, exempt: false, tipped: false, tipsOnCheck: false,
  noTaxTips: false,
};

describe("calcStub", () => {
  it("hourly with overtime: gross, FICA and net add up", () => {
    const s = calcStub(base, { reg: "80", ot: "5:30" }, 0);
    expect(s.regPay).toBe(1600);
    expect(s.otPay).toBe(165); // 5.5 h × $30
    expect(s.gross).toBe(1765);
    expect(s.ss).toBe(109.43);
    expect(s.med).toBe(25.59);
    expect(s.net).toBeCloseTo(s.gross - s.fed - s.ss - s.med, 2);
    expect(s.qualOT).toBe(55); // prima de overtime: 5.5 × $10
  });

  it("tip credit: overtime on full minimum wage and shortfall warning", () => {
    const emp = { ...base, rate: 2.13, tipped: true };
    const s = calcStub(emp, { reg: "40", ot: "2", tips: "0" }, 0);
    expect(s.otPay).toBe(r(2 * (2.13 + 3.625)));
    expect(s.short).toBeGreaterThan(0);
  });

  it("offset tips are taxed but not paid on the check", () => {
    const s = calcStub(base, { reg: "10", tips: "100", offset: true }, 0);
    expect(s.cash).toBe(200);
    expect(s.gross).toBe(300);
    expect(s.tipOff).toBe(100);
  });

  it("stops Social Security at the wage base", () => {
    const s = calcStub({ ...base, payType: "salary", rate: 260000 }, {}, 184000);
    expect(s.ssWages).toBe(500);
    expect(s.ssCapped).toBe(true);
  });

  it("exempt employees have no federal withholding", () => {
    expect(fedWithholding({ ...base, exempt: true }, 5000)).toBe(0);
  });
});

describe("helpers", () => {
  it("parses and formats hours", () => {
    expect(parseHours("14:30")).toBe(14.5);
    expect(fmtHM(14.5)).toBe("14:30");
  });
  it("writes check amounts in words", () => {
    expect(amountWords(1234.56)).toBe("One thousand two hundred thirty-four and 56/100");
  });
  it("suggests the period after the last saved one", () => {
    expect(defaultPeriod(base, "2026-03-20", [{ empId: "e1", periodEnd: "2026-03-14" }])).toEqual({ start: "2026-03-15", end: "2026-03-28" });
  });
  it("semiweekly deposit: Friday payday is due next Wednesday", () => {
    expect(semiweeklyDue("2026-10-16")).toBe("2026-10-21");
  });
});

function r(x: number) {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}
