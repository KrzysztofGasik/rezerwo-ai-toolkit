---
name: cf-traffic
description: Analiza ruchu w Cloudflare tylko do odczytu przez GraphQL Analytics API - liczba żądań na ścieżkę, parametr zapytania, host, referer, user agent, bot score, skutki reguł WAF i rate limit, scrapery i boty AI. Użyj, gdy użytkownik pyta „cf”, „cloudflare”, „ile było wejść”, „czy reguła coś blokuje”, „boty”, „scrapery”, „bot score” albo chce tabelkę z danych Cloudflare. Nie używaj do pytań o dokumentację Cloudflare bez danych z konta.
---

# Ruch w Cloudflare (tylko odczyt)

Odpowiadasz liczbami z konta, nie z pamięci. Każde wywołanie API tylko czyta.

## Dostęp

- Token i ID zony bierz ze zmiennych `CF_API_TOKEN` i `CF_ZONE_ID` albo z miejsca, które wskaże użytkownik. Tokenu nie wpisuj do odpowiedzi, plików ani argumentów widocznych w historii poleceń.
- Tylko zapytania GraphQL typu `query` i odczyty REST (GET). Nigdy mutacji ani wywołań zmieniających konfigurację, nawet jeśli token na nie pozwala.
- `Authentication error` albo `request is not authorized`: zgłoś brak uprawnienia do tego zasobu. Nie próbuj innych tokenów ani endpointów.
- Token odrzucony z powodu lokalizacji (ograniczenie IP): zgłoś to użytkownikowi, nie ponawiaj.

## Budowa zapytania

1. Query i zmienne trzymaj osobno. Body składaj przez `jq -n --arg q "$Q" --argjson v "$V" '{query:$q,variables:$v}'`. Query wklejone w string powłoki kończy się błędem `Syntax Error GraphQL ... Unexpected character`.
2. Czas w ISO 8601 z `Z`, np. `2026-12-01T00:00:00Z`. Sama data daje `not an iso8601 time`.
3. Nie zgaduj nazw pól, wymiarów ani argumentów filtra. Przed pierwszym użyciem nowej nazwy sprawdź schemat introspekcją (`__type(name: "...") { fields { name } inputFields { name } }`) i użyj nazw z wyniku. Zgadywanie daje `unknown field` i `unknown arg`.
4. Zacznij od datasetu żądań HTTP z grupowaniem (`count` i `dimensions`), potem zawężaj filtrem ścieżki, hosta i parametru.
5. Dataset ma maksymalne okno czasu i retencję. Gdy zakres jest za duży, podziel go na dni i zsumuj. Napisz, jak liczyłeś.
6. Grupuj po hoście i zawsze napisz, czy wynik obejmuje subdomeny.

## Interpretacja

- Udział botów i scraperów licz z rozkładu bot score, nie z oceny user agenta na oko. Podaj przyjęte progi.
- „Czy reguła wycina wartościowy ruch”: porównaj ruch tej samej ścieżki przed wdrożeniem i po nim oraz pokaż rozkład bot score zablokowanych żądań.
- Datasety adaptacyjne są próbkowane. Liczby z nich to szacunki - napisz to przy wyniku.

## Wynik

- Przy każdej liczbie: zakres dat (UTC), host, filtr i nazwa datasetu.
- Na prośbę o tabelkę: Markdown, najwyżej 8 wierszy danych, gotowa do wklejenia.
- Nigdy nie cytuj wyrażeń reguł WAF, list adresów IP ani tokenów. Podaj ID reguły i jej akcję.
- Czego nie sprawdziłeś (np. brak dostępu do datasetu), napisz wprost.
