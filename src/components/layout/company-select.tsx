"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { selectCompany } from "@/app/actions/company";
import { useT } from "@/lib/i18n/client";

export function CompanySelect({ companies, activeId }: { companies: { id: string; name: string }[]; activeId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const t = useT();

  return (
    <select
      id="coSel"
      value={activeId}
      disabled={pending}
      onChange={(e) => {
        const value = e.target.value;
        start(async () => {
          const { created } = await selectCompany(value);
          if (created) router.push("/company?new=1");
          else router.refresh();
        });
      }}
    >
      {companies.map((c) => (
        <option key={c.id} value={c.id}>{c.name}</option>
      ))}
      <option value="__new">{t.layout.addCompany}</option>
    </select>
  );
}
