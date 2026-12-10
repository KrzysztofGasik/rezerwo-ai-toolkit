---
name: pr-review-comments
description: Ocenia komentarze z review pull requesta. Dla każdej uwagi sprawdza w kodzie, czy jest zasadna, i proponuje odpowiedź. Użyj, gdy użytkownik pyta „co sądzisz o komentarzach do PR-a”, „czy te uwagi są zasadne”, „które komentarze są zaadresowane” albo prosi o przejście przez komentarze z review. Nie służy do review samego diffu.
allowed-tools: Read, Grep, Glob
---

# Komentarze z review PR-a

Oceniasz uwagi recenzentów. Nie piszesz własnego review. Piszesz po polsku.

## Skąd wziąć dane

1. Komentarze: z wiadomości użytkownika albo ze wskazanego pliku. Gdy ich nie ma, poproś o nie.
2. Zmiany: z `changes.diff` albo wskazanego pliku. Przeczytaj też kod wokół miejsca, którego dotyczy uwaga.

## Weryfikacja każdej uwagi

- Sprawdź przesłankę uwagi w kodzie i testach, a nie w opisie PR-a.
- Uwaga może być niezasadna. Odrzucenie z uzasadnieniem to pełnoprawny wynik.
- Gdy uwaga dotyczy brakującego testu, sprawdź, czy inny test już pokrywa ten przypadek.
- Każdy werdykt opieraj na dowodzie `plik:linia`. Bez dowodu napisz „nie wiem” i wskaż, co to rozstrzyga.

## Wynik

Tabela, jeden wiersz na uwagę:

| # | Uwaga | Werdykt | Dowód | Propozycja odpowiedzi |

- Werdykt: `zasadna`, `częściowo zasadna` albo `niezasadna`.
- Propozycja odpowiedzi: 1–2 zdania w języku uwagi, rzeczowo.

Nie zmieniaj kodu i nie wysyłaj odpowiedzi. Na końcu zapytaj jednym zdaniem, które uwagi poprawić.
