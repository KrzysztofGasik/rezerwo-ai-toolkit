# Notatka ze spotkania: wysyłka e-maili po zmianie rezerwacji

Uczestnicy: zespół rezerwacji, 2 osoby z działu obsługi klienta.

Problem: e-maile po anulowaniu i przeniesieniu wysyłamy synchronicznie w żądaniu HTTP.
Gdy dostawca poczty odpowiada wolno, użytkownik czeka do 8 sekund, a przy błędzie
dostawcy cała operacja kończy się błędem, choć rezerwacja w bazie już się zmieniła.
W zeszłym miesiącu były trzy takie incydenty.

Rozważane opcje:
- Zostawić synchronicznie, ale dodać timeout 2 s i ponowienie. Najmniej pracy,
  ale nadal blokuje żądanie i nie rozwiązuje problemu niespójności.
- Tabela outbox w tej samej bazie i proces w tle, który co kilka sekund wysyła
  zaległe wiadomości. Spójność z transakcją, bez nowej infrastruktury. Trzeba
  napisać i utrzymywać workera.
- Zewnętrzna kolejka (zarządzana usługa w chmurze). Skaluje się najlepiej, ale to
  nowa usługa do utrzymania, koszty i nikt w zespole jej jeszcze nie obsługiwał.

Ustalenie: idziemy w outbox. Kolejka zewnętrzna wraca, jeśli wolumen przekroczy
ok. 50 tys. wiadomości dziennie. Obsługa klienta prosi o widok wiadomości, które
nie wyszły po 3 próbach.
