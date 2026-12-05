/**
 * Puesta en marcha en una máquina nueva:  npm run setup
 *
 * 1. Revisa la versión de Node.
 * 2. Instala dependencias si faltan.
 * 3. Crea .env (con SESSION_SECRET aleatorio) si no existe.
 * 4. Comprueba que Postgres responde con DATABASE_URL.
 * 5. Aplica las migraciones.
 *
 * Se puede correr las veces que sea: no pisa un .env existente.
 * Funciona en Linux, macOS y Windows (solo usa Node).
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
const DOCKER_URL = "postgresql://nominax_app:nominax_dev@localhost:5433/nominax";

const ok = (m) => console.log(`\x1b[32m✔\x1b[0m ${m}`);
const step = (m) => console.log(`\n\x1b[1m→ ${m}\x1b[0m`);
const fail = (m) => {
  console.error(`\n\x1b[31m✖ ${m}\x1b[0m\n`);
  process.exit(1);
};
const run = (cmd, args, env) =>
  spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } })
    .status === 0;

// 1. Node
step("Node");
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 9)) fail(`Se necesita Node 20.9 o más nuevo (tienes ${process.version}). Recomendado: Node 22.`);
ok(`Node ${process.version}`);

// 2. Dependencias
step("Dependencias");
if (existsSync(join(root, "node_modules", "next"))) ok("node_modules ya existe");
else if (!run("npm", ["ci"])) fail("Falló `npm ci`.");
else ok("Dependencias instaladas");

// 3. .env
step("Archivo .env");
if (existsSync(envPath)) ok(".env ya existe (no se modifica)");
else {
  const secret = randomBytes(48).toString("base64");
  writeFileSync(
    envPath,
    `# Generado por npm run setup. Nunca compartir este archivo.\n` +
      `# Por defecto apunta al Postgres de docker-compose.yml (puerto 5433).\n` +
      `# Si usas un Postgres instalado (db/setup.sql), cambia la URL a:\n` +
      `#   postgresql://nominax_app:TU_PASSWORD@localhost:5432/nominax\n` +
      `DATABASE_URL="${DOCKER_URL}"\n` +
      `SESSION_SECRET="${secret}"\n`,
  );
  ok(".env creado con un SESSION_SECRET nuevo");
}

const env = {};
for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?(.*?)"?\s*$/);
  if (m) env[m[1]] = m[2];
}
if (!env.DATABASE_URL) fail("Falta DATABASE_URL en .env");
if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) fail("SESSION_SECRET en .env falta o es muy corto (mínimo 32 caracteres).");

// 4. Postgres
step("Base de datos");
const { default: pg } = await import("pg");
let connected = false;
let lastError;
for (let i = 0; i < 15 && !connected; i++) {
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  try {
    await client.connect();
    await client.query("select 1");
    connected = true;
  } catch (e) {
    lastError = e;
    // Contraseña o base incorrecta: esperar no lo arregla.
    if (/^(28|3D)/.test(e.code ?? "")) break;
    if (i === 0) console.log("Esperando a Postgres (hasta ~30 s)...");
    await new Promise((r) => setTimeout(r, 2000));
  } finally {
    await client.end().catch(() => {});
  }
}
if (!connected) {
  const usingDocker = env.DATABASE_URL === DOCKER_URL;
  fail(
    `No se pudo conectar a Postgres: ${lastError?.message}\n\n` +
      (usingDocker
        ? `  .env apunta al Postgres de Docker. Arráncalo con:\n    docker compose up -d     (o: podman compose up -d)\n`
        : `  Revisa que Postgres esté corriendo y que DATABASE_URL en .env sea correcta.\n`) +
      `\n  Sin Docker: instala Postgres, corre\n` +
      `    sudo -u postgres psql -v app_password="'UNA_PASSWORD'" -f db/setup.sql\n` +
      `  y cambia DATABASE_URL en .env a postgresql://nominax_app:UNA_PASSWORD@localhost:5432/nominax\n\n` +
      `  Luego vuelve a correr: npm run setup`,
  );
}
ok("Conectado a Postgres");

// 5. Migraciones
step("Migraciones");
if (!run("npx", ["drizzle-kit", "migrate"], env)) fail("Fallaron las migraciones.");
ok("Tablas al día");

console.log(`\n\x1b[32m\x1b[1mListo.\x1b[0m Arranca con:  npm run dev   →  http://localhost:3000/register\n`);
