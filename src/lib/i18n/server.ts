import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, dictionaries, parseLocale } from "./index";

/** Idioma de la petición actual (cookie). */
export const getLocale = cache(async () => {
  const cookieStore = await cookies();
  return parseLocale(cookieStore.get(LOCALE_COOKIE)?.value);
});

export async function getDict() {
  return dictionaries[await getLocale()];
}
