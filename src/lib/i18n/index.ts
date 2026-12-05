import { en, type Dictionary, type ErrorKey } from "./en";
import { es } from "./es";

export type Locale = "en" | "es";
export const LOCALES: Locale[] = ["en", "es"];

/** Cookie con el idioma elegido: preferencia de interfaz, no es de sesión. */
export const LOCALE_COOKIE = "locale";

export const dictionaries: Record<Locale, Dictionary> = { en, es };

/** Normaliza cualquier valor (cookie, columna de la BD, formulario) a un Locale válido. */
export function parseLocale(value: string | null | undefined): Locale {
  return value === "es" ? "es" : "en";
}

/** Locale de Intl para fechas ("Oct 14, 2026" / "14 oct 2026"). */
export function intlLocale(locale: Locale): string {
  return locale === "es" ? "es-MX" : "en-US";
}

/**
 * Las Server Actions devuelven llaves de error (ver validation.ts) en vez
 * de texto, así el mensaje se muestra en el idioma de quien lo ve.
 */
export function errorText(t: Dictionary, key: string): string {
  return t.errors[key as ErrorKey] ?? t.errors.invalid;
}

export type { Dictionary, ErrorKey };
