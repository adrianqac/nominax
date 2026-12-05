import { randomUUID } from "crypto";

/** Genera un identificador único para filas nuevas. */
export function createId(): string {
  return randomUUID();
}
