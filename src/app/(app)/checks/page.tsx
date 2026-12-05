import { getWorkspace } from "@/lib/dal";
import { ChecksClient } from "@/components/features/checks-client";

export default async function ChecksPage() {
  const { company, employees, runs } = await getWorkspace();
  const addresses = Object.fromEntries(employees.map((e) => [e.id, { addr1: e.addr1, addr2: e.addr2 }]));
  return <ChecksClient key={company.id} company={company} runs={runs} addresses={addresses} />;
}
