import { getWorkspace } from "@/lib/dal";
import { getDict } from "@/lib/i18n/server";
import { RunPayrollClient } from "@/components/features/run-payroll-client";
import { NoEmployees } from "@/components/features/no-employees";

export default async function RunPage() {
  const [{ company, employees, runs }, t] = await Promise.all([getWorkspace(), getDict()]);
  if (!employees.length) return <NoEmployees message={t.noEmployees.run(company.name)} />;
  return <RunPayrollClient company={company} employees={employees} runs={runs} />;
}
