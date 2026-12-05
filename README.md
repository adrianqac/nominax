# Nominax

Nómina para pequeños negocios en Tennessee: talones de pago, impresión de
cheques (papel voucher), nómina por lote y reportes de impuestos (Form 941,
W-2, FUTA/SUTA, pasivo mensual). Es la evolución de `payroll-app.html` (un
solo archivo con localStorage) a una app con cuentas y base de datos,
siguiendo la misma estructura que **betX**.

## Stack

- **Next.js 16** (App Router, Server Actions, `proxy.ts`) + **React 19** + **TypeScript**
- **Tailwind CSS v4** (tokens en `src/app/globals.css`)
- **PostgreSQL** + **Drizzle ORM**
- Autenticación propia: `bcryptjs` + sesiones firmadas con `jose`, revocables en BD
- **jsPDF** para cheques y reportes (se genera en el navegador)
- **Vitest** para la lógica de nómina
- Interfaz en **inglés y español** (selector EN/ES; diccionarios en `src/lib/i18n/`)

## Estructura

```
src/
  app/
    (auth)/login, register        # pantallas sin sesión
    (app)/run, batch, employees,  # una ruta por pestaña de la app original
          checks, reports, company
    actions/                      # Server Actions (todas las escrituras)
  components/
    features/                     # pantallas (componentes de cliente)
    layout/                       # pestañas, selector de empresa
    ui/                           # piezas reutilizables
  db/
    schema.ts                     # tablas: users, sessions, companies, employees, pay_runs
    migrations/                   # SQL generado por drizzle-kit
  lib/
    payroll/                      # lógica pura: impuestos 2026, fechas, reportes (con tests)
    pdf/                          # cheques y reportes en PDF
    dal.ts                        # lecturas, siempre filtradas por la cuenta de la sesión
    session.ts                    # cookies/sesiones
  proxy.ts                        # redirige a /login sin sesión
db/setup.sql                      # crea el rol y la base en Postgres local
scripts/import-local-json.ts      # importa los datos de la versión HTML
```

**Decisiones importantes**

- Los cálculos (`src/lib/payroll/tax.ts`) son los mismos del HTML original
  (verificado contra él). Se usan en el cliente para la vista previa y se
  **repiten en el servidor** al guardar, con el YTD real de la BD.
- Un talón guardado es una foto: guarda sus cifras y los datos del empleado
  en ese momento; no cambia si después se edita el empleado.
- Montos en `numeric(12,2)`, nunca `float`.
- Un empleado con talones no se borra: se archiva (los reportes y W-2 lo
  siguen necesitando).
- Idioma: cookie `locale` + columna `users.locale`, así el idioma sigue a la
  cuenta en cualquier dispositivo. Para agregar un texto, ponlo en
  `src/lib/i18n/en.ts` y TypeScript obliga a agregarlo también en `es.ts`.
  Los PDF (cheques, talones, reportes) y el CSV se quedan en inglés: son
  documentos para el banco, el IRS y el software contable.

## Puesta en marcha

Requisitos: **Node 20.9+** (recomendado 22) y **Postgres** (con Docker/Podman
o instalado a mano).

### Rápido (con Docker o Podman)

```bash
docker compose up -d     # o: podman compose up -d  -> Postgres en el puerto 5433
npm run setup            # instala, crea .env, aplica migraciones
npm run dev              # http://localhost:3000 -> crear cuenta en /register
```

`npm run setup` se puede repetir sin riesgo; no toca un `.env` existente.

### Manual (Postgres instalado, sin Docker)

```bash
npm install

# 1. Base de datos (una sola vez; pide tu contraseña de sudo)
sudo -u postgres psql -v app_password="'UNA_PASSWORD_SEGURA'" -f db/setup.sql

# 2. Variables de entorno
cp .env.example .env
#   DATABASE_URL -> la misma password del paso 1
#   SESSION_SECRET -> openssl rand -base64 48

# 3. Tablas
npm run db:migrate

# 4. Arrancar
npm run dev        # http://localhost:3000 -> crear cuenta en /register
```

### Traer los datos de payroll-app.html

En el navegador donde usabas el HTML, abre la consola (F12) y corre
`copy(localStorage.getItem("payroll-tn-v1"))`. Pega eso en
`payroll-backup.json` y luego:

```bash
npm run db:import-json -- <tu_usuario> payroll-backup.json
```

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` | pruebas de la lógica de nómina |
| `npm run lint` / `typecheck` | ESLint / TypeScript |
| `npm run db:generate` | genera una migración tras cambiar `schema.ts` |
| `npm run db:migrate` | aplica las migraciones |
| `npm run db:studio` | explorador visual de la BD |

## Producción (Windows Server)

Va en el mismo servidor que Petite Sunshine y sale a internet por Tailscale Funnel
(puerto 10000; Petite usa el 8443). Instalación, carga de datos (`deploy/export-data.sh` +
`import-data.ps1`) y actualizaciones: **[deploy/windows/LEEME.md](deploy/windows/LEEME.md)**.
