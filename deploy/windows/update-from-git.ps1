<#
  Instala o actualiza Nominax a la última versión del repositorio de git.
  Corre directo desde el clon del repositorio en el servidor.

  1. git pull de la rama actual (solo avance rápido; nunca mezcla ni pisa nada).
  2. npm ci, pruebas y build de Next.js en el propio servidor.
  3. Arma el paquete (app, tools, scripts) en -StageDir.
  4. Primera vez (-Install): install.ps1. Si no: update.ps1 (respaldo, reemplazo,
     migraciones y arranque).

  Uso, en PowerShell como Administrador, desde la carpeta del clon:
    powershell -ExecutionPolicy Bypass -File .\deploy\windows\update-from-git.ps1 [-Install]

  -SkipPull   compila lo que ya está en el clon, sin bajar nada.
  -SkipTests  no corre las pruebas (no recomendado).
#>
param(
    [string]$InstallDir = 'C:\Nominax',
    # Ruta corta a propósito: Windows limita las rutas a 260 caracteres.
    [string]$StageDir = 'C:\deploy\nominax-windows',
    [switch]$Install,
    [switch]$SkipPull,
    [switch]$SkipTests
)

. "$PSScriptRoot\common.ps1"
Assert-Admin
Assert-Node

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw 'No encuentro git. Instala Git for Windows (x64) y abre una nueva ventana de PowerShell.'
}
$installed = Test-Path "$InstallDir\.env"
if ($Install -and $installed) { throw "Ya hay una instalación en $InstallDir. Corre este script sin -Install para actualizarla." }
if (-not $Install -and -not $installed) { throw "No hay instalación en $InstallDir. La primera vez corre este script con -Install." }

$Repo = (Resolve-Path "$PSScriptRoot\..\..").Path
if ((Test-Path $InstallDir) -and $Repo -eq (Resolve-Path $InstallDir).Path) {
    throw 'El clon del repositorio no puede ser la carpeta de la instalación. Clónalo aparte, p. ej. en C:\deploy\nominax.'
}

function Invoke-Checked([string]$what, [scriptblock]$cmd) {
    & $cmd
    if ($LASTEXITCODE -ne 0) { throw "Falló: $what (código $LASTEXITCODE)" }
}

Push-Location $Repo
try {
    if (-not $SkipPull) {
        Write-Host '==> Bajando la última versión (git pull)'
        # Si alguien editó archivos dentro del clon, mejor detenerse que mezclar a ciegas.
        $dirty = git status --porcelain --untracked-files=no
        if ($dirty) { throw "El clon tiene cambios locales; revísalos con 'git status' antes de actualizar:`n$dirty" }
        $before = (Get-FileHash $PSCommandPath).Hash
        Invoke-Checked 'git pull' { git pull --ff-only }
        # PowerShell ya leyó este script antes del pull: si el pull lo cambió,
        # se vuelve a lanzar la versión nueva (sin repetir el pull).
        if ((Get-FileHash $PSCommandPath).Hash -ne $before) {
            Write-Host '==> Este script cambió con el pull; se vuelve a lanzar la versión nueva'
            $again = @{ InstallDir = $InstallDir; StageDir = $StageDir; SkipPull = $true }
            if ($Install) { $again.Install = $true }
            if ($SkipTests) { $again.SkipTests = $true }
            & $PSCommandPath @again
            return
        }
    }
    Write-Host "Versión a instalar: $(git log -1 --format='%h %s (%ci)')"

    $env:NEXT_TELEMETRY_DISABLED = '1'

    Write-Host '==> Instalando dependencias (npm ci)'
    Invoke-Checked 'npm ci' { npm ci --no-audit --no-fund }

    if (-not $SkipTests) {
        Write-Host '==> Pruebas'
        Invoke-Checked 'npm test' { npm test --silent }
    }

    Write-Host '==> Build de Next.js (standalone)'
    Invoke-Checked 'npm run build' { npm run build }

    $Out = $StageDir
    Write-Host "==> Armando $Out"
    Remove-Tree $Out
    $App = Join-Path $Out 'app'
    Copy-Tree "$Repo\.next\standalone" $App
    Copy-Tree "$Repo\.next\static" "$App\.next\static"
    # public\ puede no existir: git no guarda carpetas vacías.
    if (Test-Path "$Repo\public") { Copy-Tree "$Repo\public" "$App\public" }

    # En el servidor solo hace falta esto; el rastreo de Next puede arrastrar
    # otros archivos del proyecto.
    $keep = @('server.js', '.next', 'node_modules', 'public', 'package.json')
    Get-ChildItem $App -Force | Where-Object { $keep -notcontains $_.Name } | ForEach-Object {
        if ($_.PSIsContainer) { Remove-Tree $_.FullName } else { Remove-Item $_.FullName -Force }
    }
    Remove-Tree "$App\.next\cache"

    Write-Host '==> Empaquetando scripts de base de datos'
    Invoke-Checked 'bundle-tools' { node "$Repo\deploy\bundle-tools.mjs" (Join-Path $Out 'tools') }

    Copy-Item "$Repo\deploy\windows\*.ps1", "$Repo\deploy\windows\*.cmd", "$Repo\deploy\windows\LEEME.md" $Out
} finally {
    Pop-Location
}

if ($Install) {
    & "$Out\install.ps1" -InstallDir $InstallDir
} else {
    & "$Out\update.ps1" -InstallDir $InstallDir
}
