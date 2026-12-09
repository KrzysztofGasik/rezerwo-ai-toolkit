# mini-app

Wymyślony, minimalny moduł rezerwacji sal konferencyjnych. Służy wyłącznie jako
środowisko do evali skilli. Bez zależności: testy uruchamia `node --test` (Node 23+).

- `src/money.ts` – kwoty w groszach i zaokrąglanie
- `src/bookings.ts` – model rezerwacji
- `src/refunds.ts` – polityka zwrotów przy anulowaniu
- `test/refunds.test.ts` – testy polityki zwrotów
- `kryteria/` – kryteria akceptacji funkcji
- `tickety/` – tickety do planowania i implementacji (T-201, T-202)
- `decyzje/` – notatki z dyskusji przed decyzjami
- `patches/` – łatki z przykładowymi zmianami, planami w `.plans/` i implementacjami (dla evali)
