[CmdletBinding()] param([Parameter(Mandatory=$true,Position=0)][ValidateSet('api','web','all')][string]$Part)
$ErrorActionPreference = 'Stop'; $Root = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path "$Root/.env")) { Copy-Item "$Root/.env.example" "$Root/.env" }
function Invoke-Checked([string]$Command, [string[]]$Arguments) { & $Command @Arguments; if ($LASTEXITCODE -ne 0) { throw "$Command zakończyło się kodem $LASTEXITCODE" } }
function Require-Command([string]$Name) { if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) { throw "Brak wymaganego narzędzia: $Name" } }
function Require-Dotnet { Require-Command dotnet; $sdks = @(& dotnet --list-sdks 2>$null); $runtimes = @(& dotnet --list-runtimes 2>$null); $hasSdk = $sdks | Where-Object { $_ -match '^10\.' }; $hasRuntime = $runtimes | Where-Object { $_ -match '^Microsoft\.NETCore\.App 10\.' }; $hasAspNetRuntime = $runtimes | Where-Object { $_ -match '^Microsoft\.AspNetCore\.App 10\.' }; if (-not ($hasSdk -and $hasRuntime -and $hasAspNetRuntime)) { $foundSdks = if ($sdks) { ($sdks | ForEach-Object { ($_ -split ' ')[0] }) -join ' ' } else { 'brak' }; $foundRuntimes = if ($runtimes) { ($runtimes | ForEach-Object { $parts = $_ -split ' '; "$($parts[0]) $($parts[1])" }) -join '; ' } else { 'brak' }; throw "Wymagane są .NET SDK 10 oraz środowiska uruchomieniowe .NET 10 i ASP.NET Core 10. Zainstalowane SDK: $foundSdks. Zainstalowane runtime'y: $foundRuntimes. Pobierz SDK 10: https://dotnet.microsoft.com/download/dotnet/10.0 (Windows: winget install Microsoft.DotNet.SDK.10)" } }
function Require-Node { Require-Command node; Require-Command npm; $major = [int](& node -p 'process.versions.node.split(/[.]/)[0]'); if ($major -lt 22) { throw "Wymagany Node.js 22 lub nowszy, zainstalowany: $(& node --version). Pobierz: https://nodejs.org/ (Windows: winget install OpenJS.NodeJS.LTS)" } }
function Initialize-Db([string]$Environment, [string]$Database) {
    $log = Join-Path ([IO.Path]::GetTempPath()) ("rezerwo-api-{0}.log" -f [guid]::NewGuid()); $errorLog = "$log.err"
    try {
        $env:ConnectionStrings__Default = "Data Source=$Database"; $env:ASPNETCORE_ENVIRONMENT = 'Development'
        $process = Start-Process dotnet -ArgumentList @('run','--project',"$Root/api/src/Rezerwo.Api",'--no-build') -WorkingDirectory $Root -RedirectStandardOutput $log -RedirectStandardError $errorLog -PassThru
        for ($i = 0; $i -lt 60; $i++) {
            Start-Sleep -Seconds 1
            if (Select-String -Path $log -Pattern 'Now listening on:' -Quiet) { Stop-Process -Id $process.Id -Force; return }
            if ($process.HasExited) { Get-Content $log, $errorLog | Write-Error; throw "API nie uruchomiło się podczas inicjalizacji $Environment" }
        }
        throw "API nie uruchomiło się podczas inicjalizacji $Environment"
    } finally { if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id -Force }; Remove-Item $log, $errorLog -Force -ErrorAction SilentlyContinue }
}
function Setup-Api { if (-not (Test-Path "$Root/api")) { if ($Part -eq 'all') { Write-Host 'Pomijam api (brak katalogu)'; return }; throw 'Brak katalogu api' }; Require-Dotnet; Invoke-Checked dotnet @('restore',"$Root/api/Rezerwo.sln"); Invoke-Checked dotnet @('build',"$Root/api/Rezerwo.sln",'--no-restore'); Invoke-Checked dotnet @('build',"$Root/api/tools/DbAdmin/DbAdmin.csproj"); Push-Location $Root; try { Invoke-Checked dotnet @('run','--project','api/tools/DbAdmin','--no-build','--','validate-config') } finally { Pop-Location }; Initialize-Db dev "$Root/dev.db"; Initialize-Db prod "$Root/prod.db" }
function Setup-Web { if (-not (Test-Path "$Root/web")) { if ($Part -eq 'all') { Write-Host 'Pomijam web (brak katalogu)'; return }; throw 'Brak katalogu web' }; Require-Node; Push-Location "$Root/web"; try { Invoke-Checked npm @('ci') } finally { Pop-Location } }
if ($Part -in @('api','all')) { Setup-Api }; if ($Part -in @('web','all')) { Setup-Web }; Write-Host "Przygotowanie zakończone: $Part"
