"use client";

import { usePathname } from "next/navigation";
import { setLocaleAction } from "@/app/actions/locale";
import { LOCALES } from "@/lib/i18n";
import { useLocale, useT } from "@/lib/i18n/client";

/** Selector EN/ES. Un formulario por idioma: funciona con o sin JavaScript. */
export function LanguageSwitcher() {
  const locale = useLocale();
  const t = useT();
  const path = usePathname();
  return (
    <div className="seg lang" role="group" aria-label={t.language.label}>
      {LOCALES.map((l) => (
        <form key={l} action={setLocaleAction}>
          <input type="hidden" name="locale" value={l} />
          <input type="hidden" name="redirectTo" value={path} />
          <button type="submit" aria-pressed={locale === l} lang={l}>{l.toUpperCase()}</button>
        </form>
      ))}
    </div>
  );
}
