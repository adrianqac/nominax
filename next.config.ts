import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Producción en Windows Server: build autocontenido (server.js + lo mínimo de
  // node_modules) que arma deploy/windows/update-from-git.ps1. No afecta `next dev`.
  output: "standalone",
  // Pruebas por túnel de Cloudflare (`cloudflared tunnel --url http://localhost:3000`):
  // la URL cambia en cada arranque, por eso el comodín.
  allowedDevOrigins: ["*.trycloudflare.com", "*.onion"],
  // Que el rastreo del build no arrastre secretos ni archivos del proyecto.
  // Ojo: también se aplican dentro de node_modules; nada genérico como "src".
  outputFileTracingExcludes: {
    "*": ["./.next/cache/**", "./src/db/migrations/**", "./.git/**", "./.env*", "./dist/**"],
  },
};

export default nextConfig;
