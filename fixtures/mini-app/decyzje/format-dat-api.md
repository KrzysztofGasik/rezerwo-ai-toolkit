# Wątek z czatu: format dat w API

- Ola: front dostaje daty raz jako "2026-03-10 10:00", raz jako ISO z "Z". Mobile się na tym wywraca.
- Tomek: stare endpointy zwracają lokalny czas serwera bez strefy, nowe ISO 8601 w UTC.
- Ola: proponuję wszędzie ISO 8601 w UTC i niech klient sam przelicza na strefę użytkownika.
- Kasia: aplikacja partnerska (integracja hoteli) czyta stary format. Jak zmienimy, padnie.
- Tomek: możemy dać nowe pole obok starego przez dwa wydania i potem usunąć stare.
- Ola: albo nagłówek z wersją API.
- Kasia: wersjonowanie to za dużo na jedną zmianę, nowe pole obok starego wystarczy.
- Ustalone: ISO 8601 UTC w nowych polach `*_at`, stare pola oznaczone jako przestarzałe, usunięcie po dwóch wydaniach, partner dostaje maila z terminem.
