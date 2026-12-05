import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/dal";
import { EmployeeForm } from "@/components/features/employee-form";

export default async function EditEmployeePage({ params }: PageProps<"/employees/[id]">) {
  const { id } = await params;
  const { employees } = await getWorkspace();
  const emp = employees.find((e) => e.id === id);
  if (!emp) notFound();
  return <EmployeeForm employee={emp} />;
}
