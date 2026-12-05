# Funciones compartidas por install.ps1, update.ps1, backup.ps1, import-data.ps1 e install-tunnel.ps1.

$ErrorActionPreference = 'Stop'
$TaskName = 'Nominax'
$BackupTaskName = 'Nominax-Respaldo'
$TunnelTaskName = 'Nominax-Tunel'
# Petite Sunshine usa el 3002 en el mismo servidor.
$AppPort = 3003

function Assert-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    $p = New-Object Security.Principal.WindowsPrincipal($id)
    if (-not $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Abre PowerShell como Administrador y vuelve a correr este script.'
    }
}

function Assert-Node {
    $node = Get-Command node -ErrorAction SilentlyContinue
    if (-not $node) { throw 'No encuentro Node.js. Instala Node.js 22 LTS (x64) y abre una nueva ventana de PowerShell.' }
    $v = (& node -v).TrimStart('v').Split('.')
    if ([int]$v[0] -lt 20 -or ([int]$v[0] -eq 20 -and [int]$v[1] -lt 9)) {
        throw "Node.js $(& node -v) es muy viejo: se necesita 20.9 o más nuevo (recomendado 22 LTS)."
    }
    Write-Host "Node.js $(& node -v) OK"
}

function Find-PgBin([string]$exe) {
    $found = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\$exe" -ErrorAction SilentlyContinue |
        Sort-Object { [int]($_.Directory.Parent.Name -replace '\D.*$', '') } -Descending |
        Select-Object -First 1
    if (-not $found) { throw "No encuentro $exe. Instala PostgreSQL 16 para Windows (EDB) primero." }
    return $found.FullName
}

function New-Secret([int]$bytes) {
    $buf = New-Object byte[] $bytes
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
    return -join ($buf | ForEach-Object { $_.ToString('x2') })
}

# UTF-8 sin BOM: con BOM, Node leería la primera variable con un carácter invisible.
function Write-Utf8NoBom([string]$path, [string]$text) {
    [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding($false)))
}

# Solo Administradores y SYSTEM pueden leer el archivo (secretos).
function Protect-File([string]$path) {
    & icacls $path /inheritance:r /grant:r '*S-1-5-32-544:F' '*S-1-5-18:F' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No pude restringir los permisos de $path" }
}

function Read-EnvFile([string]$path) {
    $vars = @{}
    foreach ($line in Get-Content $path) {
        if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
        $i = $line.IndexOf('=')
        $vars[$line.Substring(0, $i).Trim()] = $line.Substring($i + 1).Trim().Trim('"')
    }
    return $vars
}

function Invoke-Node([string]$installDir, [string[]]$nodeArgs) {
    Push-Location $installDir
    try {
        & node "--env-file=$installDir\.env" @nodeArgs
        if ($LASTEXITCODE -ne 0) { throw "Falló: node $($nodeArgs -join ' ')" }
    } finally { Pop-Location }
}

# Copia una carpeta completa. robocopy y no Copy-Item: node_modules tiene rutas de
# más de 260 caracteres. robocopy devuelve 0-7 cuando todo salió bien.
function Copy-Tree([string]$from, [string]$to) {
    robocopy $from $to /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Falló la copia de $from a $to (robocopy $LASTEXITCODE)" }
    $global:LASTEXITCODE = 0
}

# Borra una carpeta aunque tenga rutas muy largas: la vacía con robocopy /MIR.
function Remove-Tree([string]$dir) {
    if (-not (Test-Path $dir)) { return }
    $empty = Join-Path $env:TEMP ("vacio-" + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $empty | Out-Null
    robocopy $empty $dir /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    Remove-Item $dir, $empty -Recurse -Force
    $global:LASTEXITCODE = 0
}

function Stop-App([string]$installDir) {
    $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($task) { Stop-ScheduledTask -TaskName $TaskName }
    # Por si quedó algún node huérfano de esta instalación (nunca los de Petite Sunshine).
    $serverJs = Join-Path $installDir 'app\server.js'
    Get-CimInstance Win32_Process -Filter "Name = 'node.exe' OR Name = 'cmd.exe'" |
        Where-Object { $_.CommandLine -and ($_.CommandLine -like "*$serverJs*" -or $_.CommandLine -like "*$installDir\run.cmd*") } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}

function Wait-AppHealthy {
    Write-Host -NoNewline 'Esperando a que la app responda'
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $r = Invoke-WebRequest "http://127.0.0.1:$AppPort/login" -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -eq 200) { Write-Host ' OK'; return }
        } catch { }
        Write-Host -NoNewline '.'
        Start-Sleep -Seconds 2
    }
    Write-Host ''
    throw "La app no respondió en http://127.0.0.1:$AppPort. Revisa logs\app.log."
}
