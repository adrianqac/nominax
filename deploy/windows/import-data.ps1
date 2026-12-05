<#
  Carga en Nominax los datos exportados de otra máquina con deploy/export-data.sh
  (archivo .sql), REEMPLAZANDO lo que haya. Antes saca un respaldo de lo actual.
  Es todo o nada: si falla, la base queda como estaba.

  Uso, en PowerShell como Administrador:
    powershell -ExecutionPolicy Bypass -File .\import-data.ps1 -DataFile C:\deploy\nominax-datos.sql
#>
param(
    [Parameter(Mandatory = $true)][string]$DataFile,
    [string]$InstallDir = 'C:\Nominax'
)

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

$DataFile = (Resolve-Path $DataFile).Path
if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir. Instala primero (LEEME.md, paso 3)." }

Write-Host '==> Respaldo de lo que hay ahora (por si acaso)'
& "$InstallDir\backup.ps1" -InstallDir $InstallDir

Write-Host '==> Deteniendo la app'
Stop-App $InstallDir

try {
    Write-Host '==> Aplicando migraciones (las tablas deben existir antes de cargar)'
    Invoke-Node $InstallDir @("tools\migrate.mjs", "tools\migrations")
    Write-Host "==> Cargando $DataFile"
    Invoke-Node $InstallDir @("tools\import-data.mjs", $DataFile)
} finally {
    Write-Host '==> Arrancando'
    Start-ScheduledTask -TaskName $TaskName
}
Wait-AppHealthy
Write-Host "`nDatos cargados. Entra con las mismas cuentas y contraseñas que usabas en tu computadora."
Write-Host "Borra el archivo de datos cuando ya no lo necesites: $DataFile"
