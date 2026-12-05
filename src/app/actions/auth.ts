"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, deleteSession } from "@/lib/session";
import { credentialsSchema, registerSchema } from "@/lib/validation";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";
import { isRegistrationOpen } from "@/lib/registration";

const BCRYPT_ROUNDS = 10;

export interface AuthFormState {
  /** Llaves de error (lib/i18n errors.*) por campo. */
  errors?: Record<string, string[] | undefined>;
  formError?: string;
}

export async function registerAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!isRegistrationOpen()) redirect("/login");
  const parsed = registerSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { errors: parsed.error.flatten().fieldErrors };

  const { username, password } = parsed.data;
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
  if (existing) return { errors: { username: ["usernameTaken"] } };

  // La cuenta nueva arranca en el idioma que ya tenía elegido en /register.
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const [user] = await db.insert(users).values({ username, passwordHash, locale }).returning({ id: users.id });
  await createSession(user.id);
  redirect("/run");
}

export async function loginAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = credentialsSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { formError: "wrongCredentials" };

  const { username, password } = parsed.data;
  const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  // Mismo mensaje exista o no la cuenta, para no revelar qué usuarios hay.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return { formError: "wrongCredentials" };
  }
  await createSession(user.id);
  // El idioma guardado en la cuenta manda sobre el del navegador.
  (await cookies()).set(LOCALE_COOKIE, user.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect("/run");
}

export async function logoutAction() {
  await deleteSession();
  redirect("/login");
}
