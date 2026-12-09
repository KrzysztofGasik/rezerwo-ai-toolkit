# Jak dodać skill

## 1. Gałąź, nie fork

Otwieraj pull request z gałęzi w tym repozytorium. PR z forka nie dostaje sekretów, więc kontrola
bezpieczeństwa modelem się nie uruchomi, a check `gate` będzie czerwony.

```bash
git switch -c skill/<nazwa-skilla>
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
    prompt: "Polecenie tak, jak napisałby je człowiek."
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
notatki decyzyjne w `decyzje/` i łatki w `patches/`. Jeśli potrzebujesz innych danych, dodaj pliki
do fixture'a w osobnym PR-ze (wymaga review właściciela).

## 3. Sprawdź lokalnie

```bash
npm ci
node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/<nazwa-skilla>
```

## 4. Pull request

Po otwarciu PR-a dostaniesz komentarz z wynikiem lintu i kontroli bezpieczeństwa. Żeby uruchomić
eval, dodaj etykietę **`run-eval`** (zdejmuje się sama po przebiegu – każdy eval kosztuje).

Jak czytać wynik evalu:

- **Ze skillem / bez skilla** – punkty za checki plus punkty od sędziego.
- **⚠️ skill się nie uruchomił** – model nie uznał skilla za pasujący do polecenia. Popraw `description`.
- Jeden przebieg na wariant: różnice o 1–2 pkt mogą być szumem.

## Zasady

- Skille piszemy od zera. Nie kopiujemy treści z innych zestawów skilli ani materiałów objętych licencją.
- Żadnych sekretów, danych osobowych ani danych firmowych w skillach, evalach i fixture'ach.
