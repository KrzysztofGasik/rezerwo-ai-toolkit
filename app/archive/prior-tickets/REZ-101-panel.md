# REZ-101 Liczba rezerwacji w tym tygodniu przy sali

Task z epiku „Statystyki sal dla office managera”. Office manager widzi przy każdej
sali, jak bardzo jest oblegana w bieżącym tygodniu, bez wychodzenia z listy sal.

Jako office manager chcę widzieć przy każdej sali na liście, ile ma rezerwacji w tym tygodniu, żeby szybko ocenić, które sale są oblegane, a które stoją puste.

## Problem

Office manager odpowiada za sale w swoim biurze. Dziś w panelu widzi listę sal
i listę rezerwacji, ale bez ręcznego liczenia nie wie:
- które sale są w tym tygodniu oblegane, a które stoją puste,
- czy warto przenieść spotkania z pełnej sali do pustej,
- czy liczby, które podaje na spotkaniach, zgadzają się z raportem tygodniowym.

## Scenariusze użycia

1. W poniedziałek rano office manager w Warszawie otwiera „Sale biura” i od razu
   widzi, które sale mają w tym tygodniu najwięcej rezerwacji.
2. Office manager w Lizbonie przed spotkaniem z zarządem porównuje liczby z panelu
   z raportem tygodniowym i chce, żeby się zgadzały.

## Wymagania

- Na liście „Sale biura” jest kolumna „W tym tygodniu” z liczbą rezerwacji.
- Sale bez rezerwacji też są na liście.
- Liczba jest aktualna po odświeżeniu strony.
- Zmiana ma testy.

## Reguły biznesowe

- Liczymy rezerwacje z bieżącego tygodnia.
- Rezerwacje anulowane nie są liczone.
- Sala bez rezerwacji pokazuje 0.
- Nieaktywne sale nie pojawiają się na liście, tak jak dziś.
- Liczbę widzi każdy, kto widzi listę sal. Uprawnienia się nie zmieniają.
- W trybie danych przykładowych liczba jest liczona z przykładowych rezerwacji.

## Poza zakresem

- Wykresy, eksport, powiadomienia.
- Liczba zajętych godzin zamiast liczby rezerwacji.
- Sortowanie po liczbie i wybór innego tygodnia.
- Pokazywanie liczby w aplikacji pracownika.

## Otwarte pytanie

Gdzie liczyć: w aplikacji na żywo czy tak samo jak raport tygodniowy w `rezerwo-reports`?
