#!/usr/bin/env bash
set -euo pipefail
usage() { echo "Użycie: $0 api|web|all" >&2; exit 2; }
[[ $# -eq 1 ]] || usage; part=$1
case "$part" in api|web|all) ;; *) usage ;; esac
root=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
[[ -f "$root/.env" ]] || cp "$root/.env.example" "$root/.env"
require_command() { command -v "$1" >/dev/null 2>&1 || { echo "Brak wymaganego narzędzia: $1" >&2; return 1; }; }
require_dotnet() {
    require_command dotnet || return 1
    local sdks runtimes
    sdks=$(dotnet --list-sdks 2>/dev/null || true)
    runtimes=$(dotnet --list-runtimes 2>/dev/null || true)
    if ! grep -qE '^10\.' <<<"$sdks" ||
       ! grep -qE '^Microsoft\.NETCore\.App 10\.' <<<"$runtimes" ||
       ! grep -qE '^Microsoft\.AspNetCore\.App 10\.' <<<"$runtimes"; then
        echo "Wymagane są .NET SDK 10 oraz środowiska uruchomieniowe .NET 10 i ASP.NET Core 10." >&2
        echo "Zainstalowane SDK: $(awk '{print $1}' <<<"$sdks" | paste -sd ' ' - | sed 's/^$/brak/')" >&2
        echo "Zainstalowane runtime'y: $(awk '{print $1 " " $2}' <<<"$runtimes" | paste -sd ';' - | sed 's/^$/brak/')" >&2
        echo "Pobierz SDK 10: https://dotnet.microsoft.com/download/dotnet/10.0 (macOS: brew install --cask dotnet-sdk@10)" >&2
        return 1
    fi
}
require_node() {
    require_command node || return 1; require_command npm || return 1
    local major; major=$(node -p 'process.versions.node.split(".")[0]')
    if (( major < 22 )); then
        echo "Wymagany Node.js 22 lub nowszy, zainstalowany: $(node --version). Pobierz: https://nodejs.org/ (macOS: brew install node@22)" >&2
        return 1
    fi
}
initialize_db() {
    local environment=$1 database=$2 log pid i
    log=$(mktemp)
    (cd "$root" && export ConnectionStrings__Default="Data Source=$database" ASPNETCORE_ENVIRONMENT=Development && \
        exec dotnet run --project "$root/api/src/Rezerwo.Api" --no-build >"$log" 2>&1) &
    pid=$!
    for i in {1..60}; do
        if grep -q 'Now listening on:' "$log"; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; rm -f "$log"; return 0; fi
        if ! kill -0 "$pid" 2>/dev/null; then cat "$log" >&2; rm -f "$log"; return 1; fi
        sleep 1
    done
    echo "API nie uruchomiło się podczas inicjalizacji $environment" >&2
    cat "$log" >&2; kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; rm -f "$log"
    return 1
}
setup_api() {
    [[ -d "$root/api" ]] || { if [[ "$part" == all ]]; then echo 'Pomijam api (brak katalogu)'; return; else echo 'Brak katalogu api' >&2; return 1; fi; }
    require_dotnet
    dotnet restore "$root/api/Rezerwo.sln"
    dotnet build "$root/api/Rezerwo.sln" --no-restore
    dotnet build "$root/api/tools/DbAdmin/DbAdmin.csproj"
    (cd "$root" && dotnet run --project api/tools/DbAdmin --no-build -- validate-config)
    initialize_db dev "$root/dev.db"
    initialize_db prod "$root/prod.db"
}
setup_web() {
    [[ -d "$root/web" ]] || { if [[ "$part" == all ]]; then echo 'Pomijam web (brak katalogu)'; return; else echo 'Brak katalogu web' >&2; return 1; fi; }
    require_node
    (cd "$root/web" && npm ci)
}
case "$part" in api) setup_api ;; web) setup_web ;; all) setup_api; setup_web ;; esac
echo "Przygotowanie zakończone: $part"
