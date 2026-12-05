// PDF de cheques para papel tipo "voucher" (cheque en el tercio superior,
// dos talones abajo), tamaño carta, en pulgadas. Solo corre en el navegador.
import type { jsPDF } from "jspdf";
import { checkDate, periodText } from "@/lib/payroll/dates";
import { amount as m, amountWords, fmtHM } from "@/lib/payroll/format";
import { ytdThrough } from "@/lib/payroll/reports";
import type { Company, PayRun } from "@/lib/payroll/types";

export async function newDoc(orientation: "portrait" | "landscape" = "portrait") {
  const { jsPDF } = await import("jspdf");
  return new jsPDF({ unit: "in", format: "letter", orientation });
}

interface Addr { addr1?: string; addr2?: string }

export function drawCheck(doc: jsPDF, r: PayRun, c: Company, empAddr: Addr, allRuns: PayRun[]) {
  const X = (x: number) => x + c.offX;
  const Y = (y: number) => y + c.offY;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(checkDate(r.date), X(7.0), Y(0.95));
  doc.text(r.name, X(0.95), Y(1.38));
  doc.text("**" + m(r.net), X(7.05), Y(1.38));
  let words = amountWords(r.net) + " ";
  doc.setFontSize(10);
  while (doc.getTextWidth(words + "*") < 7.2) words += "*";
  doc.text(words, X(0.45), Y(1.72));
  const lines = [r.name, empAddr.addr1, empAddr.addr2].filter(Boolean) as string[];
  lines.forEach((l, i) => doc.text(l, X(0.95), Y(2.05 + i * 0.17)));
  doc.text(r.periodStart ? "Pay period " + periodText(r.periodStart, r.periodEnd) : "Payroll " + checkDate(r.date), X(0.65), Y(2.95));
  drawStub(doc, 3.667, r, c, allRuns);
  drawStub(doc, 7.333, r, c, allRuns);
}

function drawStub(doc: jsPDF, y0: number, r: PayRun, c: Company, allRuns: PayRun[]) {
  const X = (x: number) => x + c.offX;
  const Y = (y: number) => y + y0 + c.offY;
  const ytd = ytdThrough(allRuns, r);
  const R = (t: string, x: number, y: number) => doc.text(t, X(x), Y(y), { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(c.name || "", X(0.5), Y(0.3));
  const nameW = doc.getTextWidth(c.name || "");
  doc.text(r.name, X(0.5), Y(0.5));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  if (c.addr1 || c.addr2) doc.text([c.addr1, c.addr2].filter(Boolean).join(", "), X(0.5 + nameW + 0.15), Y(0.3));
  R(`Pay date ${checkDate(r.date)}` + (r.checkNo ? `    Check #${r.checkNo}` : ""), 8.0, 0.3);
  if (r.periodStart) R(`Pay period ${periodText(r.periodStart, r.periodEnd)}`, 8.0, 0.5);
  const y = 0.82;
  const gap = 0.18;
  doc.setFont("helvetica", "bold");
  doc.text("Earnings", X(0.5), Y(y)); R("Hours", 2.3, y); R("Rate", 2.95, y); R("Current", 3.65, y); R("YTD", 4.35, y);
  doc.text("Taxes", X(4.8), Y(y)); R("Current", 7.2, y); R("YTD", 8.0, y);
  doc.setFont("helvetica", "normal");
  doc.setLineWidth(0.005);
  doc.line(X(0.5), Y(y + 0.06), X(8.0), Y(y + 0.06));
  const earn: [string, string, string, number, number][] = [];
  if (r.payType === "hourly") earn.push(["Hourly", fmtHM(r.regH), m(r.rate), r.regPay, ytd.regPay]);
  else earn.push(["Salary", "", "", r.regPay, ytd.regPay]);
  if (r.tips || ytd.tips) earn.push([r.tipOff || !r.tips ? "Reported cash tips" : "Tips (paid on check)", "", "", r.tips, ytd.tips]);
  if (r.otPay || ytd.otPay) earn.push(["Overtime", r.otH ? fmtHM(r.otH) : "", r.otH ? m(r.otPay / r.otH) : "", r.otPay, ytd.otPay]);
  if (r.extra || ytd.extra) earn.push(["Bonus/other", "", "", r.extra, ytd.extra]);
  earn.push(["Gross pay", "", "", r.gross, ytd.gross]);
  const taxes: [string, number, number][] = [["Federal income tax", r.fed, ytd.fed], ["Social Security", r.ss, ytd.ss], ["Medicare", r.med, ytd.med]];
  if (r.addMed || ytd.addMed) taxes.push(["Additional Medicare", r.addMed, ytd.addMed]);
  taxes.push(["Tennessee income tax", 0, 0]);
  taxes.push(["Total taxes", r.fed + r.ss + r.med + r.addMed, ytd.fed + ytd.ss + ytd.med + ytd.addMed]);
  earn.forEach((e, i) => {
    const yy = y + 0.24 + i * gap;
    if (e[0] === "Gross pay") doc.setFont("helvetica", "bold");
    doc.text(e[0], X(0.5), Y(yy));
    if (e[1]) R(e[1], 2.3, yy);
    if (e[2]) R(e[2], 2.95, yy);
    R(m(e[3]), 3.65, yy);
    R(m(e[4]), 4.35, yy);
    doc.setFont("helvetica", "normal");
  });
  taxes.forEach((t, i) => {
    const yy = y + 0.24 + i * gap;
    if (t[0] === "Total taxes") doc.setFont("helvetica", "bold");
    doc.text(t[0], X(4.8), Y(yy));
    R("-" + m(t[1]), 7.2, yy);
    R("-" + m(t[2]), 8.0, yy);
    doc.setFont("helvetica", "normal");
  });
  const ay = y + 0.24 + Math.max(earn.length, taxes.length) * gap + 0.08;
  doc.line(X(0.5), Y(ay - 0.1), X(8.0), Y(ay - 0.1));
  // Bloque izquierdo: ajustes y seguimiento
  let ly = ay + 0.06;
  if (r.tipOff || ytd.tipOff) {
    doc.text("Reported cash tips (offset)", X(0.5), Y(ly)); R("-" + m(r.tipOff), 3.65, ly); R("-" + m(ytd.tipOff), 4.35, ly);
    ly += gap;
  }
  if (r.qualOT || ytd.qualOT) {
    doc.text("Qualified OT tracking (non-taxable item)", X(0.5), Y(ly)); R(m(r.qualOT), 3.65, ly); R(m(ytd.qualOT), 4.35, ly);
  }
  // Bloque derecho: neto
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Net pay", X(4.8), Y(ay + 0.06)); R(m(r.net), 7.2, ay + 0.06); R(m(ytd.net), 8.0, ay + 0.06);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const unc = r.uncSS + r.uncMed;
  const uncY = ytd.uncSS + ytd.uncMed;
  if (unc || uncY) {
    doc.text("Uncollected SS/Medicare on tips", X(4.8), Y(ay + 0.06 + gap));
    R(m(unc), 7.2, ay + 0.06 + gap);
    R(m(uncY), 8.0, ay + 0.06 + gap);
  }
  doc.setFontSize(9);
}
