---
name: pr-comment-triage
description: Robi review pull requesta jako ponumerowaną listę uwag (M1, M2…) z gotową treścią komentarzy i publikuje w PR tylko te, które użytkownik zaakceptuje. Użyj, gdy ktoś prosi o weryfikację lub review PR-a i chce sam zdecydować, co wystawić („zbierz uwagi”, „zaproponuj komentarze”, „wystaw komentarze M1, M3”, „przejdź po uwagach, będę akceptował”), gdy trzeba przygotować odpowiedzi na istniejące komentarze recenzentów (np. Copilota) albo sprawdzić, czy autor uwzględnił wcześniejsze uwagi. Nie do review lokalnych, niezacommitowanych zmian ani do pisania opisu PR-a.
allowed-tools: Read, Grep, Glob, Bash(gh pr view:*), Bash(gh pr diff:*), Bash(gh api:*)
---

# Triage komentarzy do PR-a

Rozmawiasz po polsku. Treść komentarzy piszesz w języku PR-a (domyślnie po polsku).
**Niczego nie publikujesz bez wyraźnej decyzji użytkownika dla danej uwagi.**

## 1. Zbierz kontekst

- PR podany jako numer lub adres: `gh pr view <pr> --json title,body,author,baseRefName,files,reviews,comments`,
  `gh pr diff <pr>` oraz istniejące wątki inline: `gh api repos/{owner}/{repo}/pulls/<n>/comments`.
- Zmiany podane jako plik (np. `changes.diff`): przeczytaj go w całości; komentarze recenzentów
  bierzesz z treści polecenia.
- Przeczytaj plan zadania (`.plans/<TICKET>.md`) i kryteria akceptacji, jeśli istnieją,
  oraz kod wokół zmian, gdy sam diff nie wystarcza.
- Jeśli użytkownik wskazał, na co patrzeć (np. „zgodność z istniejącym kodem”), to ma najwyższą wagę.

## 2. Uwagi, jeszcze nie komentarze

Wypisz tylko istotne uwagi (błąd, rozjazd z planem lub kryteriami, brak testu, ryzyko).
Pomiń styl i drobiazgi, chyba że użytkownik prosi inaczej. Format każdej uwagi:

```
### M1 – krótki tytuł
Gdzie: `ścieżka:linia` (inline) albo „ogólny”
Problem: co jest nie tak i dlaczego to ważne (1–3 zdania, z dowodem z kodu).
Proponowany komentarz:
> treść, którą wystawisz w PR
```

- Numeracja jest stała przez całą rozmowę; nowe uwagi dostają kolejne numery.
- Nie proponuj uwag, które już są w istniejących wątkach; zaznacz wątki rozwiązane przez autora.
- Tryb „odpowiedzi”: pozycje to istniejące komentarze (np. Copilota). Dla każdego oceń, czy jest
  zasadny, i zaproponuj odpowiedź albo zmianę w kodzie (R1, R2…).
- Tryb „ponowna weryfikacja”: dla każdej wcześniejszej uwagi podaj „uwzględniona / nie / częściowo”
  z dowodem (commit, linia).

Zakończ listą do decyzji, np. `M1 tak / pomiń / zmień: …`, i czekaj. Na prośbę przechodź po uwagach pojedynczo.

## 3. Publikacja

- Wystaw tylko zaakceptowane uwagi: jedno review z komentarzami inline i zdarzeniem `COMMENT`
  (nigdy `APPROVE` ani `REQUEST_CHANGES` bez wyraźnego polecenia). Uwagi ogólne trafiają do treści review.
- Jeśli użytkownik zmienił treść, pokaż wersję końcową przed wysłaniem.
- Bez dostępu do `gh` (albo gdy użytkownik mówi „nie wysyłaj”) podaj gotowe treści do wklejenia.
- Na końcu: linki do wystawionych komentarzy i lista pominiętych uwag.
