"use client";

import { Line } from "@/components/ui/line";
import { intlLocale } from "@/lib/i18n";
import { useLocale, useT } from "@/lib/i18n/client";
import { niceDate } from "@/lib/payroll/dates";
import { fmtHM, money, r2 } from "@/lib/payroll/format";
import type { Stub } from "@/lib/payroll/types";

type StubLike = Omit<Stub, "ssCapped">;

/** Talón de pago en pantalla (vista previa al capturar y detalle en Checks). */
export function StubView({
  name,
  s,
  date,
  ytd,
  hourly,
  checkNo,
  period,
}: {
  name: string;
  s: StubLike;
  date: string;
  ytd: { gross: number; qualOT: number };
  hourly: boolean;
  checkNo?: number | null;
  period?: string;
}) {
  const t = useT().stub;
  const intl = intlLocale(useLocale());
  const unc = r2(s.uncSS + s.uncMed);
  return (
    <>
      <div className="stub-head">
        <strong>{name}</strong>
        <span>{date ? niceDate(date, intl) : ""}{checkNo ? t.check(checkNo) : ""}</span>
      </div>
      {period && <p className="hint" style={{ margin: "-6px 0 8px" }}>{t.payPeriod(period)}</p>}
      {!!s.regPay && <Line label={hourly ? t.hourly(fmtHM(s.regH)) : t.salary} value={money(s.regPay)} />}
      {!!s.tips && <Line label={s.tipOff ? t.cashTips : t.tipsOnCheck} value={money(s.tips)} />}
      {!!s.otPay && <Line label={t.overtime(fmtHM(s.otH))} value={money(s.otPay)} />}
      {!!s.extra && <Line label={t.bonus} value={money(s.extra)} />}
      <Line label={t.gross} value={money(s.gross)} total />
      <Line label={t.fed} value={"−" + money(s.fed)} />
      <Line label={t.ss} value={"−" + money(s.ss)} />
      <Line label={t.med} value={"−" + money(s.med)} />
      {!!s.addMed && <Line label={t.addMed} value={"−" + money(s.addMed)} />}
      <Line label={t.tnTax} value={money(0)} />
      {!!s.tipOff && <Line label={t.tipsOffset} value={"−" + money(s.tipOff)} />}
      <div className="net"><span>{t.net}</span><span className="num">{money(s.net)}</span></div>
      <div className="er">
        {(!!s.qualOT || !!ytd.qualOT) && <Line label={t.qualOT} value={t.qualOTytd(money(s.qualOT), money(ytd.qualOT))} />}
        <Line label={t.erSS} value={money(s.erSS)} />
        <Line label={t.erMed} value={money(s.erMed)} />
        <Line label={t.ytdGross} value={money(ytd.gross)} />
      </div>
      {!!unc && <p className="note">{t.uncollected(money(unc))}</p>}
      {!!s.noTaxTips && <p className="note">{t.noTaxTips(money(s.noTaxTips))}</p>}
      {!!s.fedShort && <p className="note">{t.fedShort(money(s.fedShort))}</p>}
      {!!s.short && <p className="note err">{t.minWage(money(s.short))}</p>}
    </>
  );
}
