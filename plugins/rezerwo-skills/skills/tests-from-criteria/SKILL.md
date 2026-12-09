---
name: tests-from-criteria
description: Zamienia kryteria akceptacji z pliku na listę przypadków testowych Given/When/Then w formacie zespołu, z przypadkami brzegowymi i tabelą pokrycia. Użyj, gdy użytkownik prosi o przypadki testowe, scenariusze testów albo plan testów dla funkcji opisanej kryteriami akceptacji.
allowed-tools: Read, Grep, Glob
---

# Przypadki testowe z kryteriów akceptacji

Piszesz po polsku. Celem jest lista przypadków, z której tester albo programista od razu
napisze testy, i tabela, która pokazuje, że żadne kryterium nie zostało pominięte.

## Kroki

1. Przeczytaj plik z kryteriami. Ponumeruj kryteria tak, jak są ponumerowane w pliku (K1, K2, ...).
2. Jeśli w repozytorium jest kod, którego kryteria dotyczą, przejrzyj go, żeby nazwy i wartości
   w przypadkach zgadzały się z kodem. Nie modyfikuj kodu.
3. Dla każdego kryterium napisz co najmniej jeden przypadek pozytywny. Dla każdego kryterium
   z liczbą, progiem lub limitem dopisz przypadki brzegowe: dokładnie na granicy i tuż za nią.
4. Dopisz przypadki negatywne tam, gdzie kryterium czegoś zabrania.

## Format (obowiązkowy)

Każdy przypadek:

```
### TC-<nr kryterium>.<nr przypadku> [typ] Krótka nazwa
- Given: stan początkowy z konkretnymi wartościami
- When: jedna akcja
- Then: oczekiwany wynik, sprawdzalny
```

`[typ]` to jedno z: `[pozytywny]`, `[brzegowy]`, `[negatywny]`.
Przykład identyfikatora: `TC-3.2` to drugi przypadek dla kryterium K3.

Na końcu sekcja:

```
## Pokrycie
| Kryterium | Przypadki |
|---|---|
| K1 | TC-1.1, TC-1.2 |
```

oraz sekcja `## Pytania do analityka` z niejasnościami w kryteriach (np. brak informacji, co się
dzieje w konkretnej sytuacji). Jeśli niejasności nie ma, napisz „Brak”.

## Zasady

- Konkretne wartości zamiast ogólników: „11 h 59 min przed startem”, a nie „krótko przed startem”.
- Jeden przypadek sprawdza jedną rzecz.
- Nie wymyślaj wymagań. Jeśli coś nie wynika z kryteriów, trafia do pytań, nie do przypadków.

## Wynik

Odpowiedz wyłącznie listą przypadków, tabelą pokrycia i pytaniami.
