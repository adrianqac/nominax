<#
  Actualiza una instalación existente con un paquete nuevo.
  Conserva .env, el token del túnel, logs y respaldos.

  Uso, en PowerShell como Administrador, desde la carpeta del paquete NUEVO
  (update-from-git.ps1 lo llama solo):
    powershell -ExecutionPolicy Bypass -File .\update.ps1
#>
param([string]$InstallDir = 'C:\Nominax')

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir. Usa install.ps1." }
if ((Resolve-Path $PSScriptRoot).Path -eq (Resolve-Path $InstallDir).Path) {
    throw 'Corre update.ps1 desde la carpeta del paquete nuevo, no desde la instalación.'
}

Write-Host '==> Respaldo de la base antes de actualizar'
& "$PSScriptRoot\backup.ps1" -InstallDir $InstallDir

Write-Host '==> Deteniendo la app'
Stop-App $InstallDir

Write-Host '==> Reemplazando archivos (la versión anterior queda en app.prev)'
Remove-Tree "$InstallDir\app.prev"
Remove-Tree "$InstallDir\tools.prev"
Rename-Item "$InstallDir\app" 'app.prev'
Rename-Item "$InstallDir\tools" 'tools.prev'
Copy-Tree "$PSScriptRoot\app" "$InstallDir\app"
Copy-Tree "$PSScriptRoot\tools" "$InstallDir\tools"
Copy-Item "$PSScriptRoot\run.cmd", "$PSScriptRoot\common.ps1", "$PSScriptRoot\backup.ps1", "$PSScriptRoot\update.ps1", "$PSScriptRoot\import-data.ps1", "$PSScriptRoot\set-password.ps1" $InstallDir -Force

Write-Host '==> Aplicando migraciones'
Invoke-Node $InstallDir @("tools\migrate.mjs", "tools\migrations")

Write-Host '==> Arrancando'
Start-ScheduledTask -TaskName $TaskName
Wait-AppHealthy
Write-Host "`nActualizado. Si algo sale mal: detén la tarea, renombra app.prev -> app y restaura el último respaldo de $InstallDir\backups."
