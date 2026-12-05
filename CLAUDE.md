@AGENTS.md

# Poner el proyecto a funcionar en una máquina nueva

Este proyecto llega por correo a una máquina limpia, y **tú (Claude) haces toda la instalación**. La persona solo quiere ver la app funcionando: no le pases pasos para que los corra ella. Instala lo que falte, corre los comandos y arregla los errores tú mismo. Pídele algo solo cuando sea imprescindible (por ejemplo, su contraseña de sudo/administrador, o que confirme la instalación de un programa del sistema). La base de datos empieza vacía: no hay datos que importar.

1. **Node 20.9+** (mejor 22). Revisa `node -v`. Si falta o es vieja, instálalo con el gestor del sistema (dnf/apt, Homebrew en macOS, winget en Windows) o con nvm. `.nvmrc` pide la 22.
2. **Postgres** — usa la opción más sencilla que tenga la máquina:
   - Si ya hay `docker` o `podman`: `docker compose up -d` (o `podman compose up -d`). Usa el puerto **5433**, que es lo que `npm run setup` pone por defecto en `.env`.
   - Si no hay contenedores, instala Postgres con el gestor del sistema, inícialo y corre `db/setup.sql` como superusuario con una contraseña aleatoria que generes tú (ver el encabezado del archivo; en Windows, `psql -U postgres` en vez de `sudo -u postgres`). Después de `npm run setup`, pon esa contraseña en `DATABASE_URL` en `.env` (`postgresql://nominax_app:<password>@localhost:5432/nominax`) y vuelve a correr `npm run setup`.
3. `npm run setup`: instala dependencias, crea `.env` con un `SESSION_SECRET` aleatorio, comprueba la conexión y aplica las migraciones. Se puede repetir y nunca pisa un `.env` existente. Si falla, su mensaje dice qué corregir.
4. Arranca `npm run dev`, comprueba que http://localhost:3000/register responde y dile a la persona que abra esa dirección para crear su cuenta.

No compartas ni hagas commit de `.env`.
