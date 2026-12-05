"use client";

import { useState } from "react";
import { TAX } from "@/lib/payroll/tax";
import { yearsWithRuns } from "@/lib/payroll/reports";
import type { Company, PayRun } from "@/lib/payroll/types";
import { SummaryReport } from "./summary-report";
import { EmployeeReport } from "./employee-report";
import { LiabilityReport } from "./liability-report";
import { useT } from "@/lib/i18n/client";

export type View = "monthly" | "quarterly" | "liability" | "w2" | "employee";
const VIEWS: View[] = ["monthly", "quarterly", "liability", "w2", "employee"];

export function ReportsClient({ company, runs, employees }: { company: Company; runs: PayRun[]; employees: { id: string; name: string }[] }) {
  const T = useT();
  const [view, setView] = useState<View>("quarterly");
  const years = yearsWithRuns(runs, TAX.year);
  const [year, setYear] = useState(years[0]);

  return (
    <>
      <h2>{T.reports.title(company.name)}</h2>
      {view !== "employee" && years.length > 1 && (
        <div className="field">
          <label htmlFor="rYear">{T.common.year}</label>
          <select id="rYear" value={year} onChange={(e) => setYear(+e.target.value)}>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </div>
      )}
      <div className="seg" role="group" aria-label={T.reports.viewLabel}>
        {VIEWS.map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{T.reports.views[v]}</button>
        ))}
      </div>
      {view === "employee" ? (
        <EmployeeReport company={company} runs={runs} employees={employees} />
      ) : view === "liability" ? (
        <LiabilityReport company={company} runs={runs} year={year} />
      ) : (
        <SummaryReport company={company} runs={runs} year={year} view={view} />
      )}
    </>
  );
}
