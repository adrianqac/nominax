/**
 * Carga en la base los datos exportados con `deploy/export-data.sh`
 * (SQL de solo datos, con INSERTs), REEMPLAZANDO todo lo que haya en las tablas
 * de la app. Es todo o nada: si algo falla, la base queda como estaba.
 *
 * No usa psql ni pg_restore, así no importa que la versión de Postgres del
 * servidor sea distinta de la de la máquina donde se exportó.
 *
 *   node --env-file=.env import-data.mjs nominax-datos.sql
 */
import { readFileSync } from "node:fs";
import { Client } from "pg";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Uso: node --env-file=.env import-data.mjs <archivo.sql>");

  // Fuera: metacomandos de psql (\restrict, \connect...) y ajustes que una
  // versión más vieja de Postgres no conoce (transaction_timeout es de la 17).
  const sql = readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((l) => !l.startsWith("\\") && !/^SET (transaction_timeout|idle_in_transaction_session_timeout)\b/.test(l))
    .join("\n");
  if (!/INSERT INTO public\.users\b/.test(sql)) {
    throw new Error(`${file} no parece una exportación de Nominax (no trae usuarios).`);
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ name: string }>(
      "SELECT quote_ident(tablename) AS name FROM pg_tables WHERE schemaname = 'public'",
    );
    if (rows.length) {
      await client.query(`TRUNCATE ${rows.map((r) => `public.${r.name}`).join(", ")} CASCADE`);
    }
    await client.query(sql);
    // pg_dump deja search_path vacío en esta sesión; no importa, se cierra aquí.
    await client.query("COMMIT");

    const count = async (t: string) =>
      (await client.query<{ n: string }>(`SELECT count(*)::text AS n FROM public.${t}`)).rows[0].n;
    console.log(
      `Datos cargados: ${await count("users")} usuarios, ${await count("companies")} empresas, ` +
        `${await count("employees")} empleados, ${await count("pay_runs")} talones.`,
    );
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Falló la importación:", err.message ?? err);
  process.exit(1);
});
