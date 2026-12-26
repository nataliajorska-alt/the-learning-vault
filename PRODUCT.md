# Product

<!-- impeccable:product-schema 1 -->

Spisane z README, kodu i danych startowych. Pozycje z dopiskiem „(wniosek)” nie padły wprost, więc warto je potwierdzić albo poprawić.

## Platform

web

## Users

Jedna osoba, Natalia, na swoim koncie Google. Uczy się wieczorem i w drodze, często na telefonie i bez zasięgu (wniosek z trybu offline i z danych). Zna swoje materiały, bo sama je dodaje, więc nie trzeba jej tłumaczyć tematu, tylko pilnować, żeby go nie zapomniała (wniosek).

## Product Purpose

Utrzymać w pamięci to, czego się nauczyła, i umieć o tym opowiedzieć. Udany dzień to krótka sesja z najpilniejszych powtórek. Udany miesiąc to mniej tematów trudnych, więcej opanowanych i kilka z nich użytych w rozmowie (wniosek).

## Positioning

Trzy rzeczy naraz, których nie łączą zwykłe fiszki (wniosek): powtórka całej sesji zamiast pojedynczej karty, Errata zbudowana z własnych pomyłek i Salon, w którym opowiada się o tym własnymi słowami.

## Operating Context

- Sekcje na start: języki (hiszpański, angielski), kultura (sztuka, muzyka, literatura, filozofia, historia, savoir-vivre, wino, sport), praktyka (ekonomia, Excel, blackjack, lotnictwo, psychologia).
- Tematy powstają z notatek z pomocą AI, od zera albo z gotowych lekcji w `app/admin/preset/presets.ts`. AI proponuje, człowiek zatwierdza.
- Za sesje i Salon aplikacja wysyła punkty do osobnej aplikacji, Projektu 30. To dodatek: gdy nie odpowiada, nauka idzie dalej.

## Capabilities and Constraints

- Next.js 14, Firebase (Google Auth i Firestore), Claude po stronie serwera. Szczegóły w `README.md`.
- Cała nauka działa bez internetu na tematach zapisanych w urządzeniu. AI, kopia zapasowa, aktualizacja lekcji i przeliczanie terminów wymagają sieci i mówią o tym wprost.
- Dane widzi tylko właścicielka konta (`firestore.rules`).
- Nazwy, których się trzymamy: Dziś, Sekcje, Ucz mnie, Errata, Salon, Statystyki. Stany tematu: nowy, do powtórki, trudny, opanowany.

## Brand Commitments

- Nazwa: The Learning Vault. Znak: biblioteka widziana przez dziurkę od klucza. Ten sam kształt jest na ikonie, w nagłówku, na ekranie logowania i odciśnięty w laku.
- „Old money po cichu”: stara biblioteka, bez fajerwerków, bez emoji, bez pochwał.
- Głos po odpowiedzi: „Tak. To samo.”, „Częściowo. Tu jest sedno:”, „Nie. Tu jest sedno:”.
- Interfejs po polsku. Do czytelniczki mówimy w formie żeńskiej albo bezosobowo.

## Product Principles

1. Najpierw przypomnij sobie, potem sprawdź. Odpowiedź nigdy nie leży na wierzchu przed próbą.
2. Zaległości nie są karą. Kolejka bierze najpilniejsze i nie każe nadrabiać wszystkiego naraz.
3. Liczby mają się zgadzać. Lepiej powiedzieć „jeszcze nie wiadomo” niż pokazać zmyślony postęp.
4. Nic nie ginie. Odpowiedzi zapisują się od razu, szkice zostają na urządzeniu, nowe terminy i poprawki lekcji można cofnąć.
5. Aplikacja ma się skończyć. Po sesji mówi, co dalej, i puszcza do życia.

## Accessibility & Inclusion

WCAG 2.2 AA jako cel: kontrast tekstu od 4,5:1, pełna obsługa klawiaturą, widoczny fokus, pola dotyku od 24 px (najważniejsze od 44 px), poszanowanie ustawienia „ogranicz animacje”.
