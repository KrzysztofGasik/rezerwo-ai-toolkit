---
name: env-preflight
description: "Sprawdza środowisko przed pracą w repozytorium JS/TS – w świeżym worktree, po merge'u gałęzi bazowej, przed commitem, pushem albo PR-em. Sprawdza node i menedżer pakietów w PATH, wersję pnpm względem packageManager, zależności względem lockfile'a, gh w sandboxie, usługi za VPN i fork. Tylko odczyt; zwraca tabelę Sprawdzenie / Stan / Obejście. Użyj, gdy użytkownik prosi o preflight, sprawdzenie środowiska albo pyta, czy może commitować, a także po błędach „pnpm: command not found” w hooku, innej wersji pnpm niż przypięta, „token is invalid” z gh w sandboxie albo 403 z usługi wewnętrznej."
allowed-tools: Read, Glob, Grep, Bash(command -v:*), Bash(node -v), Bash(pnpm -v), Bash(npm -v), Bash(npm ls:*), Bash(cmp:*), Bash(gh auth status:*), Bash(gh pr view:*), Bash(gh repo view:*)
---

# Preflight środowiska

Sprawdzasz środowisko, zanim coś padnie w połowie pracy: hook pre-commit, instalacja, push albo CI.
Każde sprawdzenie kończy się stanem, a blokada – konkretnym obejściem.

## Zasady

- Tylko odczyt. Niczego nie instalujesz i nie zmieniasz PATH, konfiguracji, ustawień sandboxa ani
  plików repozytorium. Obejście podajesz jako komendę dla użytkownika.
- Nie podajesz wyniku, którego nie zmierzyłeś. Gdy nie możesz uruchomić komendy (brak powłoki,
  odmowa uprawnień), stan to `nie sprawdzono`, a w kolumnie „Obejście” stoi komenda do uruchomienia.
- Komendy uruchamiasz w katalogu głównym repozytorium, nie przez `-C` ani `--prefix` z innego
  katalogu (powód w punkcie 2).
- Nie proponujesz pominięcia hooków (`--no-verify`, `HUSKY=0`) ani wyłączenia sprawdzenia wersji
  (`--pm-on-fail=ignore`). To omija blokadę, a jej nie usuwa.
- Gdy komenda musi wyjść poza sandbox, nie obchodzisz blokady sam: podajesz komendę użytkownikowi
  i nazywasz przyczynę.

## Sprawdzenia

1. **Node i menedżer pakietów w PATH.** Menedżer odczytaj z pola `packageManager` w `package.json`,
   a bez niego z lockfile'a (`pnpm-lock.yaml` → pnpm, `package-lock.json` → npm). Uruchom
   `command -v node` i `command -v <menedżer>` osobno: `command -v node pnpm` przy braku jednego
   narzędzia kończy się kodem 1 i nie mówi, którego brakuje.
   Brak → `blokada`. Hook dziedziczy PATH procesu, który uruchomił `git commit`. Agent, IDE i
   aplikacje okienkowe często startują bez pliku startowego powłoki interaktywnej (`.zshrc`,
   `.bashrc`), w którym ładuje się nvm, fnm albo volta. Dlatego w terminalu pnpm działa, a w hooku
   nie. Obejście: załaduj menedżer wersji Node w powłoce, z której idzie commit, albo dopisz katalog
   `bin` aktywnej wersji Node na początek PATH.

2. **Wersja pnpm względem `packageManager`.** Odczytaj pole, np. `pnpm@12.6.0+sha512.…`, i odetnij
   `pnpm@` oraz sufiks od `+`. Porównaj z `pnpm -v` uruchomionym w katalogu repozytorium. Rozjazd →
   `blokada`. Corepack wybiera wersję pnpm według `package.json` w bieżącym katalogu. Dlatego
   `pnpm -C <repo> …` uruchomione z innego katalogu dostaje domyślną wersję corepacka, a pnpm odmawia
   pracy, bo nie zgadza się ona z `packageManager`. Obejście: uruchamiaj pnpm z katalogu
   repozytorium. Brak pola albo projekt na npm → `n/d`.

3. **Zależności względem lockfile'a.**
   - pnpm: brak `node_modules/` → `blokada` („brak instalacji”). Gdy
     `cmp -s pnpm-lock.yaml node_modules/.pnpm/lock.yaml` kończy się kodem różnym od 0 → `blokada`
     („zależności starsze niż lockfile albo instalacja częściowa”). Obejście:
     `pnpm install --frozen-lockfile` w katalogu repozytorium, w każdym worktree, do którego wszedł
     merge.
   - npm: gdy `npm ls --depth=0` kończy się kodem różnym od 0 (`missing`, `invalid`) → `blokada`.
     Obejście: `npm ci`.
   - Brak `package.json` → `n/d`.

   Nieaktualne zależności po merge'u wyglądają jak błąd konfiguracji: lint albo hook pada na
   brakującym pakiecie lub regule pluginu. Zanim zaczniesz poprawiać konfigurację, sprawdź ten punkt.

4. **`gh` i sieć.** Uruchom `gh auth status`. W sandboxie albo za proxy odmowa połączenia potrafi
   wyglądać jak zły token: `gh` wypisuje „The token in keyring is invalid”, a narzędzie zgłasza
   zablokowany host `api.github.com`. Taki wynik w sandboxie to `nie sprawdzono`, a nie „token
   nieważny”. Obejście: użytkownik uruchamia `gh auth status` w zwykłym terminalu, poza sandboxem.
   Dopiero błąd tokenu stamtąd oznacza ponowne logowanie, więc wcześniej nie proponuj
   `gh auth login`.

5. **Usługi za VPN** – tylko wtedy, gdy praca ich wymaga, np. analiza jakości kodu na firmowym
   serwerze. Sam ich nie odpytujesz. Odpowiedź 403 z HTML-em strony wyzwania (np. Cloudflare)
   zamiast JSON-a oznacza brak VPN, a nie zły token ani zepsutego klienta. Obejście: zapytaj
   o VPN i powtórz po potwierdzeniu. Nie ponawiaj w pętli i nie pomijaj tej bramki po cichu.
   Usługa niepotrzebna → `n/d`.

6. **Fork** – gdy praca kończy się PR-em. Z istniejącym PR-em: `gh pr view --json isCrossRepository`.
   Bez PR-a ustal repozytorium źródłowe (cel push; gdy jest nieznane, zapytaj użytkownika),
   a następnie uruchom `gh repo view OWNER/REPO --json isFork,parent`, zastępując `OWNER/REPO`
   nazwą tego repozytorium. Fork → `uwaga`: workflowy `pull_request` z forka
   mogą czekać na zatwierdzenie albo w ogóle się nie uruchomić. Obejście: po otwarciu PR-a sprawdź
   `gh pr checks` przed merge'em. Brak checków nie oznacza zielonego CI.

## Wynik

Tabela z wierszem na każde sprawdzenie, w tej kolejności:

| Sprawdzenie | Stan | Obejście |
|---|---|---|
| Node i menedżer w PATH | gotowe | – |
| Wersja pnpm vs `packageManager` | blokada | uruchamiaj pnpm z katalogu repozytorium, nie przez `-C` |
| Zależności vs lockfile | n/d | – |

Stan to jedno z: `gotowe`, `blokada`, `uwaga`, `n/d`, `nie sprawdzono`. Pod tabelą napisz jedno
zdanie: czy można iść dalej (żadnej blokady), a jeśli nie – co odblokować najpierw.
