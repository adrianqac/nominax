#!/usr/bin/env bash
# Exporta los datos de la base local de Nominax (la de .env) para cargarlos en
# el servidor Windows con deploy/windows/import-data.ps1.
#
#   bash deploy/export-data.sh [archivo.sql]      (por defecto dist/nominax-datos.sql)
#
# Solo datos, como INSERTs con nombres de columna: el servidor crea las tablas
# con sus propias migraciones, y así no importa que su Postgres sea de otra
# versión. Las sesiones no viajan (en el servidor se vuelve a iniciar sesión).
#
# El archivo trae datos de nómina: no lo subas a git (dist/ está ignorada) ni
# lo mandes por correo. Pásalo al servidor por escritorio remoto y bórralo.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/dist/nominax-datos.sql}"
mkdir -p "$(dirname "$OUT")"

DATABASE_URL="$(sed -nE 's/^DATABASE_URL="?([^"]*)"?$/\1/p' "$ROOT/.env")"
[ -n "$DATABASE_URL" ] || { echo "No encuentro DATABASE_URL en $ROOT/.env" >&2; exit 1; }

umask 077
pg_dump --dbname="$DATABASE_URL" --data-only --schema=public \
  --exclude-table-data=public.sessions \
  --column-inserts --no-owner --no-privileges \
  --file="$OUT"

echo "Listo: $OUT"
psql "$DATABASE_URL" -tAc "select (select count(*) from users) || ' usuarios, ' || (select count(*) from companies) || ' empresas, ' || (select count(*) from employees) || ' empleados, ' || (select count(*) from pay_runs) || ' talones'"
