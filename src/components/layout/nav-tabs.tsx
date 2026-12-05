"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

const TABS = ["run", "batch", "employees", "checks", "reports", "company"] as const;

export function NavTabs() {
  const path = usePathname();
  const t = useT();
  return (
    <nav className="tabs" aria-label="Sections">
      {TABS.map((tab) => (
        <Link key={tab} href={`/${tab}`} aria-current={path === `/${tab}` || path.startsWith(`/${tab}/`) ? "page" : undefined}>
          {t.layout.tabs[tab]}
        </Link>
      ))}
    </nav>
  );
}
