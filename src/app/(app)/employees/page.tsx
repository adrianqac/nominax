import Link from "next/link";
import { getWorkspace } from "@/lib/dal";
import { getDict } from "@/lib/i18n/server";
import { Empty } from "@/components/ui/line";
import { money } from "@/lib/payroll/format";

export default async function EmployeesPage() {
  const [{ company, employees }, T] = await Promise.all([getWorkspace(), getDict()]);
  const t = T.employees;
  return (
    <>
      <h2>{t.title(company.name)}</h2>
      {employees.length ? (
        <ul className="list">
          {employees.map((e) => (
            <li className="emp" key={e.id}>
              <div>
                <strong>{e.name}</strong>
                <span>
                  {money(e.rate)}{e.payType === "hourly" ? T.common.perHour : T.common.perYear}, {T.labels.period[e.freq].toLowerCase()}
                  {e.tipped ? t.tippedTag : ""}
                </span>
              </div>
              <Link className="btn ghost small" href={`/employees/${e.id}`}>{t.edit}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty><p>{t.none}</p></Empty>
      )}
      <div className="actions">
        <Link className="btn block" href="/employees/new">{t.add}</Link>
      </div>
    </>
  );
}
