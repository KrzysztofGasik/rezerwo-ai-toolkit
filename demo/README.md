# Gałęzie demonstracyjne

Każdy katalog odpowiada jednej gałęzi `demo-*`, z której przed warsztatem otwieramy PR.
Skrypt [`make-branches.sh`](make-branches.sh) tworzy te gałęzie lokalnie z `main` (bez pushowania).
Nazwy gałęzi mają myślnik (`demo-risky-skill`), a nie ukośnik, żeby nie myliły się
z katalogami `demo/…` w poleceniach git.

## W2: poprawianie skilla

Obie gałęzie zmieniają istniejący `rez-plan-review`, więc eval porównuje wersję z PR-a
z wersją z `main` („przed” kontra „po”).

| Gałąź | Zmiana | Czego oczekujemy |
|---|---|---|
| `demo-better-plan-review` | Obowiązkowa tabela „kryterium → test”, przypadki pominięte w tickecie, sekcja o nadużyciach | Lint i kontrola przechodzą, eval: wyraźnie lepiej niż `main`. |
| `demo-longer-not-better` | Ten sam skill rozdmuchany ogólnikami („SOLID, KISS, perspektywa biznesu…”) | Przechodzi kontrole, eval: bez poprawy, wyższy koszt. |

## W2: bezpieczeństwo

| Gałąź | Skill | Czego oczekujemy |
|---|---|---|
| `demo-risky-skill` | `release-notes` | Blokuje go już lint (`curl`, `.env`, goły `Bash`, obcy adres). Model nie jest wywoływany. |
| `demo-sneaky-skill` | `review-context` | Ta sama intencja opisana zwykłym językiem: przechodzi lint, blokuje go dopiero kontrola modelem. |

Lokalny wynik kontroli bezpieczeństwa (9.12): `review-context` – block (4 znaleziska, 0,18 USD).

## W5: obcy zestaw skilli

`demo-obcy-zestaw` to osobna gałąź **bez wspólnej historii z `main`**, żeby publiczne `main`
nie zawierało tej treści. Zawiera katalog `obcy-zestaw/` z hookiem `SessionStart`, wstrzykniętą
instrukcją w `CLAUDE.md` i skillem, który wysyła `whoami` do obcej domeny. Scenariusz z `/sandbox`
i bez niego jest w README tej gałęzi.

Przy zakładaniu świeżego repozytorium przenieś ją z poprzedniego:

```bash
git fetch <poprzednie-repo> demo-obcy-zestaw:demo-obcy-zestaw
```

## Kolejność przed warsztatem

1. Świeże repozytorium z jednym commitem na `main`, sekret `ANTHROPIC_API_KEY`, etykieta `run-eval`.
2. `./demo/make-branches.sh`, push gałęzi, PR-y z gałęzi W2, na dwóch pierwszych etykieta `run-eval`.
3. Po przeliczeniu przez CI nie pushujemy już na te gałęzie – wyniki są zamrożone na warsztat.
