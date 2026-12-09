# Zakres dokumentacji

Dokumentuj po polsku:

- zestaw skilli w `plugins/rezerwo-skills/skills/` – do czego służy każdy skill, jakie ma wejście i wyjście,
  jak skille łączą się w przepływ: plan → review planu → implementacja → review implementacji;
- CI w `.github/workflows/` i `scripts/` – co sprawdza `skill-check` (lint, kontrola bezpieczeństwa, eval przed/po)
  i `app-check` (build, review agentem), skąd pochodzą skrypty (baza PR-a) i jakie są limity kosztów;
- aplikację w `app/` – krótko, z linkami do `app/openwiki/` (osobna, wcześniej wygenerowana wiki aplikacji).

Pomiń `fixtures/`, `demo/`, `node_modules/` i `test/`. Nie cytuj treści skilli w całości – linkuj do plików.
