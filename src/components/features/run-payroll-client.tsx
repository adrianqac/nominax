"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { savePayroll } from "@/app/actions/payroll";
import { StubView } from "@/components/features/stub-view";
import { defaultPeriod, periodText, today, yearOf } from "@/lib/payroll/dates";
import { money } from "@/lib/payroll/format";
import { ytdFor } from "@/lib/payroll/reports";
import { MIN_WAGE, PERIODS, TAX, calcStub, otRateFor } from "@/lib/payroll/tax";
import { errorText } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import type { Company, Employee, PayRun } from "@/lib/payroll/types";

interface Form {
  empId: string; date: string; reg: string; ot: string; extra: string; tips: string; offset: boolean; pStart: string; pEnd: string;
}

function freshForm(emp: Employee, date: string, runs: PayRun[]): Form {
  const p = defaultPeriod(emp, date, runs);
  return { empId: emp.id, date, reg: "", ot: "", extra: "", tips: "", offset: !emp.tipsOnCheck, pStart: p.start, pEnd: p.end };
}

export function RunPayrollClient({ company, employees, runs }: { company: Company; employees: Employee[]; runs: PayRun[] }) {
  const [form, setForm] = useState<Form>(() => freshForm(employees[0], today(), runs));
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const T = useT();
  const t = T.run;

  const emp = employees.find((e) => e.id === form.empId) ?? employees[0];
  const hourly = emp.payType === "hourly";
  const set = (patch: Partial<Form>) => { setForm((f) => ({ ...f, ...patch })); setFlash(""); setError(""); };

  const ytd = useMemo(() => ytdFor(runs, emp.id, yearOf(form.date)), [runs, emp.id, form.date]);
  const s = calcStub(emp, form, ytd.gross, ytd.tips);
  const badPeriod = !form.pStart || !form.pEnd || form.pStart > form.pEnd;
  const wrongYear = yearOf(form.date) !== TAX.year;

  const save = () =>
    start(async () => {
      const res = await savePayroll({
        companyId: company.id,
        date: form.date,
        periodStart: form.pStart,
        periodEnd: form.pEnd,
        lines: [{ empId: emp.id, reg: form.reg, ot: form.ot, extra: form.extra, tips: form.tips, offset: form.offset }],
      });
      if (!res.ok) { setError(errorText(T, res.error)); return; }
      // El siguiente periodo se sugiere a partir del talón recién guardado.
      const next = defaultPeriod(emp, form.date, [...runs, { empId: emp.id, periodEnd: form.pEnd }]);
      setForm({ ...freshForm(emp, form.date, runs), pStart: next.start, pEnd: next.end });
      setFlash(t.saved(emp.name));
    });

  return (
    <>
      <h2>{t.title}</h2>
      <div className="split">
        <section>
          <div className="field">
            <label htmlFor="rEmp">{t.employee}</label>
            <select id="rEmp" value={emp.id} onChange={(e) => { const next = employees.find((x) => x.id === e.target.value)!; setForm(freshForm(next, form.date, runs)); setFlash(""); }}>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rDate">{T.common.payDate}</label>
            <input type="date" id="rDate" value={form.date} onChange={(e) => set({ date: e.target.value || today() })} />
          </div>
          <div className="row">
            <div className="field"><label htmlFor="rPS">{T.common.periodStart}</label><input type="date" id="rPS" value={form.pStart} onChange={(e) => set({ pStart: e.target.value })} /></div>
            <div className="field"><label htmlFor="rPE">{T.common.periodEnd}</label><input type="date" id="rPE" value={form.pEnd} onChange={(e) => set({ pEnd: e.target.value })} /></div>
          </div>
          {hourly ? (
            <>
              <div className="row">
                <div className="field"><label htmlFor="rReg">{t.regHours}</label><input type="text" id="rReg" value={form.reg} placeholder="0:00" autoComplete="off" onChange={(e) => set({ reg: e.target.value })} /></div>
                <div className="field"><label htmlFor="rOt">{t.otHours}</label><input type="text" id="rOt" value={form.ot} placeholder="0:00" autoComplete="off" onChange={(e) => set({ ot: e.target.value })} /></div>
              </div>
              <p className="hint" style={{ marginTop: -8, marginBottom: 14 }}>
                {t.hoursHint(money(emp.rate), money(otRateFor(emp)), emp.tipped && emp.rate < MIN_WAGE)}
              </p>
            </>
          ) : (
            <p className="hint" style={{ marginBottom: 14 }}>
              {t.salaryHint(money(emp.rate), T.labels.period[emp.freq].toLowerCase(), money(emp.rate / PERIODS[emp.freq]))}
            </p>
          )}
          <div className="field">
            <label htmlFor="rTips">{T.common.tips}</label>
            <input type="number" inputMode="decimal" min="0" step="0.01" id="rTips" value={form.tips} placeholder="0.00" onChange={(e) => set({ tips: e.target.value })} />
          </div>
          <label className="check"><input type="checkbox" checked={form.offset} onChange={(e) => set({ offset: e.target.checked })} /> {t.offset}</label>
          <p className="hint" style={{ margin: "-6px 0 14px" }}>
            {form.offset ? t.offsetOn : t.offsetOff}
          </p>
          <div className="field">
            <label htmlFor="rExtra">{t.bonus}</label>
            <input type="number" inputMode="decimal" min="0" step="0.01" id="rExtra" value={form.extra} placeholder="0.00" onChange={(e) => set({ extra: e.target.value })} />
          </div>

        </section>
        <aside className="sticky-col">
          {flash && <p className="note ok" role="status">{flash} <Link href="/checks" className="ok underline">{t.goChecks}</Link></p>}
          <div className="stub" aria-live="polite">
            <StubView
              name={emp.name}
              s={s}
              date={form.date}
              ytd={{ gross: ytd.gross + s.gross, qualOT: ytd.qualOT + s.qualOT }}
              hourly={hourly}
              period={badPeriod ? "" : periodText(form.pStart, form.pEnd)}
            />
            {badPeriod && <p className="note err">{T.errors.badPeriod}</p>}
            {s.ssCapped && <p className="note">{t.ssCapped}</p>}
            {wrongYear && <p className="note err">{t.wrongYear(TAX.year)}</p>}
          </div>
          {error && <p className="note err" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn block" type="button" disabled={pending || s.gross <= 0 || badPeriod} onClick={save}>
              {pending ? T.common.saving : t.save}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
