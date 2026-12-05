/**
 * En el servidor de producción el registro queda cerrado (REGISTRATION_CLOSED=true
 * en .env): la app está en internet y no cualquiera debe poder crearse una cuenta.
 * Se lee en cada petición, no en el build.
 */
export function isRegistrationOpen() {
  return process.env.REGISTRATION_CLOSED !== "true";
}
