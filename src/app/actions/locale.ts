"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getOptionalSession } from "@/lib/dal";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";

/**
 * Cambia el idioma. Es un <form> real (funciona también sin JavaScript):
 * guarda la cookie y, si hay sesión, también la cuenta, para que el idioma
 * acompañe al usuario en cualquier dispositivo. Vuelve a la misma página.
 */
export async function setLocaleAction(formData: FormData) {
  const locale = parseLocale(formData.get("locale")?.toString());
  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });

  const session = await getOptionalSession();
  if (session) await db.update(users).set({ locale, updatedAt: new Date() }).where(eq(users.id, session.userId));

  // Solo rutas internas (evita un open redirect con un valor manipulado).
  const back = formData.get("redirectTo")?.toString() ?? "/";
  redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/");
}
