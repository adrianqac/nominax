<#
  Publica Nominax en internet con Tailscale Funnel, igual que Petite Sunshine:
  https://<servidor>.<tailnet>.ts.net:10000, con HTTPS y certificado de Tailscale.
  Funnel solo admite 443, 8443 y 10000. En el servidor, Petite Sunshine usa el
  8443 y Windows (HTTP.sys/IIS) ocupa el 443: desde el propio servidor esa
  dirección da un 404 de Windows. Por eso Nominax va en el 10000. El script se
  niega a seguir si el puerto ya apunta a otra cosa.

  Antes (una vez, ver LEEME.md):
    - Tailscale instalado en el servidor y con sesión iniciada.
    - En https://login.tailscale.com/admin/dns: MagicDNS y "HTTPS Certificates" activados.
    - Funnel permitido para este equipo en la política de acceso (ya lo está si
      Petite Sunshine sale por Funnel).

  Uso, en PowerShell como Administrador:
    powershell -ExecutionPolicy Bypass -File .\install-tailscale.ps1 [-HttpsPort 10000]

  Para quitarlo:  tailscale funnel --https=<puerto> off
#>
param(
    [string]$InstallDir = 'C:\Nominax',
    # Puerto HTTPS público. 8443 = Petite Sunshine; 443 lo ocupa Windows en el servidor.
    [ValidateSet(443, 8443, 10000)]
    [int]$HttpsPort = 10000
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
$current = & $ts funnel status --json 2>$null | Out-String
if ($current.Trim() -and $current.Trim() -ne '{}') {
    $cfg = $current | ConvertFrom-Json
    if ($cfg.TCP."$HttpsPort" -and -not $cfg.TCP."$HttpsPort".HTTPS) {
        throw "El puerto $HttpsPort de Tailscale ya se usa para otra cosa. Revisa 'tailscale funnel status' y elige otro con -HttpsPort."
    }
    $web = $cfg.Web."${dnsName}:$HttpsPort"
    if ($web) {
        $proxies = @($web.Handlers.PSObject.Properties.Value | ForEach-Object { $_.Proxy })
        if ($proxies | Where-Object { $_ -and $_ -ne $target }) {
            throw "El puerto $HttpsPort de Tailscale ya apunta a otra cosa ($($proxies -join ', ')). Revisa 'tailscale funnel status' y elige otro con -HttpsPort."
        }
    }
}

# --- Publicar ------------------------------------------------------------------
Write-Host "`n==> Publicando $target en internet: https://${dnsName}:$HttpsPort (Tailscale Funnel)"
& $ts funnel --bg "--https=$HttpsPort" $target
if ($LASTEXITCODE -ne 0) {
    throw 'tailscale funnel falló. Revisa que "HTTPS Certificates" esté activado en https://login.tailscale.com/admin/dns y que Funnel esté permitido para este equipo en Access controls.'
}

$url = if ($HttpsPort -eq 443) { "https://$dnsName" } else { "https://${dnsName}:$HttpsPort" }
Write-Host -NoNewline 'Comprobando (la primera vez Tailscale saca el certificado y el DNS público tarda unos minutos)'
$ok = $false
for ($i = 0; $i -lt 30 -and -not $ok; $i++) {
    try {
        $r = Invoke-WebRequest "$url/login" -UseBasicParsing -TimeoutSec 10
        if ($r.StatusCode -eq 200) { $ok = $true; Write-Host ' OK'; break }
    } catch { }
    Write-Host -NoNewline '.'
    Start-Sleep -Seconds 3
}
if (-not $ok) {
    Write-Host ''
    Write-Warning "No pude abrirla desde el propio servidor (a veces pasa con Funnel). Pruébala desde el teléfono con datos móviles: $url"
}
Write-Host @"

============================================================
 Nominax en internet:  $url

 Abre esa dirección desde cualquier navegador (no hace falta Tailscale).
 Queda configurado aunque se reinicie el servidor.
 Ver:     tailscale funnel status
 Quitar:  tailscale funnel --https=$HttpsPort off
============================================================
"@
