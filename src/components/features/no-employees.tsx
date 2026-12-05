import Link from "next/link";
import { Empty } from "@/components/ui/line";
import { getDict } from "@/lib/i18n/server";

export async function NoEmployees({ message }: { message: string }) {
  const t = await getDict();
  return (
    <Empty>
      <p>{message}</p>
      <Link className="btn" href="/employees/new">{t.common.addEmployee}</Link>
    </Empty>
  );
}
