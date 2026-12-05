// Reemplazo del paquete "server-only" solo para las pruebas (ver
// vitest.config.ts): fuera del bundler de Next, ese paquete revienta con un
// error al importarse a propósito, y aquí no aplica -no hay bundle de
// cliente del que protegerse-.
export {};
