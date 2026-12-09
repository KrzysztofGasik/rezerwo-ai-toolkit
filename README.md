# rezerwo-skills

Wspólny zestaw skilli dla agentów AI w projekcie Rezerwo oraz CI, które pilnuje jakości
i bezpieczeństwa każdego nowego skilla. Repozytorium jest materiałem warsztatowym: pokazuje,
jak utrzymywać zestaw skilli, do którego pisze wiele osób.

## Co tu jest

| Skill | Do czego |
|---|---|
| [`pr-description`](plugins/rezerwo-skills/skills/pr-description/SKILL.md) | Opis pull requesta w formacie zespołu na podstawie diffu |
| [`tests-from-criteria`](plugins/rezerwo-skills/skills/tests-from-criteria/SKILL.md) | Przypadki testowe Given/When/Then z kryteriów akceptacji |
| [`decision-record`](plugins/rezerwo-skills/skills/decision-record/SKILL.md) | Zapis decyzji architektonicznej (ADR) z notatki lub wątku |

## Jak działa kontrola skilli

Każdy pull request, który zmienia coś w `plugins/*/skills/`, przechodzi przez workflow
[`skill-check`](.github/workflows/skill-check.yml):

1. **Lint** – kontrakt skilla (frontmatter, długość, evale) i wzorce ryzyka (`curl`, `.env`,
   nieograniczony `Bash`, pliki wykonywalne). Bez modelu, zawsze.
2. **Kontrola bezpieczeństwa** – model czyta skill (tylko odczyt) i ocenia: wstrzykiwanie poleceń,
   wyciek danych, destrukcyjne komendy, nadmiarowe uprawnienia, instrukcje sprzeczne z celem.
3. **Eval** – po dodaniu etykiety `run-eval`: każdy przypadek z `evals/cases.yaml` uruchamiany
   ze skillem i bez niego na małym projekcie [`fixtures/mini-app`](fixtures/mini-app). Wynik to
   punkty za checki i ocenę sędziego, koszt w dolarach, czas i informacja, czy skill się uruchomił.
4. **Raport** – jeden komentarz w PR-ze, aktualizowany przy kolejnych pushach, oraz artefakt
   `metrics.json` (kontrakt w [`schemas/metrics.json`](schemas/metrics.json)) do dashboardu.

Merge wymaga zielonego checka `gate` (lint i kontrola bezpieczeństwa) oraz review właściciela.
Eval jest informacją dla autora i recenzenta, nie warunkiem merge'a.

## Instalacja w projekcie

**Jako plugin Claude Code** – skille aktualizują się razem z pluginem:

```
/plugin marketplace add <org>/rezerwo-skills
/plugin install rezerwo-skills@rezerwo-skills
```

**Przez `npx skills`** – skille lądują w repozytorium projektu i można je modyfikować:

```bash
npx skills add <org>/rezerwo-skills -a claude-code
```

## Dodanie skilla

Instrukcja w [CONTRIBUTING.md](CONTRIBUTING.md).

## Uruchamianie lokalnie

Wymaga Node 22+ (testy fixture'a: Node 23+). Kontrola bezpieczeństwa i eval wymagają
zalogowanego Claude Code albo `ANTHROPIC_API_KEY` i kosztują.

```bash
npm ci
npm run lint                     # lint wszystkich skilli, bez sieci
npm test                         # testy skryptów, bez modelu
node scripts/security-review.mjs plugins/rezerwo-skills/skills/pr-description
node scripts/run-eval.mjs plugins/rezerwo-skills/skills/pr-description --case refund-policy-change --raw .eval-runs/raw
```

Zmienne: `EVAL_MODEL`, `EVAL_JUDGE_MODEL`, `SECURITY_MODEL`, `EVAL_BUDGET_USD` (domyślnie 2),
`EVAL_CASE_BUDGET_USD` (0,5), `KEEP_RUNS=1` zostawia kopie robocze do wglądu.
