# Nominax en Windows Server

Va en el mismo servidor que Petite Sunshine, pero por separado: su propia
carpeta, su propia base, su propio puerto local (3003) y su propio puerto
público en Tailscale Funnel (10000).

```
Internet ──HTTPS──▶ https://server.tail0cc880.ts.net:10000
                                                  │  (Tailscale Funnel; Petite va en el 8443)
                                                  ▼
                           Nominax (Node, 127.0.0.1:3003, tarea "Nominax")
                                                  │
                                                  ▼
                            PostgreSQL 16 (127.0.0.1:5432, base "nominax")
```

No se abre ningún puerto en el router ni en el firewall: Tailscale Funnel pone
el HTTPS y la conexión sale desde el servidor hacia fuera. La app queda abierta
a internet, como Petite Sunshine; por eso el registro de cuentas está cerrado.

Todo vive en `C:\Nominax`:

| Carpeta / archivo | Qué es |
| --- | --- |
| `app\` | La aplicación (se reemplaza en cada actualización) |
| `tools\` | Migraciones e importación de datos |
| `.env` | Secretos: conexión a la base y firma de sesiones. **No se comparte** |
| `backups\` | `pg_dump` diario (2:45 a. m.), se guardan los últimos 30 |
| `logs\app.log` | Bitácora de la app |

---

## 1. Requisitos

Node.js, PostgreSQL, Git for Windows y Tailscale ya están instalados por
Petite Sunshine. Solo hay que comprobarlo en PowerShell:

```powershell
node -v; git --version
```

## 2. Clonar el repositorio (una sola vez)

Clónalo igual que Petite Sunshine, en una ruta corta y **aparte** de la instalación:

```powershell
mkdir C:\deploy -Force; cd C:\deploy
git clone https://github.com/adrianqac/nominax.git
```

Como el repositorio es privado, la primera vez Git for Windows abre una
ventana para iniciar sesión en GitHub; después ya no lo pide.

## 3. Instalar (primera vez)

En PowerShell **como Administrador**:

```powershell
cd C:\deploy\nominax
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

## 5. Publicarlo en internet (Tailscale Funnel)

Tailscale ya está instalado en el servidor y Petite Sunshine ya sale por Funnel,
así que MagicDNS, **HTTPS Certificates** y el permiso de Funnel ya están
activados. En PowerShell **como Administrador**:

```powershell
powershell -ExecutionPolicy Bypass -File C:\deploy\nominax-windows\install-tailscale.ps1
```

Publica Nominax en **https://server.tail0cc880.ts.net:10000**. Funnel solo
admite los puertos 443, 8443 y 10000 en ese nombre:

| Puerto | Quién |
| --- | --- |
| 443 | Ocupado por Windows (HTTP.sys/IIS): desde el propio servidor da un 404 de Windows |
| 8443 | Petite Sunshine |
| 10000 | Nominax |

Si el puerto ya apuntara a otra cosa, el script se detiene sin cambiar nada.
La configuración sobrevive a los reinicios.

> La sesión exige HTTPS. Por eso solo se puede entrar por la dirección de
> Tailscale o por `127.0.0.1` en el propio servidor; por la IP de la red local
> con `http://` no se puede iniciar sesión, y es a propósito.
>
> **El registro está cerrado:** nadie puede crearse una cuenta desde internet.
> Si alguna vez necesitas una cuenta nueva, pon `REGISTRATION_CLOSED=false` en
> `C:\Nominax\.env`, reinicia la tarea, créala en `/register` y vuelve a
> ponerlo en `true` (y reinicia otra vez).

## Cada actualización

Los cambios se hacen en tu computadora y se suben con `git push`. En el
servidor, PowerShell **como Administrador**:

```powershell
cd C:\deploy\nominax
powershell -ExecutionPolicy Bypass -File .\deploy\windows\update-from-git.ps1
```

Hace `git pull`, instala dependencias, corre las pruebas, compila y llama a
`update.ps1`: respaldo, reemplazo, migraciones y arranque. La app sigue
atendiendo mientras compila y solo se detiene durante el reemplazo. Si el
`git pull` ya se hizo y falló algo después, repite con `-SkipPull`.

**Nunca edites archivos dentro de `C:\deploy\nominax`.**

## Operación diaria

| Para… | Comando (PowerShell como Administrador) |
| --- | --- |
| Ver si corre | `Get-ScheduledTask Nominax` (State = Running) |
| Reiniciar la app | `Stop-ScheduledTask Nominax; Start-ScheduledTask Nominax` |
| Ver errores | `Get-Content C:\Nominax\logs\app.log -Tail 50` |
| Ver Tailscale | `tailscale funnel status` (Nominax en `:10000`, Petite en `:8443`) |
| Contraseña olvidada | `powershell -ExecutionPolicy Bypass -File C:\Nominax\set-password.ps1 -Usuario adrian` |
| Respaldo a mano | `powershell -ExecutionPolicy Bypass -File C:\Nominax\backup.ps1` |

**Respaldos fuera del servidor:** de vez en cuando copia `C:\Nominax\backups\`
a otro lado (USB, nube). Si el disco del servidor muere, los respaldos mueren con él.
