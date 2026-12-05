<#
  Pone una contraseña nueva a una cuenta de Nominax (si se olvidó) y cierra
  sus sesiones abiertas. Pide la contraseña sin mostrarla.

  Uso, en PowerShell como Administrador:
    powershell -ExecutionPolicy Bypass -File .\set-password.ps1 -Usuario adrian
#>
param(
    [Parameter(Mandatory = $true)][string]$Usuario,
    [string]$InstallDir = 'C:\Nominax'
)

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node
if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir." }

# Instalaciones anteriores a esta herramienta: se arma desde el clon, sin recompilar la app.
$tool = "$InstallDir\tools\set-password.mjs"
if (-not (Test-Path $tool)) {
    $bundler = Join-Path $PSScriptRoot '..\bundle-tools.mjs'
    if (-not (Test-Path $bundler)) { throw "No encuentro $tool. Corre este script desde el clon (deploy\windows) o actualiza con update-from-git.ps1." }
    Write-Host '==> Preparando la herramienta (una sola vez)'
    & node $bundler "$InstallDir\tools"
    if ($LASTEXITCODE -ne 0) { throw 'No pude preparar set-password.mjs.' }
}

function Read-Secret([string]$prompt) {
    $s = Read-Host $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

$p1 = Read-Secret "Contraseña nueva para '$Usuario' (mínimo 8 caracteres)"
$p2 = Read-Secret 'Repítela'
if ($p1 -cne $p2) { throw 'Las contraseñas no coinciden. No se cambió nada.' }

$env:NOMINAX_NEW_PASSWORD = $p1
try {
    Invoke-Node $InstallDir @("tools\set-password.mjs", $Usuario)
} finally {
    Remove-Item Env:\NOMINAX_NEW_PASSWORD -ErrorAction SilentlyContinue
}
