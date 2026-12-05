"use client";

import { useState, useTransition } from "react";
import { savePayroll } from "@/app/actions/payroll";
import { Line } from "@/components/ui/line";
import { defaultPeriod, today, yearOf } from "@/lib/payroll/dates";
import { money, num } from "@/lib/payroll/format";
import { ytdFor } from "@/lib/payroll/reports";
import { PERIODS, calcStub } from "@/lib/payroll/tax";
import type { Company, Employee, PayRun } from "@/lib/payroll/types";
import { errorText } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";

interface Row { on: boolean; rate: string; reg: string; ot: string; tips: string; extra: string; offset: boolean }

const blankRow = (e: Employee): Row => ({ on: true, rate: String(e.rate), reg: "", ot: "", tips: "", extra: "", offset: !e.tipsOnCheck });

export function BatchPayrollClient({ company, employees, runs }: { company: Company; employees: Employee[]; runs: PayRun[] }) {
  const [date, setDate] = useState(today);
  const [period, setPeriod] = useState(() => defaultPeriod(employees[0], today(), runs));
  const [rows, setRows] = useState<Record<string, Row>>(() => Object.fromEntries(employees.map((e) => [e.id, blankRow(e)])));
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const T = useT();
  const t = T.batch;

  const rowOf = (e: Employee) => rows[e.id] ?? blankRow(e);
  const setRow = (id: string, patch: Partial<Row>) => {
    setRows((r) => ({ ...r, [id]: { ...(r[id] ?? blankRow(employees.find((e) => e.id === id)!)), ...patch } }));
    setFlash("");
  };

  const calc = employees.map((base) => {
    const r = rowOf(base);
    const rate = base.payType === "hourly" && r.rate.trim() !== "" ? num(r.rate) : base.rate;
    const e = { ...base, rate };
    const ytd = ytdFor(runs, e.id, yearOf(date));
    return { e, base, r, s: calcStub(e, r, ytd.gross, ytd.tips) };
  });
  const bad = !period.start || !period.end || period.start > period.end;
  const counted = calc.filter((x) => x.r.on && x.s.gross > 0);
  const b = t;
  const tot = counted.reduce(
    (a, { s }) => ({ gross: a.gross + s.gross, tips: a.tips + s.tips, taxes: a.taxes + s.fed + s.ss + s.med + s.addMed, net: a.net + s.net, er: a.er + s.erSS + s.erMed }),
    { gross: 0, tips: 0, taxes: 0, net: 0, er: 0 }
  );
  const n = counted.length;

  const save = () =>
    start(async () => {
      setError("");
      const res = await savePayroll({
        companyId: company.id,
        date,
        periodStart: period.start,
        periodEnd: period.end,
        lines: counted.map(({ e, r }) => ({ empId: e.id, reg: r.reg, ot: r.ot, extra: r.extra, tips: r.tips, offset: r.offset, rate: r.rate })),
      });
      if (!res.ok) { setError(errorText(T, res.error)); return; }
      setFlash(t.saved(res.count));
      setRows(Object.fromEntries(employees.map((e) => [e.id, blankRow(e)])));
      setPeriod(defaultPeriod(employees[0], date, [...runs, { empId: employees[0].id, periodEnd: period.end }]));
      window.scrollTo(0, 0);
    });

  const field = (id: string, value: string, ph: string, label: string, onChange: (v: string) => void, hrs = false) => (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={hrs ? "text" : "number"}
        {...(hrs ? { autoComplete: "off" } : { inputMode: "decimal" as const, min: "0", step: "0.01" })}
        value={value}
        placeholder={ph}
        onChange={(ev) => onChange(ev.target.value)}
      />
    </div>
  );

  return (
    <>
      <h2>{t.title}</h2>
      <p className="hint" style={{ margin: "-6px 0 14px" }}>{t.intro}</p>
      {flash && <p className="note ok" role="status">{flash}</p>}
      <div className="split side">
        <section>
          <div className="field"><label htmlFor="bDate">{T.common.payDate}</label><input type="date" id="bDate" value={date} onChange={(e) => setDate(e.target.value || today())} /></div>
          <div className="row">
            <div className="field"><label htmlFor="bPS">{T.common.periodStart}</label><input type="date" id="bPS" value={period.start} onChange={(e) => setPeriod((p) => ({ ...p, start: e.target.value }))} /></div>
            <div className="field"><label htmlFor="bPE">{T.common.periodEnd}</label><input type="date" id="bPE" value={period.end} onChange={(e) => setPeriod((p) => ({ ...p, end: e.target.value }))} /></div>
          </div>
          <div className="list">
            {calc.map(({ e, base, r, s }) => {
              const hourly = e.payType === "hourly";
              const taxes = s.fed + s.ss + s.med + s.addMed;
              return (
                <div className="q" key={e.id} style={{ opacity: r.on ? 1 : 0.55 }}>
                  <div className="q-head">
                    <label className="check" style={{ margin: 0 }}>
                      <input type="checkbox" checked={r.on} onChange={(ev) => setRow(e.id, { on: ev.target.checked })} /> <strong>{e.name}</strong>
                    </label>
                    <span>{hourly ? t.usual(money(base.rate)) : t.salary(money(base.rate / PERIODS[e.freq]))}</span>
                  </div>
                  <div className="bgrid">
                    {hourly && (
                      <>
                        {field(`b-rate-${e.id}`, r.rate, base.rate.toFixed(2), t.rate, (v) => setRow(e.id, { rate: v }))}
                        {field(`b-reg-${e.id}`, r.reg, "0:00", t.reg, (v) => setRow(e.id, { reg: v }), true)}
                        {field(`b-ot-${e.id}`, r.ot, "0:00", t.ot, (v) => setRow(e.id, { ot: v }), true)}
                      </>
                    )}
                    {field(`b-tips-${e.id}`, r.tips, "0.00", T.common.tips, (v) => setRow(e.id, { tips: v }))}
                    {field(`b-extra-${e.id}`, r.extra, "0.00", t.bonus, (v) => setRow(e.id, { extra: v }))}
                  </div>
                  <label className="check" style={{ margin: "8px 0 0" }}>
                    <input type="checkbox" checked={r.offset} onChange={(ev) => setRow(e.id, { offset: ev.target.checked })} /> {t.offset}
                  </label>
                  <p className="hint num" style={{ margin: "6px 0 0" }}>
                    {!r.on ? t.skipped : s.gross > 0 ? (
                      <>
                        {t.preview(money(s.gross), money(taxes), money(s.net))}
                        {e.rate !== base.rate && <span>{t.atRate(money(e.rate))}</span>}
                        {!!s.short && <span className="err">{t.underMin(money(s.short))}</span>}
                        {!!(s.uncSS + s.uncMed) && <span>{t.uncTip(money(s.uncSS + s.uncMed))}</span>}
                      </>
                    ) : t.nothing}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
        <aside className="sticky-col">
          <div className="box">
            <strong>{t.ready(n)}</strong>
            <Line label={b.gross} value={money(tot.gross)} />
            {!!tot.tips && <Line label={b.tipsIncluded} value={money(tot.tips)} />}
            <Line label={b.withheld} value={money(tot.taxes)} />
            <Line label={b.net} value={money(tot.net)} total />
            <Line label={b.erShare} value={money(tot.er)} />
            {bad && <p className="note err">{T.errors.badPeriod}</p>}
          </div>
          {error && <p className="note err" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn block" type="button" disabled={!n || bad || pending} onClick={save}>
              {pending ? T.common.saving : t.save(n)}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
