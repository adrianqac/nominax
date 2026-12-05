<#
  Primera instalación de Nominax en Windows Server.

  Requisitos previos (ver LEEME.md):
    - Node.js 22 LTS x64
    - PostgreSQL 16 x64 (el mismo que ya usa Petite Sunshine sirve), con la
      contraseña del usuario "postgres" a la mano

  Uso, en PowerShell como Administrador, desde la carpeta del paquete
  (o la deja lista update-from-git.ps1 -Install):
    powershell -ExecutionPolicy Bypass -File .\install.ps1
#>
param([string]$InstallDir = 'C:\Nominax')

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

$psql = Find-PgBin 'psql.exe'
Write-Host "PostgreSQL: $psql"

if (Test-Path "$InstallDir\app") {
    throw "Ya hay una instalación en $InstallDir. Para actualizarla usa update.ps1 o update-from-git.ps1."
}
if (-not (Test-Path "$PSScriptRoot\app\server.js")) {
    throw "No encuentro $PSScriptRoot\app\server.js. Corre este script desde el paquete armado (ver LEEME.md)."
}

# --- 1. Copiar archivos -------------------------------------------------------
Write-Host "`n==> Copiando la app a $InstallDir"
New-Item -ItemType Directory -Force -Path $InstallDir, "$InstallDir\logs", "$InstallDir\backups" | Out-Null
# robocopy: node_modules tiene rutas de más de 260 caracteres. 0-7 = todo bien.
foreach ($d in 'app', 'tools') {
    robocopy "$PSScriptRoot\$d" "$InstallDir\$d" /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Falló la copia de $d (robocopy $LASTEXITCODE)" }
}
Copy-Item "$PSScriptRoot\run.cmd", "$PSScriptRoot\common.ps1", "$PSScriptRoot\backup.ps1", "$PSScriptRoot\update.ps1", "$PSScriptRoot\import-data.ps1", "$PSScriptRoot\set-password.ps1" $InstallDir

# --- 2. Base de datos ---------------------------------------------------------
Write-Host "`n==> Creando la base de datos"
$superPwd = Read-Host 'Contraseña del usuario "postgres" (la que pusiste al instalar PostgreSQL)' -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($superPwd))

function Invoke-Psql([string]$sql) {
    $out = & $psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -tAc $sql
    if ($LASTEXITCODE -ne 0) { throw "psql falló (¿contraseña de postgres correcta?)" }
    return $out
}

$dbUser = 'nominax_app'
$dbName = 'nominax'
$dbPwd = New-Secret 24   # solo hexadecimal: no hay que escapar nada

try {
    if (Invoke-Psql "SELECT 1 FROM pg_roles WHERE rolname = '$dbUser'") {
        Write-Host "El usuario $dbUser ya existía: se le pone una contraseña nueva."
        Invoke-Psql "ALTER ROLE $dbUser WITH LOGIN PASSWORD '$dbPwd'" | Out-Null
    } else {
        Invoke-Psql "CREATE ROLE $dbUser WITH LOGIN PASSWORD '$dbPwd'" | Out-Null
    }
    if (-not (Invoke-Psql "SELECT 1 FROM pg_database WHERE datname = '$dbName'")) {
        Invoke-Psql "CREATE DATABASE $dbName OWNER $dbUser ENCODING 'UTF8' TEMPLATE template0" | Out-Null
    }
    # Que los demás usuarios de la base (p. ej. el de Petite Sunshine) no puedan entrar a la nómina.
    Invoke-Psql "REVOKE ALL ON DATABASE $dbName FROM PUBLIC" | Out-Null
} finally {
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

# --- 3. Configuración (.env) --------------------------------------------------
Write-Host "`n==> Escribiendo $InstallDir\.env"
$envText = @"
# Generado por install.ps1 el $(Get-Date -Format 'yyyy-MM-dd HH:mm'). No compartir.
DATABASE_URL=postgresql://${dbUser}:${dbPwd}@127.0.0.1:5432/${dbName}
SESSION_SECRET=$(New-Secret 48)
# Se entra por HTTPS (Tailscale Funnel): la cookie de sesión va marcada Secure.
COOKIE_SECURE=true
# Está en internet: nadie puede crearse cuenta desde /register. Las cuentas
# llegan con import-data.ps1. Para abrirlo un momento: false y reinicia la tarea.
REGISTRATION_CLOSED=true
"@
Write-Utf8NoBom "$InstallDir\.env" $envText
Protect-File "$InstallDir\.env"

# --- 4. Migraciones -----------------------------------------------------------
Write-Host "`n==> Aplicando migraciones"
Invoke-Node $InstallDir @("tools\migrate.mjs", "tools\migrations")

# --- 5. Servicio (tarea programada al iniciar Windows) ------------------------
Write-Host "`n==> Registrando la tarea '$TaskName'"
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$InstallDir\run.cmd`"" -WorkingDirectory $InstallDir
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal `
    -Settings $settings -Description "Servidor web de Nominax (puerto $AppPort, solo local)" -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Wait-AppHealthy

# --- 6. Respaldo diario de la base --------------------------------------------
Write-Host "`n==> Programando respaldo diario (2:45 a. m.)"
$bAction = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$InstallDir\backup.ps1`" -InstallDir `"$InstallDir`""
$bTrigger = New-ScheduledTaskTrigger -Daily -At '2:45am'
Register-ScheduledTask -TaskName $BackupTaskName -Action $bAction -Trigger $bTrigger -Principal $principal `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Description 'pg_dump diario de Nominax' -Force | Out-Null

Write-Host @"

============================================================
 Nominax quedó instalado y corriendo.

   Local:     http://127.0.0.1:$AppPort   (solo desde este servidor)
   Archivos:  $InstallDir
   Logs:      $InstallDir\logs\app.log
   Respaldos: $InstallDir\backups (diario, se guardan 30)

 La base empieza vacía y el registro está cerrado.
 Sigue: cargar tus datos con import-data.ps1 (LEEME.md, paso 4)
 y publicarlo en Tailscale con install-tailscale.ps1 (paso 5).
============================================================
"@
