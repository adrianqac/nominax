-- Crea el rol y la base de datos de Nominax en PostgreSQL local.
-- Ejecutar UNA vez como superusuario:
--   sudo -u postgres psql -v app_password="'TU_PASSWORD'" -f db/setup.sql
-- Después: copiar .env.example a .env, poner la misma contraseña en
-- DATABASE_URL y correr `npm run db:migrate` para crear las tablas.

CREATE ROLE nominax_app WITH LOGIN PASSWORD :app_password;
CREATE DATABASE nominax OWNER nominax_app ENCODING 'UTF8' TEMPLATE template0;
REVOKE ALL ON DATABASE nominax FROM PUBLIC;
GRANT ALL PRIVILEGES ON DATABASE nominax TO nominax_app;
