import { getWorkspace } from "@/lib/dal";
import { getDict } from "@/lib/i18n/server";
import { BatchPayrollClient } from "@/components/features/batch-payroll-client";
import { NoEmployees } from "@/components/features/no-employees";

export default async function BatchPage() {
  const [{ company, employees, runs }, t] = await Promise.all([getWorkspace(), getDict()]);
  if (!employees.length) return <NoEmployees message={t.noEmployees.batch(company.name)} />;
  // key: al cambiar de empresa se reinicia el formulario del lote.
  return <BatchPayrollClient key={company.id} company={company} employees={employees} runs={runs} />;
}
