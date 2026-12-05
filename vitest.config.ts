import { defineConfig } from "vitest/config";
import path from "node:path";

// Pruebas unitarias de la lógica de nómina (src/lib/payroll/*) sin levantar
// Next.js. "server-only" se reemplaza por un módulo vacío porque fuera de
// Next truena en cualquier import (ver betX/vitest.config.ts, mismo truco).
export default defineConfig({
  resolve: {
    alias: {
      "server-only": path.resolve(__dirname, "./test/empty-module.ts"),
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./test/setup.ts"],
  },
});
