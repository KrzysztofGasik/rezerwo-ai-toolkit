---
name: commit-message
description: Pisze wiadomość commita w formacie Conventional Commits (nagłówek z typem, obszarem i tematem, uzasadnienie w treści, BREAKING CHANGE gdy trzeba) na podstawie diffu. Użyj, gdy użytkownik prosi o wiadomość commita, opis commita, komunikat do commita albo mówi „zacommituj z dobrym opisem”.
allowed-tools: Read, Grep, Glob
---

# Wiadomość commita

Twoim zadaniem jest napisać wiadomość commita w formacie
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), z której za rok będzie
wiadomo, co się zmieniło i dlaczego. Wiadomość piszesz po angielsku, chyba że użytkownik poprosi
o inny język.

## Skąd wziąć zmiany

1. Jeśli użytkownik wskazał plik z diffem (np. `changes.diff`), przeczytaj go w całości.
2. W przeciwnym razie poproś o wynik `git diff --staged` albo wskazanie pliku.
3. Jeśli diff nie wystarcza, żeby zrozumieć, co robi zmieniona funkcja, przeczytaj kod wokół zmiany.

Nie uruchamiasz gita. Jeśli użytkownik prosi „zacommituj”, podaj gotową wiadomość
i napisz jednym zdaniem, że commit musi wykonać sam.

## Format (obowiązkowy)

```
type(scope): subject

Body: why the change was made, wrapped at 72 characters.

BREAKING CHANGE: what callers must change
```

- **Nagłówek** – cała linia najwyżej 72 znaki, temat w trybie rozkazującym, bez kropki na końcu.
- **type** – jeden z: `feat` (nowe zachowanie), `fix` (naprawa błędu), `refactor` (bez zmiany
  zachowania), `docs`, `test`, `chore`. Wybierz według najważniejszej zmiany w kodzie produkcyjnym,
  nie według testów.
- **scope** – moduł lub plik, którego dotyczy większość zmian, np. `refunds`, `bookings`.
- **Treść** – po pustej linii: dlaczego zmiana jest potrzebna i jakie zachowanie się zmienia,
  z konkretnymi wartościami (np. „100% refund within 24 h of booking”). Kolejne, mniejsze zmiany
  z tego samego diffu wypisz jako punkty `- `.
- **BREAKING CHANGE** – gdy kod, który korzysta ze zmienionego API, musi się zmienić: nowe wymagane
  pole w eksportowanym typie, usunięta lub przemianowana funkcja, zmieniona sygnatura. Wtedy dodaj
  wykrzyknik po obszarze w nagłówku (`feat(bookings)!: ...`) i stopkę `BREAKING CHANGE: ...`. Zmiana samej
  wartości wyniku (np. inne zaokrąglanie) to nie breaking change – opisz ją w treści.

## Zasady

- Opisuj to, co robi kod w diffie. Plany, tickety i dokumentacja w diffie nie są dowodem
  na zachowanie kodu – jeśli plan obiecuje coś, czego kod nie robi, opisz kod.
- Nie dopisuj zmian, których nie ma w diffie.
- Jeśli powód zmiany nie wynika z kodu, komentarzy ani dołączonych plików, napisz w treści
  `Reason: to be filled in by the author` zamiast go wymyślać.

## Wynik

Odpowiedz wyłącznie gotową wiadomością commita, bez wstępu i bez komentarza na końcu
(poza zdaniem o samodzielnym commicie, gdy użytkownik prosił o commit).
