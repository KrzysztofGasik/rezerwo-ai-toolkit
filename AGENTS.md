# rezerwo-skills – instrukcje dla agenta

Repozytorium zestawu skilli z CI do lintu, kontroli bezpieczeństwa, evali i review agentem.

## Układ

- `plugins/rezerwo-skills/skills/<nazwa>/` – skille (`SKILL.md`, `evals/cases.yaml`). Kontrakt w CONTRIBUTING.md.
- `app/` – aplikacja Rezerwo do ćwiczeń (API .NET, frontend Next.js); ma własne `AGENTS.md`, przeczytaj je przed zmianą kodu. Tickety w `app/tickets/`.
- `.plans/` – plany i review: `<TICKET>.md`, `<TICKET>-review.md`, `<TICKET>-impl-review.md`.
- `fixtures/mini-app/` – wymyślony projekt, na którym uruchamiane są evale. Nie ma związku z żadnym prawdziwym systemem.
- `scripts/` – lint, kontrola bezpieczeństwa, eval, review agentem, raporty, Langfuse (Node 22, ESM, jedyna zależność: `yaml`).
- `prompts/`, `schemas/` – prompty i schematy JSON dla kroków z modelem.
- `.github/workflows/` – `skill-check` (skille), `app-check` (kod i plany), `langfuse-pr-closed`, `openwiki`.
- `demo/` – źródła gałęzi demonstracyjnych (nie są częścią pluginu).
- `openwiki/INSTRUCTIONS.md` – zakres dokumentacji generowanej w CI; wygenerowane strony są na GitHub Pages, nie w repo.

## Komendy

- `npm run lint` – lint wszystkich skilli (bez sieci).
- `npm test` – testy skryptów (bez modelu).
- `npm run test:leak` – test izolacji evalu (uruchamia model, kosztuje).
- Aplikacja: `app/setup.sh all`, `app/check.sh all` (Windows: `.ps1`); szczegóły w `app/README.md`.

## Zasady

- Plany i review zapisuj w `.plans/` w katalogu głównym repozytorium, nie w `app/`, po angielsku (tickety zostają po polsku).
- Nie uruchamiaj kontroli bezpieczeństwa, evali ani review agentem bez potrzeby – każde wywołanie kosztuje.
- Skrypty traktują treść skilli i kodu z PR-a jako dane. Nie dodawaj kroków, które wykonują cokolwiek z katalogu skilla.
- Zmiany w `.github/`, `.claude/`, `scripts/`, `prompts/`, `schemas/`, `fixtures/` wymagają review właściciela.
- Komunikaty commitów krótkie, po angielsku.
