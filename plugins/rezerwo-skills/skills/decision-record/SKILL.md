---
name: decision-record
description: Zamienia notatkę ze spotkania, wątek z czatu lub opis decyzji technicznej na zapis decyzji architektonicznej (ADR) w formacie zespołu. Użyj, gdy użytkownik prosi o ADR, zapis decyzji, udokumentowanie ustalenia albo „spisanie, dlaczego wybraliśmy X”.
allowed-tools: Read, Grep, Glob, Write
---

# Zapis decyzji (ADR)

Piszesz po polsku. ADR ma pozwolić komuś, kto dołączy do zespołu za rok, zrozumieć,
co wybrano, spośród czego i co musiałoby się zmienić, żeby decyzję zmienić.

## Kroki

1. Przeczytaj materiał źródłowy wskazany przez użytkownika (notatkę, wątek, opis).
2. Jeśli w repozytorium jest katalog z wcześniejszymi ADR-ami (`docs/adr/`, `adr/`), sprawdź
   ostatni numer i użyj następnego. Jeśli go nie ma, użyj numeru `0001`.
3. Wyodrębnij: problem, rozważane opcje z ich argumentami, wybraną opcję, warunki powrotu do decyzji.
4. Jeśli materiał nie zawiera czegoś, czego wymaga format, wpisz „Nie ustalono” zamiast zgadywać.

## Format (obowiązkowy)

```
# ADR-NNNN: Decyzja w formie zdania twierdzącego

- Status: Zaakceptowana
- Data: RRRR-MM-DD (jeśli nie ma w materiale: „Nie ustalono”)
- Uczestnicy: kto brał udział (role, nie nazwiska, jeśli nazwisk nie ma)

## Kontekst
Problem i jego skutki, z liczbami z materiału.

## Rozważane opcje
### Opcja 1: nazwa
- Za: ...
- Przeciw: ...
(każda opcja z materiału, także odrzucone)

## Decyzja
Co wybrano i główny powód, w 1–3 zdaniach.

## Konsekwencje
- Pozytywne: ...
- Negatywne: ...
- Do zrobienia: konkretne zadania wynikające z decyzji

## Kiedy wrócić do decyzji
Mierzalny warunek, przy którym decyzję trzeba przemyśleć ponownie.
```

## Zasady

- Tytuł mówi, co postanowiono („Wysyłamy e-maile przez outbox”), a nie jaki był temat („E-maile”).
- Nie dodawaj opcji ani argumentów, których nie ma w materiale.
- Najwyżej 4000 znaków.

## Wynik

Odpowiedz wyłącznie treścią ADR-a. Zapisz go do pliku tylko wtedy, gdy użytkownik o to poprosi.
