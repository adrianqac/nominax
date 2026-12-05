<#
  Deja corriendo el túnel de Cloudflare de Nominax, aparte del de Petite Sunshine.

  Windows solo admite un servicio "cloudflared" por máquina (ya lo usa Petite
  Sunshine), así que este túnel corre como tarea programada "Nominax-Tunel",
  igual que la app: arranca con Windows y se reinicia si se cae.

  Antes: crea el túnel en Cloudflare y copia su token (LEEME.md, paso 4).

  Uso, en PowerShell como Administrador:
    powershell -ExecutionPolicy Bypass -File .\install-tunnel.ps1
#>
param([string]$InstallDir = 'C:\Nominax')

. "$PSScriptRoot\common.ps1"
Assert-Admin
if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir. Usa install.ps1 primero." }

# --- cloudflared.exe ----------------------------------------------------------
$candidates = @(
    (Get-Command cloudflared -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
    "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe",
    "$env:ProgramFiles\cloudflared\cloudflared.exe"
) | Where-Object { $_ -and (Test-Path $_) }
$cloudflared = $candidates | Select-Object -First 1
if (-not $cloudflared) {
    throw 'No encuentro cloudflared.exe. Instala el .msi de Cloudflare (Windows 64-bit) y vuelve a correr este script.'
}
Write-Host "cloudflared: $cloudflared"

# --- Token ----------------------------------------------------------------------
$secure = Read-Host 'Pega el token del túnel de Nominax (o el comando completo "cloudflared.exe service install ...")' -AsSecureString
$token = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()
# Si pegaron el comando entero, nos quedamos con la última palabra (el token).
$token = ($token -split '\s+')[-1]
if ($token.Length -lt 50) { throw 'Eso no parece un token de túnel (es demasiado corto).' }

# --- Archivos -------------------------------------------------------------------
Write-Host "`n==> Guardando el token en $InstallDir"
Write-Utf8NoBom "$InstallDir\tunnel-token.txt" $token
Protect-File "$InstallDir\tunnel-token.txt"
Write-Utf8NoBom "$InstallDir\cloudflared-path.txt" $cloudflared

$existing = Get-ScheduledTask -TaskName $TunnelTaskName -ErrorAction SilentlyContinue
if ($existing) {
    # Hay que detenerlo antes de pisar tunnel.cmd: cmd.exe lee el archivo mientras corre.
    Stop-ScheduledTask -TaskName $TunnelTaskName
    # Solo el cloudflared que lanzó tunnel.cmd; el servicio de Petite Sunshine no se toca.
    $cmds = @(Get-CimInstance Win32_Process -Filter "Name = 'cmd.exe'" |
        Where-Object { $_.CommandLine -like "*$InstallDir\tunnel.cmd*" })
    $cmdIds = $cmds | ForEach-Object { $_.ProcessId }
    Get-CimInstance Win32_Process -Filter "Name = 'cloudflared.exe'" |
        Where-Object { $cmdIds -contains $_.ParentProcessId } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    $cmds | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}
Copy-Item "$PSScriptRoot\tunnel.cmd" $InstallDir -Force

# --- Tarea programada -----------------------------------------------------------
Write-Host "==> Registrando la tarea '$TunnelTaskName'"
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$InstallDir\tunnel.cmd`"" -WorkingDirectory $InstallDir
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $TunnelTaskName -Action $action -Trigger $trigger -Principal $principal `
    -Settings $settings -Description 'Túnel de Cloudflare de Nominax' -Force | Out-Null
Start-ScheduledTask -TaskName $TunnelTaskName

Write-Host -NoNewline 'Esperando a que el túnel se conecte'
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 2
    if ((Test-Path "$InstallDir\logs\tunnel.log") -and
        (Select-String -Path "$InstallDir\logs\tunnel.log" -Pattern 'Registered tunnel connection' -Quiet)) {
        Write-Host ' OK'
        Write-Host "`nListo. Abre tu dominio de Nominax (el Public Hostname del paso 4) y debería salir el login."
        return
    }
    Write-Host -NoNewline '.'
}
Write-Host ''
Write-Warning "No vi la conexión todavía. Revisa: Get-Content $InstallDir\logs\tunnel.log -Tail 30"
