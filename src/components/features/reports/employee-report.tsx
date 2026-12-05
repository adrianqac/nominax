"use client";

import { useState } from "react";
import { Empty, Line } from "@/components/ui/line";
import { saveFile } from "@/lib/download";
import { employeeSummaryPdf } from "@/lib/pdf/reports";
import { PRESETS, checkDate, periodText, presetRange, type Preset } from "@/lib/payroll/dates";
import { fmtHM, money, slug } from "@/lib/payroll/format";
import { empAgg, empReportData, type EmpTotals } from "@/lib/payroll/reports";
import type { Company, PayRun } from "@/lib/payroll/types";
import type { Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";

export function EmployeeReport({ company, runs, employees }: { company: Company; runs: PayRun[]; employees: { id: string; name: string }[] }) {
  const T = useT();
  const t = T.reports.employee;
  const [preset, setPreset] = useState<Preset>("this-month");
  const [[from, to], setRange] = useState<[string, string]>(() => presetRange("this-month"));
  const [empId, setEmpId] = useState("all");
  const [detail, setDetail] = useState(true);
  const [msg, setMsg] = useState<{ cls: string; text: string } | null>(null);

  // Empleados con talones (aunque ya estén archivados) + los activos.
  const known = new Map(runs.map((r) => [r.empId, r.name]));
  employees.forEach((e) => { if (!known.has(e.id)) known.set(e.id, e.name); });
  const options = [...known.entries()].sort((a, b) => a[1].localeCompare(b[1]));

  const bad = !from || !to || from > to;
  const data = bad ? { runs: [], groups: [], total: empAgg([]) } : empReportData(runs, from, to, empId);

  const print = async () => {
    setMsg({ cls: "hint", text: T.common.preparingPdf });
    const doc = await employeeSummaryPdf(company, data, from, to, detail);
    const who = empId === "all" ? "all-employees" : slug(data.groups[0]?.name ?? "employee");
    saveFile(`payroll-summary-${who}-${from}-to-${to}.pdf`, doc.output("blob"));
    setMsg({ cls: "hint ok", text: T.common.pdfSaved });
  };

  return (
    <>
      <div className="field">
        <label htmlFor="eEmp">{t.employee}</label>
        <select id="eEmp" value={empId} onChange={(e) => setEmpId(e.target.value)}>
          <option value="all">{t.all}</option>
          {options.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ePre">{t.range}</label>
        <select id="ePre" value={preset} onChange={(e) => { const p = e.target.value as Preset; setPreset(p); if (p !== "custom") setRange(presetRange(p)); }}>
          {PRESETS.map((k) => <option key={k} value={k}>{t.presets[k]}</option>)}
        </select>
      </div>
      <div className="row">
        <div className="field"><label htmlFor="eFrom">{t.from}</label><input type="date" id="eFrom" value={from} onChange={(e) => { setRange([e.target.value, to]); setPreset("custom"); }} /></div>
        <div className="field"><label htmlFor="eTo">{t.to}</label><input type="date" id="eTo" value={to} onChange={(e) => { setRange([from, e.target.value]); setPreset("custom"); }} /></div>
      </div>
      <label className="check"><input type="checkbox" checked={detail} onChange={(e) => setDetail(e.target.checked)} /> {t.detail}</label>
      {bad ? (
        <p className="note err">{t.badRange}</p>
      ) : !data.runs.length ? (
        <Empty><p>{t.none(checkDate(from), checkDate(to))}</p></Empty>
      ) : (
        <>
          <div className="cards">
            {data.groups.map((g) => <EmpCard T={T} key={g.empId} name={g.name} t={g.t} list={detail ? g.list : null} />)}
          </div>
          {data.groups.length > 1 && <EmpCard T={T} name={t.all} t={data.total} list={null} />}
          <div className="actions"><button className="btn" type="button" onClick={print}>{t.print}</button></div>
          {msg && <p className={msg.cls} role="status">{msg.text}</p>}
        </>
      )}
    </>
  );
}

function EmpCard({ T, name, t, list }: { T: Dictionary; name: string; t: EmpTotals; list: PayRun[] | null }) {
  const s = T.stub;
  const e = T.reports.employee;
  return (
    <div className="q">
      <div className="q-head"><strong>{name}</strong><span>{e.paychecks(t.count)}</span></div>
      {!!t.regPay && <Line label={t.regH ? e.regPayH(fmtHM(t.regH)) : e.regPay} value={money(t.regPay)} />}
      {!!t.otPay && <Line label={s.overtime(fmtHM(t.otH))} value={money(t.otPay)} />}
      {!!t.tips && <Line label={T.common.tips} value={money(t.tips)} />}
      {!!t.extra && <Line label={s.bonus} value={money(t.extra)} />}
      <Line label={s.gross} value={money(t.gross)} total />
      <Line label={s.fed} value={"−" + money(t.fed)} />
      <Line label={s.ss} value={"−" + money(t.ss)} />
      <Line label={s.med} value={"−" + money(t.med + t.addMed)} />
      {!!t.tipOff && <Line label={s.tipsOffset} value={"−" + money(t.tipOff)} />}
      <Line label={s.net} value={money(t.net)} total />
      <Line label={e.erShare} value={money(t.erSS + t.erMed)} />
      {!!t.qualOT && <Line label={s.qualOT} value={money(t.qualOT)} />}
      {!!t.unc && <Line label={e.unc} value={money(t.unc)} />}
      {list && list.length > 0 && (
        <div className="scroll" style={{ marginTop: 10 }}>
          <table style={{ minWidth: 440 }}>
            <thead><tr>{e.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td>{checkDate(r.date)}</td><td>{r.checkNo || "—"}</td><td>{r.periodStart ? periodText(r.periodStart, r.periodEnd) : "—"}</td>
                  <td className="num">{money(r.gross)}</td><td className="num">{money(r.fed + r.ss + r.med + r.addMed)}</td><td className="num">{money(r.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
