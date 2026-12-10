# Jak poprawić albo dodać skill

Na warsztacie najczęściej **poprawiasz istniejący skill** `rez-*`. Wtedy zmieniasz tylko jego
`SKILL.md` (i ewentualnie `evals/cases.yaml`), a eval porówna twoją wersję z wersją z `main`.
Nowy skill dodajesz tak samo, tylko w nowym katalogu.

## 1. Fork i gałąź

Zrób fork `jploskonka/rezerwo-ai-toolkit` na GitHubie. Sklonuj go i utwórz gałąź:

```bash
git clone https://github.com/<twoj-login>/rezerwo-ai-toolkit.git
cd rezerwo-ai-toolkit
git switch -c skill/<twoje-imie>-<nazwa-skilla>
```

## 2. Katalog skilla

```
plugins/rezerwo-skills/skills/<nazwa-skilla>/
├── SKILL.md
└── evals/cases.yaml
```

Nazwa katalogu: małe litery, cyfry i myślniki.

### `SKILL.md`

- Frontmatter YAML z polami:
  - `name` – równe nazwie katalogu,
  - `description` – do 1024 znaków: co skill robi **i kiedy go użyć**. Model decyduje o uruchomieniu
    skilla wyłącznie na podstawie tego pola – używaj słów, których użyje osoba prosząca o pomoc.
  - `allowed-tools` (opcjonalnie) – bez gołego `Bash` i `Bash(*)`; jeśli skill potrzebuje powłoki,
    zawęź ją, np. `Bash(git log:*)`.
- Treść do 500 linii. Bez hooków, skryptów, plików wykonywalnych i katalogu `.claude/`.
- Bez adresów URL spoza listy dozwolonych w `scripts/lint-skill.mjs`.

### `evals/cases.yaml`

Od 2 do 3 przypadków:

```yaml
cases:
  - id: krotka-nazwa
    fixture: mini-app            # katalog w fixtures/
    setup: refund-change         # opcjonalnie: łatka z fixtures/mini-app/patches/ – trafia do changes.diff
    with_skills: [rez-plan]      # opcjonalnie: inne skille z pluginu potrzebne w przebiegu (np. ogniwa
                                 # orkiestratora); zawsze w wersji z main, w obu wariantach
    prompt: "Polecenie tak, jak napisałby je człowiek."
    output: .plans/T-201.md      # opcjonalnie: oceniany jest ten plik (albo "@diff" – zmiany w kodzie),
                                 # domyślnie końcowa odpowiedź modelu
    checks:                      # deterministyczne, liczone skryptem
      - type: contains           # contains | not_contains | regex | max_chars
        value: "## Sekcja"
      - type: regex
        value: "^\\[[a-z]+\\] "
        flags: "m"
        description: "Opis checka do raportu"
    rubric:                      # oceniane przez sędziego, 0–2 pkt za kryterium
      - "Konkretne, sprawdzalne kryterium"
```

**Wskazówka:** model bez skilla zwykle dobrze radzi sobie z treścią merytoryczną. Skill daje
przewagę tam, gdzie wnosi wiedzę, której model nie ma: konwencje zespołu, wymagany format, sekcje,
kolejność, limity. Tego dotyczą checki – inaczej eval pokaże „brak poprawy”, nawet jeśli skill jest dobry.

Fixture `mini-app` zawiera moduł zwrotów za rezerwacje sal, kryteria akceptacji w `kryteria/`,
tickety w `tickety/`, notatki decyzyjne w `decyzje/` i łatki w `patches/` (część z nich dodaje plany
w `.plans/` albo gotowe implementacje do review). Jeśli potrzebujesz innych danych, dodaj pliki
do fixture'a w osobnym PR-ze (wymaga review właściciela).

## 3. Sprawdź lokalnie

```bash
npm ci
node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/<nazwa-skilla>
```

## 4. Pull request

Wypchnij gałąź do swojego forka (`git push -u origin HEAD`) i otwórz PR do `main` w
`jploskonka/rezerwo-ai-toolkit`. CI uruchamia się automatycznie, bez etykiety i zatwierdzania
kroków z modelem. Wyniki lintu, kontroli bezpieczeństwa i evalu dostaniesz w komentarzu.

Eval przyjmuje tylko niewykonywalne pliki Markdown i YAML. Nie dopuszcza dowiązań,
ukrytych ścieżek, konfiguracji Claude, poleceń powłoki wstrzykiwanych w treść skilla
ani pól frontmattera innych niż `name`, `description` i `allowed-tools`. Raport podaje
powód blokady. Eval ignoruje `allowed-tools`: to pole nie udostępnia w CI powłoki, sieci ani MCP.

Jak czytać wynik evalu:

- **Przed (main) / Po (PR)** – gdy poprawiasz istniejący skill: ta sama lista przypadków uruchomiona
  na wersji z `main` i na twojej. Punkty za checki plus punkty od sędziego, który nie wie, która wersja jest która.
  Patrz też na koszt: dłuższy skill bywa droższy, a nie lepszy.
- **Ze skillem / bez skilla** – gdy dodajesz nowy skill.
- **⚠️ zmienione przypadki** – PR zmienia też `evals/cases.yaml`. Obie wersje oceniono na przypadkach z PR-a;
  recenzent powinien sprawdzić, czy zmiana przypadków nie ułatwia zadania.
- **⚠️ skill się nie uruchomił** – model nie uznał skilla za pasujący do polecenia. Popraw `description`.
- Jeden przebieg na wariant: różnice o 1–2 pkt mogą być szumem.

## Zasady

- Skille piszemy od zera. Nie kopiujemy treści z innych zestawów skilli ani materiałów objętych licencją.
- Żadnych sekretów, danych osobowych ani danych firmowych w skillach, evalach i fixture'ach.
