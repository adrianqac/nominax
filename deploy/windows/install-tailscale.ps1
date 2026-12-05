<#
  Publica Nominax dentro de tu red de Tailscale (Tailscale Serve): solo entran
  tus dispositivos conectados a Tailscale, con HTTPS y certificado de Tailscale.
  Petite Sunshine ya usa Tailscale en el mismo servidor (puerto 443): Nominax va
  en otro puerto HTTPS del mismo nombre (8443), así no se tocan. El script se
  niega a seguir si ese puerto ya apunta a otra cosa.

  Antes (una vez, ver LEEME.md):
    - Tailscale instalado en el servidor y con sesión iniciada.
    - En https://login.tailscale.com/admin/dns: MagicDNS y "HTTPS Certificates" activados.

  Uso, en PowerShell como Administrador:
    powershell -ExecutionPolicy Bypass -File .\install-tailscale.ps1 [-HttpsPort 8443]

  Para quitarlo:  tailscale serve --https=<puerto> off
#>
param(
    [string]$InstallDir = 'C:\Nominax',
    # Puerto HTTPS en el nombre del servidor dentro de Tailscale. El 443 es de
    # Petite Sunshine. Si el 8443 estuviera ocupado, prueba con 10000.
    [int]$HttpsPort = 8443
)

. "$PSScriptRoot\common.ps1"
Assert-Admin
if (-not (Test-Path "$InstallDir\.env")) { throw "No hay instalación en $InstallDir. Instala Nominax primero." }

# --- tailscale.exe ---------------------------------------------------------------
$ts = @(
    (Get-Command tailscale -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
    "$env:ProgramFiles\Tailscale\tailscale.exe",
    "${env:ProgramFiles(x86)}\Tailscale\tailscale.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $ts) { throw 'No encuentro tailscale.exe. Instala Tailscale para Windows (https://tailscale.com/download/windows), inicia sesión y vuelve a correr este script.' }
Write-Host "Tailscale: $ts"

$status = & $ts status --json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $status.BackendState -ne 'Running') {
    throw "Tailscale no está conectado (estado: $($status.BackendState)). Abre Tailscale, inicia sesión y vuelve a intentarlo."
}
$dnsName = "$($status.Self.DNSName)".TrimEnd('.')
if (-not $dnsName) { throw 'Este equipo no tiene nombre de MagicDNS. Activa MagicDNS en https://login.tailscale.com/admin/dns.' }

# --- ¿El puerto ya lo usa otra cosa? -------------------------------------------
$target = "http://127.0.0.1:$AppPort"
$current = & $ts serve status --json 2>$null | Out-String
if ($current.Trim() -and $current.Trim() -ne '{}') {
    $cfg = $current | ConvertFrom-Json
    if ($cfg.TCP."$HttpsPort" -and -not $cfg.TCP."$HttpsPort".HTTPS) {
        throw "El puerto $HttpsPort de Tailscale ya se usa para otra cosa. Usa otro: -HttpsPort 10000"
    }
    $web = $cfg.Web."${dnsName}:$HttpsPort"
    if ($web) {
        $proxies = @($web.Handlers.PSObject.Properties.Value | ForEach-Object { $_.Proxy })
        if ($proxies | Where-Object { $_ -and $_ -ne $target }) {
            throw "El puerto $HttpsPort de Tailscale Serve ya apunta a otra cosa ($($proxies -join ', ')). Usa otro: -HttpsPort 10000"
        }
    }
}

# --- Publicar ------------------------------------------------------------------
Write-Host "`n==> Publicando $target en https://${dnsName}:$HttpsPort (solo tu red de Tailscale)"
& $ts serve --bg "--https=$HttpsPort" $target
if ($LASTEXITCODE -ne 0) {
    throw 'tailscale serve falló. Revisa que "HTTPS Certificates" esté activado en https://login.tailscale.com/admin/dns.'
}

$url = if ($HttpsPort -eq 443) { "https://$dnsName" } else { "https://${dnsName}:$HttpsPort" }
Write-Host -NoNewline 'Comprobando (la primera vez Tailscale saca el certificado, puede tardar)'
for ($i = 0; $i -lt 30; $i++) {
    try {
        $r = Invoke-WebRequest "$url/login" -UseBasicParsing -TimeoutSec 10
        if ($r.StatusCode -eq 200) { Write-Host ' OK'; break }
    } catch { }
    Write-Host -NoNewline '.'
    Start-Sleep -Seconds 3
}
Write-Host @"

============================================================
 Nominax en Tailscale:  $url

 Entra desde cualquier dispositivo con Tailscale y tu misma cuenta.
 Queda configurado aunque se reinicie el servidor.
 Ver:     tailscale serve status
 Quitar:  tailscale serve --https=$HttpsPort off
============================================================
"@
