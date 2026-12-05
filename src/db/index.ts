import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

// Reutilizamos el pool entre recargas en desarrollo (Turbopack recarga
// módulos en caliente) para no abrir una conexión nueva por cada cambio.
declare global {
  var _nominaxPool: Pool | undefined;
}

const pool =
  global._nominaxPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    // SSL solo cuando la cadena lo pide (p. ej. Neon/Supabase con ?sslmode=require).
    ssl: process.env.DATABASE_URL?.includes("sslmode=require") ? { rejectUnauthorized: true } : undefined,
  });

if (process.env.NODE_ENV !== "production") {
  global._nominaxPool = pool;
}

export const db = drizzle(pool, { schema });
export type Db = typeof db;
