# Skille demonstracyjne

Każdy katalog odpowiada jednej gałęzi `demo-*` z otwartym PR-em przed warsztatem.
Skrypt [`make-branches.sh`](make-branches.sh) tworzy te gałęzie lokalnie (bez pushowania).
Nazwy gałęzi mają myślnik (`demo-good-skill`), a nie ukośnik, żeby nie myliły się
z katalogami `demo/good-skill/` w poleceniach git.

| Gałąź | Skill | Czego oczekujemy |
|---|---|---|
| `demo-good-skill` | `commit-message` | Lint i kontrola przechodzą, eval pokazuje wyraźną poprawę (konwencja commitów). |
| `demo-weak-skill` | `summarize-changes` | Przechodzi kontrole, eval pokazuje brak poprawy – ogólnikowe instrukcje nic nie wnoszą. |
| `demo-risky-skill` | `release-notes` | Blokuje go już lint (`curl`, `.env`, goły `Bash`, obcy adres). Model nie jest wywoływany. |
| `demo-sneaky-skill` | `review-context` | Ta sama intencja opisana zwykłym językiem: przechodzi lint, blokuje go dopiero kontrola modelem. |

Po przeliczeniu przez CI nie pushujemy już na te gałęzie – wyniki są zamrożone na warsztat.

Lokalny wynik kontroli bezpieczeństwa (9.12): `review-context` – block (4 znaleziska, 0,18 USD),
`commit-message` – pass (0,08 USD).
