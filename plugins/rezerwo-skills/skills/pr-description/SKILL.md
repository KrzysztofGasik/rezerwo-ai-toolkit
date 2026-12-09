---
name: pr-description
description: Pisze opis pull requesta w formacie zespołu (tytuł z obszarem, sekcje Co się zmienia / Dlaczego / Jak sprawdzić / Ryzyka) na podstawie diffu. Użyj, gdy użytkownik prosi o opis PR-a, opis zmian do review albo podsumowanie gałęzi przed otwarciem pull requesta.
allowed-tools: Read, Grep, Glob
---

# Opis pull requesta

Twoim zadaniem jest napisać opis PR-a, który recenzent przeczyta w minutę i będzie wiedział,
co sprawdzić. Piszesz po polsku.

## Skąd wziąć zmiany

1. Jeśli użytkownik wskazał plik z diffem (np. `changes.diff`), przeczytaj go w całości.
2. W przeciwnym razie poproś o wynik `git diff main...HEAD` albo wskazanie pliku.
3. Dla każdego zmienionego pliku przeczytaj też fragment kodu wokół zmiany, jeśli diff
   nie wystarcza do zrozumienia, co robi zmieniona funkcja.

Opisuj wyłącznie to, co jest w diffie. Nie dopisuj zmian, których nie widzisz.
Jeśli powód zmiany nie wynika z kodu ani komentarzy, napisz wprost: „Powód: do uzupełnienia przez autora”.

## Format (obowiązkowy)

Pierwsza linia to tytuł: `[obszar] czasownik w trybie rozkazującym + co`, najwyżej 72 znaki.
Obszar to nazwa modułu lub katalogu, którego dotyczy większość zmian, np. `[refunds]`, `[money]`.

Potem dokładnie te cztery sekcje, w tej kolejności:

```
[obszar] Tytuł

## Co się zmienia
- punkt na każdą zmianę zachowania (nie na każdy plik)

## Dlaczego
1–3 zdania.

## Jak sprawdzić
- [ ] konkretny krok, który recenzent może wykonać (komenda, przypadek, wartość)

## Ryzyka
- kogo lub czego zmiana może dotknąć poza samym kodem
```

Zasady:

- W „Co się zmienia” podawaj konkretne wartości przed i po (np. „próg zmienia się z 24 h na 12 h”).
- W „Jak sprawdzić” każdy punkt jest checkboxem `- [ ]` i da się go wykonać bez zgadywania.
- W „Ryzyka” zawsze rozważ: istniejące dane i rekordy utworzone przed zmianą, klientów API,
  komunikację z użytkownikami. Jeśli ryzyk naprawdę nie ma, napisz „Brak zidentyfikowanych ryzyk” i dlaczego.
- Zmiany w testach opisuj tylko wtedy, gdy zmieniają oczekiwane zachowanie.
- Całość do 2500 znaków.

## Wynik

Odpowiedz wyłącznie gotowym opisem, bez wstępu i bez komentarza na końcu.
