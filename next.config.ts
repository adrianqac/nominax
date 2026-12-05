import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Pruebas por túnel de Cloudflare (`cloudflared tunnel --url http://localhost:3000`):
  // la URL cambia en cada arranque, por eso el comodín.
  allowedDevOrigins: ["*.trycloudflare.com", "*.onion"],
};

export default nextConfig;
