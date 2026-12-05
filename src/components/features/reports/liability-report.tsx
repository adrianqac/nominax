"use client";

import { useState } from "react";
import { Empty, Line } from "@/components/ui/line";
import { saveFile } from "@/lib/download";
import { liabilityPdf } from "@/lib/pdf/reports";
import { checkDate, monthName, semiweeklyDue } from "@/lib/payroll/dates";
import { intlLocale } from "@/lib/i18n";
import { useLocale, useT } from "@/lib/i18n/client";
import { money, slug } from "@/lib/payroll/format";
import { liabilityData } from "@/lib/payroll/reports";
import type { Company, PayRun } from "@/lib/payroll/types";

export function LiabilityReport({ company, runs, year }: { company: Company; runs: PayRun[]; year: number }) {
  const [msg, setMsg] = useState<{ cls: string; text: string } | null>(null);
  const T = useT();
  const t = T.reports.liability;
  const intl = intlLocale(useLocale());
  const d = liabilityData(company, runs, year);
  const used = d.months.filter((m) => m.dep || m.futa || m.suta);
  if (!d.runs.length) return <Empty><p>{T.reports.none(company.name, year)}</p></Empty>;

  const print = async () => {
    setMsg({ cls: "hint", text: T.common.preparingPdf });
    const doc = await liabilityPdf(company, d, used, year);
    saveFile(`${slug(company.name || "payroll")}-${year}-tax-liability.pdf`, doc.output("blob"));
    setMsg({ cls: "hint ok", text: T.common.pdfSaved });
  };

  return (
    <>
      <div className="cards">
        {used.map((m) => (
          <div className="q" key={m.i}>
            <div className="q-head">
              <strong>{monthName(m.i, intl)} {year}</strong>
              <span>{d.sched === "monthly" ? t.due941(checkDate(m.due)) : t.semiweekly}</span>
            </div>
            <Line label={t.fed} value={money(m.fed)} />
            <Line label={t.ss} value={money(m.ss)} />
            <Line label={t.med} value={money(m.med)} />
            <Line label={t.dep} value={money(m.dep)} total />
            {d.sched === "semiweekly" &&
              Object.entries(m.byDate).map(([pd, amt]) => (
                <Line key={pd} label={<>&nbsp;&nbsp;{t.payday(checkDate(pd), checkDate(semiweeklyDue(pd)))}</>} value={money(amt)} />
              ))}
            <Line label={t.futa} value={money(m.futa)} />
            <Line label={t.suta(d.sutaRate)} value={money(m.suta)} />
            <Line label={t.monthTotal} value={money(m.dep + m.futa + m.suta)} total />
          </div>
        ))}
      </div>
      <h3>{t.quarterly}</h3>
      <div className="cards">
        {d.quarters.filter((q) => q.futa || q.suta || q.dep).map((q) => (
          <div className="q" key={q.q}>
            <div className="q-head"><strong>Q{q.q} {year}</strong><span>{t.due(checkDate(q.due))}</span></div>
            <Line label={t.q941} value={money(q.dep)} />
            <Line label={t.qSuta} value={money(q.suta)} />
            <Line label={t.qFuta} value={money(q.futa)} />
            <p className="hint">
              {q.futaDeposit
                ? t.futaDeposit(money(q.futaCum), checkDate(q.due))
                : t.futaCarry(money(q.futaCum))}
            </p>
          </div>
        ))}
      </div>
      <p className="hint">{t.hint}</p>
      <div className="actions"><button className="btn" type="button" onClick={print}>{t.print}</button></div>
      {msg && <p className={msg.cls} role="status">{msg.text}</p>}
    </>
  );
}
