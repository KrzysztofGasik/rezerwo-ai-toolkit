# rezerwo-skills – instrukcje dla agenta

Repozytorium zestawu skilli z CI do lintu, kontroli bezpieczeństwa i evali.

## Układ

- `plugins/rezerwo-skills/skills/<nazwa>/` – skille (`SKILL.md`, `evals/cases.yaml`). Kontrakt w CONTRIBUTING.md.
- `fixtures/mini-app/` – wymyślony projekt, na którym uruchamiane są evale. Nie ma związku z żadnym prawdziwym systemem.
- `scripts/` – lint, kontrola bezpieczeństwa, eval, raport (Node 22, ESM, jedyna zależność: `yaml`).
- `prompts/`, `schemas/` – prompty i schematy JSON dla kroków z modelem.
- `.github/workflows/skill-check.yml` – CI na pull requestach.
- `demo/` – skille do gałęzi demonstracyjnych (nie są częścią pluginu).
- `openwiki/` – dokumentacja generowana przez OpenWiki.

## Komendy

- `npm run lint` – lint wszystkich skilli (bez sieci).
- `npm test` – testy skryptów (bez modelu).
- `npm run test:leak` – test izolacji evalu (uruchamia model, kosztuje).

## Zasady

- Nie uruchamiaj kontroli bezpieczeństwa ani evali bez potrzeby – każde wywołanie kosztuje.
- Skrypty traktują treść skilli jako dane. Nie dodawaj kroków, które wykonują cokolwiek z katalogu skilla.
- Zmiany w `.github/`, `scripts/`, `prompts/`, `schemas/`, `fixtures/` wymagają review właściciela.
- Komunikaty commitów krótkie, po angielsku.
