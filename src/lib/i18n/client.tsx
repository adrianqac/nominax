"use client";

import { createContext, useContext } from "react";
import { dictionaries, type Locale } from "./index";

const LocaleContext = createContext<Locale>("en");

/** Lo monta el layout raíz con el idioma ya resuelto en el servidor. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Diccionario del idioma actual para componentes de cliente. */
export function useT() {
  return dictionaries[useLocale()];
}
