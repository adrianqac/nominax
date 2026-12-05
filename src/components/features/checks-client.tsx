"use client";

import { useState, useTransition } from "react";
import { deletePayRun, markChecksPrinted } from "@/app/actions/payroll";
import { StubView } from "@/components/features/stub-view";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Empty } from "@/components/ui/line";
import { saveFile } from "@/lib/download";
import { drawCheck, newDoc } from "@/lib/pdf/checks";
import { niceDate, periodText, yearOf } from "@/lib/payroll/dates";
import { money } from "@/lib/payroll/format";
import { yearsWithRuns, ytdThrough } from "@/lib/payroll/reports";
import { TAX } from "@/lib/payroll/tax";
import type { Company, PayRun } from "@/lib/payroll/types";
import { intlLocale } from "@/lib/i18n";
import { useLocale, useT } from "@/lib/i18n/client";

type Msg = { cls: "hint" | "hint ok" | "hint err"; text: string };

export function ChecksClient({
  company,
  runs,
  addresses,
}: {
  company: Company;
  runs: PayRun[];
  addresses: Record<string, { addr1: string; addr2: string }>;
}) {
  const years = yearsWithRuns(runs, TAX.year);
  const [year, setYear] = useState(years[0]);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [pending, start] = useTransition();
  const T = useT();
  const t = T.checks;
  const intl = intlLocale(useLocale());

  const shown = runs.filter((r) => yearOf(r.date) === year).sort((a, b) => b.date.localeCompare(a.date));
  const unprinted = runs
    .filter((r) => !r.checkNo && r.net > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  async function printChecks(list: PayRun[]) {
    setMsg({ cls: "hint", text: T.common.preparingPdf });
    try {
      const doc = await newDoc();
      let next = company.nextCheck;
      const assigned = list.map((r) => ({ r, no: r.checkNo || next++ }));
      assigned.forEach(({ r, no }, i) => {
        if (i) doc.addPage();
        drawCheck(doc, { ...r, checkNo: no }, company, addresses[r.empId] ?? {}, runs);
      });
      const first = assigned[0].no;
      const last = assigned[assigned.length - 1].no;
      saveFile(`checks-${first}${last !== first ? "-" + last : ""}.pdf`, doc.output("blob"));
      start(async () => {
        await markChecksPrinted(company.id, assigned.filter(({ r }) => !r.checkNo).map(({ r, no }) => ({ runId: r.id, checkNo: no })));
        setMsg({ cls: "hint ok", text: t.printed });
      });
    } catch {
      setMsg({ cls: "hint err", text: T.errors.pdfFailed });
    }
  }

  return (
    <>
      <h2>{t.title}</h2>
      <div className="box">
        <strong>{t.ready(unprinted.length)}</strong>
        <p className="hint">{t.hint(company.nextCheck)}</p>
        <div className="actions">
          <button className="btn" type="button" disabled={!unprinted.length || pending} onClick={() => printChecks(unprinted)}>
            {t.printAll(unprinted.length)}
          </button>
        </div>
        {msg && <p className={msg.cls} role="status">{msg.text}</p>}
      </div>
      {years.length > 1 && (
        <div className="field">
          <label htmlFor="hYear">{T.common.year}</label>
          <select id="hYear" value={year} onChange={(e) => setYear(+e.target.value)}>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </div>
      )}
      {shown.length ? (
        <div className="list">
          {shown.map((r) => (
            <details className="run" key={r.id}>
              <summary>
                <div>
                  <strong>{r.name}</strong>
                  <span>
                    {niceDate(r.date, intl)}, {r.checkNo ? t.checkNo(r.checkNo) : t.notPrinted}
                    {r.periodStart && <><br />{t.period(periodText(r.periodStart, r.periodEnd))}</>}
                  </span>
                </div>
                <strong className="num">{money(r.net)}</strong>
              </summary>
              <div className="stub" style={{ marginTop: 14 }}>
                <StubView name={r.name} s={r} date={r.date} ytd={ytdThrough(runs, r)} hourly={r.payType === "hourly"}
                  checkNo={r.checkNo} period={periodText(r.periodStart, r.periodEnd)} />
              </div>
              <div className="actions">
                <button className="btn ghost small" type="button" disabled={pending} onClick={() => printChecks([r])}>
                  {r.checkNo ? t.reprint : t.print}
                </button>
                <ConfirmButton className="btn danger small" prompt={t.deleteConfirm} disabled={pending}
                  onConfirm={() => start(() => deletePayRun(r.id))}>
                  {t.delete}
                </ConfirmButton>
              </div>
            </details>
          ))}
        </div>
      ) : (
        <Empty><p>{t.none(year)}</p></Empty>
      )}
    </>
  );
}
