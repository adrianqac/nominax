import { getActiveCompany, getCompanies } from "@/lib/dal";
import { CompanyForm } from "@/components/features/company-form";

export default async function CompanyPage({ searchParams }: PageProps<"/company">) {
  const [company, list, sp] = await Promise.all([getActiveCompany(), getCompanies(), searchParams]);
  return <CompanyForm key={company.id} company={company} canRemove={list.length > 1} isNew={sp.new === "1"} />;
}
