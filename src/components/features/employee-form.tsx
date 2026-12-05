"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeEmployee, saveEmployee } from "@/app/actions/employees";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { errorText } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import type { Employee } from "@/lib/payroll/types";

type Draft = Omit<Employee, "id" | "companyId" | "rate" | "w4credits" | "w4a" | "w4b" | "w4c"> & {
  rate: string; w4credits: string; w4a: string; w4b: string; w4c: string;
};

const str = (n: number) => (n ? String(n) : "");

function toDraft(e?: Employee): Draft {
  if (!e) {
    return { name: "", addr1: "", addr2: "", payType: "hourly", rate: "", freq: "biweekly", status: "single", step2: false,
      w4credits: "", w4a: "", w4b: "", w4c: "", exempt: false, tipped: false, tipsOnCheck: false, noTaxTips: false };
  }
  return { ...e, rate: str(e.rate), w4credits: str(e.w4credits), w4a: str(e.w4a), w4b: str(e.w4b), w4c: str(e.w4c) };
}

export function EmployeeForm({ employee }: { employee?: Employee }) {
  const router = useRouter();
  const isNew = !employee;
  const [d, setD] = useState<Draft>(() => toDraft(employee));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const T = useT();
  const t = T.employees;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const text = (id: string, k: "name" | "addr1" | "addr2", label: string) => (
    <div className="field"><label htmlFor={id}>{label}</label><input type="text" id={id} value={d[k]} autoComplete="off" onChange={(e) => set(k, e.target.value)} /></div>
  );
  const number = (id: string, k: "rate" | "w4credits" | "w4a" | "w4b" | "w4c", label: React.ReactNode, step = "1", ph = "0") => (
    <div className="field"><label htmlFor={id}>{label}</label><input type="number" inputMode="decimal" min="0" step={step} id={id} value={d[k]} placeholder={ph} onChange={(e) => set(k, e.target.value)} /></div>
  );
  const box = (k: "step2" | "exempt" | "tipped" | "tipsOnCheck" | "noTaxTips", label: string) => (
    <label className="check"><input type="checkbox" checked={d[k]} onChange={(e) => set(k, e.target.checked)} /> {label}</label>
  );

  const save = () =>
    start(async () => {
      const res = await saveEmployee({ ...d, id: employee?.id, w4credits: d.w4credits || 0, w4a: d.w4a || 0, w4b: d.w4b || 0, w4c: d.w4c || 0 });
      if (!res.ok) { setError(errorText(T, res.error)); return; }
      router.push("/employees");
    });

  return (
    <>
      <h2>{isNew ? t.add : t.editTitle}</h2>
      <div className="split">
        <section>
          {text("fName", "name", t.name)}
          {text("fA1", "addr1", t.addr1)}
          {text("fA2", "addr2", t.addr2)}
          <div className="row">
            <div className="field">
              <label htmlFor="fType">{t.payType}</label>
              <select id="fType" value={d.payType} onChange={(e) => set("payType", e.target.value as Draft["payType"])}>
                <option value="hourly">{t.hourly}</option>
                <option value="salary">{t.salary}</option>
              </select>
            </div>
            {number("fRate", "rate", d.payType === "hourly" ? t.hourlyRate : t.annualSalary, "0.01", "")}
          </div>
          <div className="field">
            <label htmlFor="fFreq">{t.freq}</label>
            <select id="fFreq" value={d.freq} onChange={(e) => set("freq", e.target.value as Draft["freq"])}>
              {Object.entries(T.labels.period).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {box("tipped", t.tipped)}
          {box("tipsOnCheck", t.tipsOnCheck)}
          <p className="hint" style={{ margin: "-6px 0 14px" }}>
            {t.tipsHint}
          </p>

        </section>
        <section>
          <h3>{t.w4}</h3>
          <div className="field">
            <label htmlFor="fStatus">{t.status}</label>
            <select id="fStatus" value={d.status} onChange={(e) => set("status", e.target.value as Draft["status"])}>
              {Object.entries(T.labels.status).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {box("step2", t.step2)}
          {number("fCredits", "w4credits", t.credits)}
          <div className="row">
            {number("f4a", "w4a", t.w4a)}
            {number("f4b", "w4b", t.w4b)}
          </div>
          {number("f4c", "w4c", t.w4c, "0.01", "0.00")}
          {box("exempt", t.exempt)}
          {box("noTaxTips", t.noTaxTips)}
          <p className="hint" style={{ margin: "-6px 0 14px" }}>
            {t.noTaxTipsHint}
          </p>
          <p className="hint">{t.noW4}</p>
        </section>
      </div>
      {error && <p className="hint err" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn" type="button" disabled={pending} onClick={save}>{isNew ? t.add : t.saveChanges}</button>
        <button className="btn ghost" type="button" onClick={() => router.push("/employees")}>{T.common.cancel}</button>
        {!isNew && (
          <ConfirmButton
            prompt={t.removeConfirm}
            disabled={pending}
            onConfirm={() => start(async () => { await removeEmployee(employee.id); router.push("/employees"); })}
          >
            {t.remove}
          </ConfirmButton>
        )}
      </div>
    </>
  );
}
