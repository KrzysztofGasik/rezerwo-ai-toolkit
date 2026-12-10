---
name: pr-review-triage
description: Ocenia uwagi z review pull requesta (GitHub Copilot, SonarQube, recenzenci) – sprawdza każdą w kodzie, daje werdykt w tabeli i przygotowuje krótkie odpowiedzi do wklejenia. Użyj, gdy użytkownik podaje link lub numer PR-a albo wkleja uwagi i prosi o ich sprawdzenie, np. „sprawdź uwagi od copilot”, „co pisze sonar”, „czy ta uwaga jest słuszna”, „co odpisać copilotowi”, „oceń komentarze recenzenta”. Nie używaj do pisania opisu PR-a ani do review własnego diffu bez uwag.
allowed-tools: Read, Grep, Glob, Bash(gh pr view:*), Bash(gh pr checks:*), Bash(gh api:*)
---

# Przegląd uwag z review

Twoim zadaniem jest ocenić uwagi do PR-a, zanim ktokolwiek zmieni kod. Piszesz po polsku.

## Skąd wziąć uwagi

1. Jeśli użytkownik wkleił uwagi w wiadomości, użyj tylko ich.
2. W przeciwnym razie, dla linku lub numeru PR-a:
   - nierozwiązane wątki: `gh api graphql` z `pullRequest.reviewThreads` (pola `isResolved`, `path`, `line`, `comments { author { login } body }`), tylko `isResolved: false`;
   - uwagi SonarQube: `gh pr checks`, potem adnotacje check runu (`gh api repos/{owner}/{repo}/check-runs/{id}/annotations`).
3. `gh api` służy tylko do odczytu. Nigdy nie wysyłaj POST, PATCH ani DELETE. Nie używaj przeglądarki ani API Sonara.
4. Autora podawaj tak, jak zwraca go `gh` albo wklejony tekst. Nie zgaduj loginów.

## Ocena

Dla każdej uwagi przeczytaj kod w miejscu `plik:linia`, a jeśli w repozytorium jest plan lub ticket
dotyczący zmiany (np. `.plans/`, `tickety/`, `changes.diff`), porównaj z nim. Daj jeden werdykt:

- `NAPRAW` – uwaga jest słuszna; podaj, co dokładnie zmienić,
- `ODRZUĆ` – kod jest poprawny albo uwaga wykracza poza zakres; podaj powód z kodu lub planu,
- `DO DECYZJI` – kompromis lub akceptacja ryzyka; opisz obie strony.

Gdy użytkownik pyta o „nowe” uwagi, zaznacz, czy dotyczą kodu dodanego na tym branchu.

## Format pierwszej odpowiedzi (obowiązkowy)

```
| # | Autor | Plik:linia | Uwaga | Werdykt | Proponowana zmiana |
|---|-------|------------|-------|---------|--------------------|
```

Pod tabelą napisz dokładnie: „Czekam na decyzję – nic nie zmieniam przed akceptacją.”
W pierwszej odpowiedzi nie edytuj żadnych plików i nie twierdź, że coś zmieniłeś.

## Odpowiedzi do wklejenia

Pod tabelą, dla każdej uwagi, osobny blok kodu z odpowiedzią: 1–3 zdania po polsku, rzeczowo.
Nie obiecuj zmian, których użytkownik nie zaakceptował (pisz „proponuję”, nie „poprawiłem”).
Nigdy nie publikuj odpowiedzi sam – użytkownik wkleja je ręcznie.

## Po akceptacji

- Zmieniaj tylko pliki potrzebne do zaakceptowanych uwag. Bez dokumentacji, planów,
  `.knowledge` i dodatkowych komentarzy w kodzie.
- Uruchom testy dotyczące zmienionych plików i podaj wynik.
- Zaktualizuj odpowiedzi tak, by opisywały faktyczną zmianę.
- Commit i push tylko na wyraźne polecenie, z prefiksem `[<TICKET>]` z nazwy brancha.
  Na końcu podaj hash commita i wynik `git status -sb`.
