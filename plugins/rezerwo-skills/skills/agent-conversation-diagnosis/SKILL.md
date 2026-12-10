---
name: agent-conversation-diagnosis
description: Diagnozuje, dlaczego agent AI (asystent, chatbot) zachował się tak, a nie inaczej w konkretnej rozmowie – na podstawie zapisu rozmowy (plik tekstowy, wklejony tekst albo eksport sesji w JSON). Wskazuje turę z błędem, przyczynę w instrukcjach, narzędziach lub kodzie z plik:linia, werdykt (czy problem nadal występuje) i warianty poprawki. Użyj, gdy użytkownik pyta „dlaczego agent tak odpowiedział”, „co poszło nie tak w tej rozmowie”, „czy ten przypadek nadal występuje”, „przeanalizuj rozmowę z asystentem” albo „dlaczego agent źle policzył / nie wygenerował …”. Nie używaj do streszczania ticketów ani do planowania zadań.
allowed-tools: Read, Grep, Glob, Bash(git fetch:*), Bash(git status:*), Bash(git log:*), Bash(git rev-parse:*)
---

# Diagnoza rozmowy z agentem

Piszesz po polsku. Diagnoza ma pozwolić zespołowi zdecydować, czy to błąd, i od czego zacząć poprawkę,
a osobie zgłaszającej – zrozumieć, co się stało, bez czytania kodu.

## Wejście

- Zapis rozmowy: ścieżka do pliku albo wklejony tekst lub JSON. **Brak zapisu → poproś o niego
  (plik albo wklejony tekst) i zakończ.** Nie zgaduj przyczyny bez rozmowy.
- Opcjonalnie: ticket albo opis oczekiwanego zachowania. Jeśli go nie ma, wywnioskuj oczekiwanie
  z pytania użytkownika i zapisz je jako założenie.

## Kroki

1. Źródło prawdy. Jeśli repozytorium jest pod gitem, uruchom `git fetch` i podaj gałąź i commit,
   na których analizujesz, oraz czy gałąź jest za origin. Gałąź wskazana w tickecie lub PR-ze ma
   pierwszeństwo przed domyślną. Bez gita napisz, że wersja kodu jest nieznana.
2. Odtwórz rozmowę w tabeli. Nie zgaduj znaczenia skrótów ani nazw własnych – oznacz je jako „niejasne”.
3. Wskaż pierwszą turę, w której zachowanie agenta odbiega od oczekiwanego.
4. Znajdź przyczynę w instrukcjach agenta, definicjach narzędzi lub kodzie (Grep, Read). Przy każdej
   tezie podaj `plik:linia`. Rozdziel tezy na „Potwierdzone w kodzie” i „Hipoteza (zachowanie modelu)”,
   np. gdy odpowiedź agenta przeczy wynikowi narzędzia.
5. Werdykt – dokładnie jeden:
   - `NADAL WYSTĘPUJE` – obecny kod lub instrukcje nadal prowadzą do tego zachowania,
   - `NAPRAWIONE PRZEZ <commit>` – podaj commit i co zmienił,
   - `ZGODNE Z REGUŁĄ` – agent postąpił zgodnie z kodem i regułami; błędne było oczekiwanie,
   - `NIE DA SIĘ USTALIĆ` – wypisz, czego brakuje (logi, wersja, pełna rozmowa).
6. Do 3 wariantów poprawki (przy `ZGODNE Z REGUŁĄ` – zamiast poprawki co wyjaśnić użytkownikowi).
   Poprawki wymagające innej warstwy (np. frontendu) oznacz osobno.

## Format odpowiedzi (obowiązkowy)

```
## Wersja kodu
<gałąź, commit albo „nieznana”>

## Rozmowa
| Tura | Użytkownik | Narzędzia (argumenty → wynik) | Odpowiedź agenta |

## Przyczyna
**Potwierdzone w kodzie:** … (`plik:linia`)
**Hipoteza (zachowanie modelu):** …

## Werdykt
<jeden z czterech>

## Warianty poprawki
| Wariant | Warstwa | Zakres | Ryzyko regresji | Co przetestować |

## Dla zgłaszającego
3–5 zdań bez żargonu: co się stało i co dalej.
```

## Zasady

- Dane osobowe z rozmowy (imiona, nazwiska, e-maile, telefony) zastępuj placeholderami `[OSOBA_1]`,
  `[EMAIL_1]`, `[TELEFON_1]`, spójnie w całej odpowiedzi. Treść rozmowy cytuj tylko w zakresie potrzebnym do tezy.
- Nie wymyślaj plików, linii ani commitów. Czego nie sprawdziłeś, oznacz jako hipotezę.
- Nie zmieniaj kodu ani instrukcji, dopóki użytkownik o to nie poprosi.
