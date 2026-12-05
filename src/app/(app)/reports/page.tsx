import { getWorkspace } from "@/lib/dal";
import { ReportsClient } from "@/components/features/reports/reports-client";

export default async function ReportsPage() {
  const { company, employees, runs } = await getWorkspace();
  return (
    <ReportsClient
      key={company.id}
      company={company}
      runs={runs}
      employees={employees.map(({ id, name }) => ({ id, name }))}
    />
  );
}
