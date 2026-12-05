# Nominax en Windows Server

Va en el mismo servidor que Petite Sunshine, pero por separado: su propia
carpeta, su propia base, su propio puerto y su propio túnel de Cloudflare.

```
Internet ──HTTPS──▶ Cloudflare ──túnel "nominax"──▶ cloudflared (tarea "Nominax-Tunel")
                                                        │
                                                        ▼
                                 Nominax (Node, 127.0.0.1:3003, tarea "Nominax")
                                                        │
                                                        ▼
                                  PostgreSQL 16 (127.0.0.1:5432, base "nominax")
```

No se abre ningún puerto en el router ni en el firewall: Cloudflare pone el
HTTPS y el túnel sale desde el servidor hacia fuera.

Todo vive en `C:\Nominax`:

| Carpeta / archivo | Qué es |
| --- | --- |
| `app\` | La aplicación (se reemplaza en cada actualización) |
| `tools\` | Migraciones e importación de datos |
| `.env` | Secretos: conexión a la base y firma de sesiones. **No se comparte** |
| `tunnel-token.txt` | Token del túnel. **No se comparte** |
| `backups\` | `pg_dump` diario (2:45 a. m.), se guardan los últimos 30 |
| `logs\app.log`, `logs\tunnel.log` | Bitácoras de la app y del túnel |

---

## 1. Requisitos

Node.js, PostgreSQL, Git for Windows y cloudflared ya están instalados por
Petite Sunshine. Solo hay que comprobarlo en PowerShell:

```powershell
node -v; git --version
```

## 2. Clonar el repositorio (una sola vez)

Clónalo igual que Petite Sunshine, en una ruta corta y **aparte** de la instalación:

```powershell
mkdir C:\src -Force; cd C:\src
git clone https://github.com/adrianqac/nominax.git
```

Como el repositorio es privado, la primera vez Git for Windows abre una
ventana para iniciar sesión en GitHub; después ya no lo pide.

## 3. Instalar (primera vez)

En PowerShell **como Administrador**:

```powershell
cd C:\src\nominax
powershell -ExecutionPolicy Bypass -File .\deploy\windows\update-from-git.ps1 -Install
```

Instala dependencias, compila (tarda varios minutos) y luego `install.ps1`:

1. Pide la contraseña de `postgres` y crea la base `nominax` con su propio
   usuario y una contraseña aleatoria.
2. Genera `C:\Nominax\.env` con un `SESSION_SECRET` aleatorio y el registro
   de cuentas **cerrado** (`REGISTRATION_CLOSED=true`).
3. Aplica las migraciones.
4. Registra la tarea **Nominax**, que arranca con Windows y se reinicia si se cae.
5. Programa el respaldo diario.

Para comprobarlo, abre `http://127.0.0.1:3003` en el navegador del servidor.

## 4. Cargar los datos de tu computadora

1. En tu computadora (Linux), desde la carpeta del proyecto:

   ```bash
   bash deploy/export-data.sh
   ```

   Deja `dist/nominax-datos.sql`: cuentas, empresas, empleados y talones (sin
   sesiones). **Trae datos de nómina:** no lo mandes por correo ni lo subas a git.
2. Cópialo al servidor por el escritorio remoto, por ejemplo a `C:\deploy\`.
3. En PowerShell **como Administrador**:

   ```powershell
   powershell -ExecutionPolicy Bypass -File C:\Nominax\import-data.ps1 -DataFile C:\deploy\nominax-datos.sql
   ```

   Saca un respaldo, **reemplaza** lo que haya en la base y vuelve a arrancar.
   Es todo o nada: si falla, la base queda como estaba.
4. Entra con tus mismos usuarios y contraseñas, y borra `nominax-datos.sql`
   del servidor y de tu computadora.

## 5. Publicarlo en internet (túnel de Cloudflare propio)

1. Entra a https://one.dash.cloudflare.com → **Networks → Tunnels → Create a
   tunnel** → **Cloudflared**, y ponle de nombre `nominax`.
2. En el entorno escoge **Windows, 64-bit**. **No** corras el comando
   `cloudflared.exe service install ...` que te muestra: ese servicio ya lo usa
   Petite Sunshine y Windows solo admite uno. Solo **copia** el comando (lleva
   el token).
3. En **Public Hostname** configura:
   - Subdominio/dominio: por ejemplo `nomina.tudominio.com`
   - Tipo: `HTTP`
   - URL: `127.0.0.1:3003` (la IP, no `localhost`)
4. En el servidor, como Administrador:

   ```powershell
   powershell -ExecutionPolicy Bypass -File C:\deploy\nominax-windows\install-tunnel.ps1
   ```

   Pega el comando que copiaste (o solo el token). Queda corriendo como la
   tarea **Nominax-Tunel**.
5. Abre `https://nomina.tudominio.com` y entra con tu cuenta.

> La sesión exige HTTPS. Por eso solo se puede entrar por el dominio o por
> `127.0.0.1` en el propio servidor; por la IP de la red local con `http://`
> no se puede iniciar sesión, y es a propósito.
>
> **El registro está cerrado:** nadie puede crearse una cuenta desde internet.
> Si alguna vez necesitas una cuenta nueva, pon `REGISTRATION_CLOSED=false` en
> `C:\Nominax\.env`, reinicia la tarea, créala en `/register` y vuelve a
> ponerlo en `true` (y reinicia otra vez).

## Cada actualización

Los cambios se hacen en tu computadora y se suben con `git push`. En el
servidor, PowerShell **como Administrador**:

```powershell
cd C:\src\nominax
powershell -ExecutionPolicy Bypass -File .\deploy\windows\update-from-git.ps1
```

Hace `git pull`, instala dependencias, corre las pruebas, compila y llama a
`update.ps1`: respaldo, reemplazo, migraciones y arranque. La app sigue
atendiendo mientras compila y solo se detiene durante el reemplazo. Si el
`git pull` ya se hizo y falló algo después, repite con `-SkipPull`.

**Nunca edites archivos dentro de `C:\src\nominax`.**

## Operación diaria

| Para… | Comando (PowerShell como Administrador) |
| --- | --- |
| Ver si corre | `Get-ScheduledTask Nominax, Nominax-Tunel` (State = Running) |
| Reiniciar la app | `Stop-ScheduledTask Nominax; Start-ScheduledTask Nominax` |
| Ver errores | `Get-Content C:\Nominax\logs\app.log -Tail 50` |
| Ver el túnel | `Get-Content C:\Nominax\logs\tunnel.log -Tail 30` |
| Respaldo a mano | `powershell -ExecutionPolicy Bypass -File C:\Nominax\backup.ps1` |

**Respaldos fuera del servidor:** de vez en cuando copia `C:\Nominax\backups\`
a otro lado (USB, nube). Si el disco del servidor muere, los respaldos mueren con él.
