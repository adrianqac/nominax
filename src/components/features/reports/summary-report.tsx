"use client";

import { useState } from "react";
import { Empty, Line } from "@/components/ui/line";
import { saveFile } from "@/lib/download";
import { MONTHS, monthName, monthOf, yearOf } from "@/lib/payroll/dates";
import { intlLocale, type Dictionary } from "@/lib/i18n";
import { useLocale, useT } from "@/lib/i18n/client";
import { money, r2, slug } from "@/lib/payroll/format";
import { form941, sumRuns, type RunTotals } from "@/lib/payroll/reports";
import type { Company, PayRun } from "@/lib/payroll/types";

/**
 * Vistas Monthly, Quarterly (Form 941) y W-2 totals, más la descarga CSV del
 * año. El CSV se deja en inglés a propósito: es para software contable y
 * columnas fijas.
 */
export function SummaryReport({ company, runs: all, year, view }: { company: Company; runs: PayRun[]; year: number; view: "monthly" | "quarterly" | "w2" }) {
  const [csvMsg, setCsvMsg] = useState("");
  const T = useT();
  const intl = intlLocale(useLocale());
  const runs = all.filter((r) => yearOf(r.date) === year);
  if (!runs.length) return <Empty><p>{T.reports.none(company.name, year)}</p></Empty>;

  const monthly = MONTHS.map((name, i) => ({ name, label: monthName(i, intl), t: sumRuns(runs.filter((r) => monthOf(r.date) === i + 1)) }));
  const quarters = [1, 2, 3, 4].map((q) => ({ q, t: sumRuns(runs.filter((r) => Math.ceil(monthOf(r.date) / 3) === q)), months: MONTHS.slice((q - 1) * 3, q * 3).map((_, j) => monthName((q - 1) * 3 + j, intl)) }));
  const yr = sumRuns(runs);
  const byEmp: Record<string, { name: string; list: PayRun[] }> = {};
  runs.forEach((r) => (byEmp[r.empId] ??= { name: r.name, list: [] }).list.push(r));

  const downloadCsv = () => {
    const head = "Period,Gross incl tips,Tips,Federal withheld,Employee Soc Sec,Employer Soc Sec,Employee Medicare,Employer Medicare,Additional Medicare,Uncollected SS on tips,Uncollected Medicare on tips,Taxes to deposit,Net pay,Qualified OT";
    const line = (p: string, t: RunTotals) =>
      [`"${p.replace(/"/g, '""')}"`, ...[t.gross, t.tips, t.fed, t.eeSS, t.erSS, t.eeMed, t.erMed, t.addMed, t.uncSS, t.uncMed, t.taxes, t.net, t.qualOT].map((v) => r2(v).toFixed(2))].join(",");
    const rows = [
      head,
      ...monthly.filter((m) => m.t.count).map((m) => line(`${m.name} ${year}`, m.t)),
      ...quarters.filter((q) => q.t.count).map((q) => line(`Q${q.q} ${year}`, q.t)),
      line(`${year} total`, yr),
      ...Object.values(byEmp).map((e) => line(`${e.name} ${year}`, sumRuns(e.list))),
    ];
    saveFile(`${slug(company.name || "payroll")}-${year}-summary.csv`, rows.join("\n"));
    setCsvMsg(T.reports.saved);
  };

  return (
    <>
      {view === "monthly" && <Monthly T={T} monthly={monthly} yr={yr} year={year} />}
      {view === "quarterly" && <Quarterly T={T} quarters={quarters} monthly={monthly} year={year} />}
      {view === "w2" && <W2 T={T} byEmp={byEmp} year={year} />}
      <div className="actions"><button className="btn ghost" type="button" onClick={downloadCsv}>{T.reports.csv(year)}</button></div>
      {csvMsg && <p className="hint ok" role="status">{csvMsg}</p>}
    </>
  );
}

function Monthly({ T, monthly, yr, year }: { T: Dictionary; monthly: { label: string; t: RunTotals }[]; yr: RunTotals; year: number }) {
  const t = T.reports.monthly;
  const row = (label: string, t: RunTotals, cls = "") => (
    <tr className={cls} key={label}>
      <td>{label}</td>
      {[t.gross, t.tips, t.fed, t.eeSS + t.erSS, t.eeMed + t.erMed + t.addMed, t.taxes, t.net, t.qualOT].map((v, i) => <td className="num" key={i}>{money(v)}</td>)}
    </tr>
  );
  return (
    <>
      <div className="scroll">
        <table>
          <thead><tr>{t.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {monthly.filter((m) => m.t.count).map((m) => row(m.label, m.t))}
            {row(t.total(year), yr, "sum")}
          </tbody>
        </table>
      </div>
      <p className="hint">{t.hint}</p>
    </>
  );
}

function Quarterly({ T, quarters, monthly, year }: { T: Dictionary; quarters: { q: number; t: RunTotals; months: string[] }[]; monthly: { t: RunTotals }[]; year: number }) {
  const L = T.reports.quarterly;
  const sign = (v: number) => (v < 0 ? "−" : "") + money(Math.abs(v));
  return (
    <>
      <div className="cards">
        {quarters.map(({ q, t, months }) => {
          const head = <div className="q-head"><strong>Q{q} {year}</strong><span>{months[0]}–{months[2]}</span></div>;
          if (!t.count) return <div className="q" key={q}>{head}<p className="hint" style={{ margin: 0 }}>{L.noPayroll}</p></div>;
          const f = form941(t);
          return (
            <div className="q" key={q}>
              {head}
              <Line label={L.empsPaid} value={t.emps.size} />
              <Line label={L.l2} value={money(t.gross)} />
              <Line label={L.l3} value={money(t.fed)} />
              <Line label={L.l5a(money(t.ssWages))} value={money(f.l5a)} />
              {!!t.ssTips && <Line label={L.l5b(money(t.ssTips))} value={money(f.l5b)} />}
              <Line label={L.l5c(money(t.gross))} value={money(f.l5c)} />
              {!!t.addMedWages && <Line label={L.l5d(money(t.addMedWages))} value={money(f.l5d)} />}
              <Line label={L.l6} value={money(f.l6)} total />
              {!!f.l7 && <Line label={L.l7} value={sign(f.l7)} />}
              {!!f.l9 && <Line label={L.l9} value={sign(f.l9)} />}
              <Line label={L.l10} value={money(f.l10)} total />
              <Line label={L.net} value={money(t.net)} />
              <p className="hint">{L.byMonth(months.map((m, i) => `${m.slice(0, 3)} ${money(monthly[(q - 1) * 3 + i].t.taxes)}`).join(", "))}</p>
            </div>
          );
        })}
      </div>
      <p className="hint">{L.hint}</p>
    </>
  );
}

function W2({ T, byEmp, year }: { T: Dictionary; byEmp: Record<string, { name: string; list: PayRun[] }>; year: number }) {
  return (
    <>
      <div className="scroll">
        <table>
          <thead><tr>{T.reports.w2.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {Object.entries(byEmp).sort(([, a], [, b]) => a.name.localeCompare(b.name)).map(([id, e]) => {
              const t = sumRuns(e.list);
              return (
                <tr key={id}>
                  <td>{e.name}</td>
                  {[t.gross, t.fed, t.ssWages, t.eeSS, t.gross, t.eeMed + t.addMed, t.ssTips, t.uncSS, t.uncMed, t.qualOT].map((v, i) => <td className="num" key={i}>{money(v)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="hint">{T.reports.w2.hint(year)}</p>
    </>
  );
}
