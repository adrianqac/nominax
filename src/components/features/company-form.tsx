"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteCompany, saveCompany } from "@/app/actions/company";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { saveFile } from "@/lib/download";
import { drawCheck, newDoc } from "@/lib/pdf/checks";
import { addDays, today } from "@/lib/payroll/dates";
import { num } from "@/lib/payroll/format";
import type { Company, PayRun } from "@/lib/payroll/types";
import { errorText } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";

type Msg = { cls: string; text: string } | null;

export function CompanyForm({ company, canRemove, isNew }: { company: Company; canRemove: boolean; isNew: boolean }) {
  const router = useRouter();
  const T = useT();
  const t = T.company;
  const [c, setC] = useState({
    ...company,
    nextCheck: String(company.nextCheck),
    offX: String(company.offX),
    offY: String(company.offY),
    sutaRate: String(company.sutaRate),
  });
  const [msg, setMsg] = useState<Msg>(isNew ? { cls: "note ok", text: t.added } : null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof c, v: string) => setC((x) => ({ ...x, [k]: v }));

  const persist = async () => {
    const res = await saveCompany(c);
    if (!res.ok) setMsg({ cls: "hint err", text: errorText(T, res.error) });
    return res.ok;
  };

  const testPrint = () =>
    start(async () => {
      if (!(await persist())) return;
      const doc = await newDoc();
      const live: Company = { ...company, ...c, nextCheck: num(c.nextCheck), offX: num(c.offX), offY: num(c.offY), sutaRate: num(c.sutaRate), depositSchedule: c.depositSchedule };
      const sample: PayRun = {
        id: "test", companyId: company.id, empId: "__test", name: "Sample Payee", date: today(), payType: "hourly", freq: "biweekly",
        rate: 5, tipped: true, checkNo: live.nextCheck, periodStart: addDays(today(), -13), periodEnd: today(),
        regH: 30, otH: 2, regPay: 150, otPay: 15, extra: 0, tips: 420, tipOff: 420, cash: 165, gross: 585, fed: 21.4, ss: 36.27,
        med: 8.48, addMed: 0, net: 98.85, erSS: 36.27, erMed: 8.48, ssWages: 165, ssTips: 420, addMedWages: 0, uncSS: 0,
        uncMed: 0, fedShort: 0, qualOT: 5, noTaxTips: 0, short: 0,
      };
      drawCheck(doc, sample, live, { addr1: "123 Main St", addr2: "Nashville, TN 37201" }, []);
      saveFile("check-alignment-test.pdf", doc.output("blob"));
      setMsg({ cls: "hint ok", text: t.testSaved });
    });

  const input = (id: string, k: keyof typeof c, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input id={id} aria-label={label} value={c[k] as string} onChange={(e) => set(k, e.target.value)} {...props} />
  );

  return (
    <>
      <h2>{t.title}</h2>
      {msg?.cls.startsWith("note") && <p className={msg.cls} role="status">{msg.text}</p>}
      <div className="split">
        <section>
          <div className="field"><label htmlFor="cName">{t.name}</label>{input("cName", "name", t.name, { type: "text" })}</div>
          <div className="field"><label htmlFor="cA1">{t.addr1}</label>{input("cA1", "addr1", t.addr1, { type: "text" })}</div>
          <div className="field"><label htmlFor="cA2">{t.addr2}</label>{input("cA2", "addr2", t.addr2, { type: "text" })}</div>

          <h3>{t.deposits}</h3>
          <div className="field">
            <label htmlFor="cDep">{t.schedule}</label>
            <select id="cDep" value={c.depositSchedule} onChange={(e) => set("depositSchedule", e.target.value)}>
              <option value="monthly">{t.monthly}</option>
              <option value="semiweekly">{t.semiweekly}</option>
            </select>
            <p className="hint">{t.scheduleHint}</p>
          </div>
          <div className="field">
            <label htmlFor="cSuta">{t.suta}</label>
            {input("cSuta", "sutaRate", t.suta, { type: "number", inputMode: "decimal", min: "0", step: "0.01" })}
            <p className="hint">{t.sutaHint}</p>
          </div>

        </section>
        <section>
          <h3>{t.printing}</h3>
          <div className="field">
            <label htmlFor="cNext">{t.nextCheck}</label>
            {input("cNext", "nextCheck", t.nextCheck, { type: "number", inputMode: "numeric", min: "1", step: "1" })}
            <p className="hint">{t.nextCheckHint}</p>
          </div>
          <div className="row">
            <div className="field"><label htmlFor="cX">{t.moveRight}</label>{input("cX", "offX", t.moveRight, { type: "number", inputMode: "decimal", step: "0.01" })}</div>
            <div className="field"><label htmlFor="cY">{t.moveDown}</label>{input("cY", "offY", t.moveDown, { type: "number", inputMode: "decimal", step: "0.01" })}</div>
          </div>
          <p className="hint">{t.moveHint}</p>
          {msg && !msg.cls.startsWith("note") && <p className={msg.cls} role="status">{msg.text}</p>}
        </section>
      </div>
      <div className="actions">
        <button className="btn" type="button" disabled={pending}
          onClick={() => start(async () => { if (await persist()) setMsg({ cls: "hint ok", text: t.saved }); })}>
          {t.save}
        </button>
        <button className="btn ghost" type="button" disabled={pending} onClick={testPrint}>{t.test}</button>
        {canRemove && (
          <ConfirmButton prompt={t.removeConfirm} disabled={pending}
            onConfirm={() => start(async () => {
              const res = await deleteCompany(company.id);
              if (!res.ok) setMsg({ cls: "hint err", text: errorText(T, res.error) });
              else router.push("/run");
            })}>
            {t.remove}
          </ConfirmButton>
        )}
      </div>
      {canRemove && <p className="hint">{t.removeHint}</p>}
    </>
  );
}
