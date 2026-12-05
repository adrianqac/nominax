// PDFs de reportes: resumen por empleado y pasivo mensual de impuestos.
import { checkDate, periodText, semiweeklyDue, today } from "@/lib/payroll/dates";
import { amount as m, fmtHM } from "@/lib/payroll/format";
import type { EmpGroup, EmpTotals, LiabilityData, LiabilityMonth } from "@/lib/payroll/reports";
import type { Company, PayRun } from "@/lib/payroll/types";
import { newDoc } from "./checks";

export async function employeeSummaryPdf(
  c: Company,
  data: { groups: EmpGroup[]; total: EmpTotals },
  from: string,
  to: string,
  detail: boolean
) {
  const doc = await newDoc();
  const R = (t: unknown, x: number, y: number) => doc.text(String(t), x, y, { align: "right" });
  let y = 0.6;
  let page = 1;
  const footer = () => {
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(`${c.name}  |  Payroll summary ${checkDate(from)} - ${checkDate(to)}`, 0.6, 10.6);
    R(`Page ${page}`, 7.9, 10.6);
  };
  const ensure = (need: number) => {
    if (y + need > 10.3) {
      footer();
      doc.addPage();
      page++;
      y = 0.6;
    }
  };
  doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(c.name || "Payroll", 0.6, y); y += 0.28;
  doc.setFontSize(11); doc.text("Payroll summary by employee", 0.6, y); y += 0.22;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(`Pay dates ${checkDate(from)} - ${checkDate(to)}`, 0.6, y);
  R(`Printed ${checkDate(today())}`, 7.9, y); y += 0.12;
  doc.setLineWidth(0.01); doc.line(0.6, y, 7.9, y); y += 0.3;

  const block = (name: string, t: EmpTotals, list: PayRun[] | null) => {
    const earn: [string, string, number][] = [];
    if (t.regPay) earn.push(["Regular pay", t.regH ? fmtHM(t.regH) : "", t.regPay]);
    if (t.otPay) earn.push(["Overtime", fmtHM(t.otH), t.otPay]);
    if (t.tips) earn.push(["Tips", "", t.tips]);
    if (t.extra) earn.push(["Bonus/other", "", t.extra]);
    earn.push(["Gross pay", "", t.gross]);
    const ded: [string, number][] = [["Federal income tax", t.fed], ["Social Security", t.ss], ["Medicare", t.med + t.addMed]];
    if (t.tipOff) ded.push(["Cash tips (offset)", t.tipOff]);
    ded.push(["Total deductions", t.taxes + t.tipOff]);
    const rows = Math.max(earn.length, ded.length);
    ensure(0.55 + rows * 0.18 + 0.7);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(name, 0.6, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); R(`${t.count} paycheck${t.count === 1 ? "" : "s"}`, 7.9, y); y += 0.25;
    doc.setFont("helvetica", "bold"); doc.text("Earnings", 0.6, y); R("Hours", 2.6, y); R("Amount", 3.7, y);
    doc.text("Deductions", 4.3, y); R("Amount", 7.9, y); doc.setFont("helvetica", "normal");
    doc.setLineWidth(0.005); doc.line(0.6, y + 0.05, 7.9, y + 0.05); y += 0.22;
    for (let i = 0; i < rows; i++) {
      const e = earn[i];
      const d = ded[i];
      if (e) {
        if (e[0] === "Gross pay") doc.setFont("helvetica", "bold");
        doc.text(e[0], 0.6, y);
        if (e[1]) R(e[1], 2.6, y);
        R(m(e[2]), 3.7, y);
        doc.setFont("helvetica", "normal");
      }
      if (d) {
        if (d[0] === "Total deductions") doc.setFont("helvetica", "bold");
        doc.text(d[0], 4.3, y);
        R("-" + m(d[1]), 7.9, y);
        doc.setFont("helvetica", "normal");
      }
      y += 0.18;
    }
    doc.line(0.6, y - 0.08, 7.9, y - 0.08); y += 0.08;
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text("Net pay", 4.3, y); R(m(t.net), 7.9, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    doc.text(`Employer SS & Medicare: ${m(t.erSS + t.erMed)}`, 0.6, y); y += 0.18;
    const extras: string[] = [];
    if (t.qualOT) extras.push(`Qualified OT tracking: ${m(t.qualOT)}`);
    if (t.unc) extras.push(`Uncollected SS/Medicare on tips: ${m(t.unc)}`);
    if (extras.length) { doc.text(extras.join("     "), 0.6, y); y += 0.18; }
    if (list && list.length) {
      y += 0.08;
      ensure(0.5);
      const head = () => {
        doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
        doc.text("Pay date", 0.8, y); doc.text("Check", 1.75, y); doc.text("Pay period", 2.4, y);
        R("Gross", 5.6, y); R("Taxes", 6.6, y); R("Net", 7.9, y);
        doc.setFont("helvetica", "normal"); doc.line(0.8, y + 0.04, 7.9, y + 0.04); y += 0.18;
      };
      head();
      list.forEach((r) => {
        if (y + 0.18 > 10.3) { ensure(1); head(); }
        doc.text(checkDate(r.date), 0.8, y); doc.text(String(r.checkNo || "-"), 1.75, y);
        doc.text(r.periodStart ? periodText(r.periodStart, r.periodEnd) : "-", 2.4, y);
        R(m(r.gross), 5.6, y); R(m(r.fed + r.ss + r.med + r.addMed), 6.6, y); R(m(r.net), 7.9, y); y += 0.16;
      });
      doc.setFontSize(9);
    }
    y += 0.3;
  };
  data.groups.forEach((g) => block(g.name, g.t, detail ? g.list : null));
  if (data.groups.length > 1) block("All employees", data.total, null);
  footer();
  return doc;
}

export async function liabilityPdf(c: Company, d: LiabilityData, used: LiabilityMonth[], year: number) {
  const doc = await newDoc("landscape");
  const R = (t: unknown, x: number, y: number) => doc.text(String(t), x, y, { align: "right" });
  let y = 0.6;
  doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(c.name || "Payroll", 0.6, y); y += 0.28;
  doc.setFontSize(11); doc.text(`Monthly payroll tax liability, ${year}`, 0.6, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  R(`Deposit schedule: ${d.sched}. TN SUTA rate ${d.sutaRate}%. Printed ${checkDate(today())}`, 10.4, y); y += 0.35;
  const cols: [string, number, "l"?][] = [["Month", 0.6, "l"], ["Federal W/H", 2.6], ["Soc. Sec.", 3.8], ["Medicare", 4.9],
    ["941 deposit", 6.1], ["Due", 7.1], ["FUTA", 8.1], ["TN SUTA", 9.2], ["Month total", 10.4]];
  const row = (vals: string[]) => cols.forEach(([, x, a], i) => (a === "l" ? doc.text(vals[i], x, y) : R(vals[i], x, y)));
  doc.setFont("helvetica", "bold");
  row(cols.map((c) => c[0]));
  doc.setLineWidth(0.008); doc.line(0.6, y + 0.06, 10.4, y + 0.06); y += 0.26; doc.setFont("helvetica", "normal");
  const tot = { fed: 0, ss: 0, med: 0, dep: 0, futa: 0, suta: 0 };
  used.forEach((mo) => {
    row([mo.name, m(mo.fed), m(mo.ss), m(mo.med), m(mo.dep), d.sched === "monthly" ? checkDate(mo.due) : "Semiwkly",
      m(mo.futa), m(mo.suta), m(mo.dep + mo.futa + mo.suta)]);
    for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += mo[k];
    y += 0.22;
    if (d.sched === "semiweekly") {
      doc.setFontSize(8);
      Object.entries(mo.byDate).forEach(([pd, amt]) => {
        doc.text(`Payday ${checkDate(pd)}: ${m(amt)} due ${checkDate(semiweeklyDue(pd))}`, 0.9, y);
        y += 0.16;
      });
      doc.setFontSize(9);
    }
  });
  doc.line(0.6, y - 0.1, 10.4, y - 0.1); doc.setFont("helvetica", "bold");
  row(["Year total", m(tot.fed), m(tot.ss), m(tot.med), m(tot.dep), "", m(tot.futa), m(tot.suta), m(tot.dep + tot.futa + tot.suta)]);
  y += 0.45; doc.setFontSize(10); doc.text("Quarterly unemployment taxes", 0.6, y); y += 0.22;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  d.quarters.filter((q) => q.futa || q.suta || q.dep).forEach((q) => {
    doc.text(`Q${q.q}: Form 941 taxes ${m(q.dep)}. TN SUTA ${m(q.suta)} due ${checkDate(q.due)}. FUTA ${m(q.futa)}: ${q.futaDeposit
      ? `deposit ${m(q.futaCum)} by ${checkDate(q.due)}` : `carries forward (${m(q.futaCum)} owed so far)`}.`, 0.6, y);
    y += 0.2;
  });
  y += 0.15; doc.setFontSize(8);
  doc.text("Social Security and Medicare include employee and employer shares. Unemployment taxes use the first $7,000 of each employee's yearly wages. Due dates skip weekends, not holidays.", 0.6, y);
  return doc;
}
