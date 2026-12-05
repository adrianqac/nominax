/**
 * Pone una contraseña nueva a una cuenta y cierra sus sesiones abiertas.
 * La contraseña llega por la variable NOMINAX_NEW_PASSWORD (la pide
 * deploy/windows/set-password.ps1 sin mostrarla), nunca como argumento.
 *
 *   node --env-file=.env set-password.mjs <usuario>
 */
import bcrypt from "bcryptjs";
import { Client } from "pg";
import { credentialsSchema } from "../src/lib/validation";

async function main() {
  const parsed = credentialsSchema.safeParse({
    username: process.argv[2] ?? "",
    password: process.env.NOMINAX_NEW_PASSWORD ?? "",
  });
  if (!parsed.success) {
    const keys = parsed.error.issues.map((i) => i.message);
    throw new Error(
      keys.includes("passwordShort")
        ? "La contraseña debe tener al menos 8 caracteres."
        : "Uso: node --env-file=.env set-password.mjs <usuario>  (contraseña en NOMINAX_NEW_PASSWORD)",
    );
  }
  const { username, password } = parsed.data;

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await client.query<{ id: string }>(
      "UPDATE users SET password_hash = $1, updated_at = now() WHERE username = $2 RETURNING id",
      [hash, username],
    );
    if (!rows.length) {
      const all = await client.query<{ username: string }>("SELECT username FROM users ORDER BY username");
      throw new Error(`No existe la cuenta "${username}". Cuentas: ${all.rows.map((r) => r.username).join(", ") || "(ninguna)"}`);
    }
    await client.query("DELETE FROM sessions WHERE user_id = $1", [rows[0].id]);
    console.log(`Contraseña de "${username}" cambiada. Sus sesiones abiertas se cerraron.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
