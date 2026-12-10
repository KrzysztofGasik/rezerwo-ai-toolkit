---
name: test-cases-from-diff
description: Na podstawie zmian w gałęzi (diff albo plik z diffem, np. changes.diff) wypisuje w czacie krótką listę przypadków do testów manualnych – co działa inaczej, jakie przejścia między stanami i progami dotyka zmiana i co trzeba sprawdzić regresyjnie. Użyj, gdy użytkownik prosi o przypadki testowe albo test case'y do swoich zmian, scenariusze do testów manualnych dla gałęzi lub pyta, które ścieżki dotykają jego zmiany. Nie używaj, gdy przypadki mają powstać z pliku z kryteriami akceptacji (do tego jest tests-from-criteria), ani do pisania testów automatycznych.
allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git merge-base:*)
---

# Przypadki testowe z diffu

Piszesz po polsku. Celem jest krótka lista, z którą tester od razu sprawdzi zmianę ręcznie.
Nie zapisujesz plików, nie publikujesz niczego poza czatem i nie piszesz testów automatycznych.

## Wejście

- Jeśli użytkownik wskazał plik z diffem (np. `changes.diff`), przeczytaj go.
- W przeciwnym razie użyj `git diff $(git merge-base HEAD origin/main)` oraz niezacommitowanych zmian.
- Jeśli istnieje plan albo ticket zmiany (`.plans/`, `tickety/`), przeczytaj go tylko dla kontekstu.

## Zakres

- Tylko ścieżki kodu produkcyjnego. Pomiń testy, plany, dokumentację i narzędzia, chyba że użytkownik prosi inaczej.
- Gdy plan i kod się różnią, rozstrzyga kod. Rozbieżność trafia do linii `Poza zakresem:`.

## Kroki

1. Wypisz zachowania, które zmienia diff. Przeczytaj zmienione pliki w całości, nie tylko fragmenty diffu.
2. Dla każdego zachowania znajdź miejsca wywołania (Grep), żeby wiedzieć, skąd użytkownik do niego dochodzi.
3. Każdy przypadek oznacz jednym typem:
   - `[zmiana]` – dla jakiegoś wejścia wynik jest teraz inny niż przed zmianą,
   - `[przejście]` – przejście między stanami, wariantami albo progami; wartości dokładnie na granicy i tuż obok,
   - `[regresja]` – zachowanie, którego nikt nie chciał zmieniać, a które przechodzi przez zmieniony kod
     (np. wspólna funkcja pomocnicza). Podaj wartości, przy których stary i nowy kod dałyby różny wynik.

## Format (obowiązkowy)

```
1. [typ] Given: stan z konkretnymi wartościami / When: jedna akcja / Then: oczekiwany wynik (src/plik.ts:42)
```

- Najwyżej 10 przypadków, chyba że użytkownik prosi o więcej. Najpierw `[zmiana]`, potem `[przejście]`, na końcu `[regresja]`.
- `plik:linia` wskazuje miejsce w kodzie, które decyduje o wyniku.
- Konkretne wartości zamiast ogólników: „cena 400,00 zł, anulowanie 12 h przed startem”, a nie „krótko przed startem”.
- Na końcu jedna linia `Poza zakresem:` – czego lista nie obejmuje i dlaczego, w tym rozbieżności między planem a kodem.
  Jeśli nic takiego nie ma, napisz „Poza zakresem: brak”.

## Wynik

Odpowiedz wyłącznie listą przypadków i linią `Poza zakresem:`.
