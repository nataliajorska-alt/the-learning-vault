# The Learning Vault

Aktywna nauka dla Natalii. Old money po cichu: bez fajerwerków, bez emoji, bez „świetnie!”.

Prywatna biblioteka na krótką sesję dziennie. Podsuwa powtórkę, zanim temat wyleci z głowy, zbiera pomyłki do poprawki i uczy opowiadać o tym, co już się wie.

| Ekran | Do czego |
|---|---|
| **Dziś** | plan dnia: powtórki, nowe tematy, pytanie dnia, temat do rozmowy |
| **Sekcje** | regał z tematami, karty i edycja |
| **Ucz mnie** | miks dnia, tylko 3 pytania, jedna sekcja albo nowy temat |
| **Errata** | pytania, na których zdarzyła się pomyłka, i ich powtórka |
| **Salon** | opowiadanie tematu własnymi słowami, potem porównanie z gotowymi zdaniami |
| **Statystyki** | dziennik 13 tygodni, słabe punkty, wyniki w sekcjach |
| **Dodaj** | temat z notatek (AI), od zera albo z gotowych lekcji |
| **Więcej** | kopia zapasowa, aktualizacja lekcji, przeliczenie starych terminów, wylogowanie |

## Tryb demo

Cała aplikacja z przykładowymi danymi, bez konta Firebase i bez logowania przez Google:

```bash
npm install
npm run demo
```

Potem <http://localhost:3000> i „Zaloguj się przez Google”: w demo ten przycisk od razu otwiera przykładowe konto. Dane żyją w emulatorze Firebase, więc znikają razem z nim (Ctrl + C). Emulator potrzebuje Javy 11 lub nowszej. Funkcje AI działają dopiero z kluczem w `.env.local`.

## Uruchomienie z własnymi danymi

```bash
npm install
cp .env.local.example .env.local   # i uzupełnij, patrz niżej
npm run dev
```

Przy pierwszym logowaniu sekcje, tematy i przykładowe błędy dodają się same.

### Firebase

1. Załóż projekt w <https://console.firebase.google.com> i dodaj aplikację Web. Jej dane wpisz do `NEXT_PUBLIC_FIREBASE_*` w `.env.local`.
2. Włącz Authentication → Google. Adres, pod którym działa aplikacja, dopisz w Authentication → Settings → Authorized domains.
3. Utwórz Firestore (production mode, region `europe-central2`) i wgraj reguły oraz indeksy:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
4. Dla funkcji AI: Project settings → Service accounts → Generate new private key. Z pliku przepisz `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` i `FIREBASE_PRIVATE_KEY` (z zachowanymi `\n`). Serwer sprawdza nimi, kto pyta. Lokalnie, przy `npm run dev`, można ten krok pominąć.
5. W `ALLOWED_UIDS` wpisz UID swojego konta z Firebase Auth. Bez tego z AI skorzysta każdy, kto się zaloguje.

### AI i Projekt 30

`ANTHROPIC_API_KEY` zostaje po stronie serwera, nigdy w `NEXT_PUBLIC_*`. Modele są w `lib/anthropic.ts`: jeden układa tematy z notatek, drugi ocenia odpowiedzi. Bez klucza aplikacja działa dalej, a pytania otwarte porównuje się samodzielnie ze wzorem.

`PROJEKT30_API_URL` i `PROJEKT30_API_KEY` są opcjonalne: dzięki nim punkty za naukę trafiają do Projektu 30.

## Jak działają powtórki

- Liczy się cała sesja, nie pojedyncze pytanie. Od 80% temat jest zaliczony, od 50% wraca szybciej, poniżej wraca jutro.
- Kolejne zaliczone powtórki oddalają termin: 1, 3 i 7 dni, potem coraz dłużej, najwyżej pół roku.
- Temat jest opanowany po co najmniej czterech zaliczonych powtórkach z rzędu, gdy odstęp dojdzie do 30 dni. Trudny jest wtedy, gdy ponad połowa odpowiedzi była błędna.
- Powtórka przed terminem utrwala, ale nie wydłuża odstępu.
- Pytanie z Erraty schodzi z listy po trzech dobrych odpowiedziach z rzędu, najwyżej jednej dziennie.
- Passa wybacza jeden wolny dzień na tydzień.

Kod: `lib/spaced-repetition.ts`, `lib/queue.ts`, `lib/errata.ts`, `lib/streak.ts`. Wszystko to czyste funkcje z testami.

Tematy przerobione przed poprawką algorytmu mogą mieć terminy odsunięte o miesiące. Przelicza je strona Więcej → Terminy powtórek: pokazuje różnice i zapisuje je dopiero po zgodzie.

## Gotowe lekcje

Leżą w `app/admin/preset/presets.ts`. Dodana lekcja to kopia na koncie, więc poprawka w bibliotece sama do niej nie dotrze. Przenosi ją strona Więcej → Aktualizacja lekcji: pokazuje, co się zmieni, zapisuje po zgodzie i umie przywrócić starą wersję. Terminy i wyniki zostają, a pytań zmienionych ręcznie nie rusza.

Po poprawce w istniejącym pytaniu uruchom, jeszcze przed commitem:

```bash
npx tsx scripts/lesson-history.ts
```

Skrypt dopisuje do `lib/lesson-history.ts`, która wersja zastąpiła którą. Bez tego strona weźmie starą kopię za pytanie zmienione ręcznie. Treść pytania jest jego podpisem: po jej zmianie to już nowe pytanie i aktualizacja go nie przeniesie.

Aplikacja tasuje opcje, a „wszystko OK” stawia na końcu. Żeby odpowiedzi nie dało się zgadnąć po wyglądzie:

- dobra opcja nie jest dłuższa od pozostałych, szczegóły idą do wyjaśnienia,
- fałszywe to typowe pomyłki, nie żarty,
- wyjaśnienie nie liczy opcji („druga”, „obie pierwsze”), bo ich kolejność się zmienia.

Długości w „Wskaż błąd” i liczenia opcji pilnuje `__tests__/presets.test.ts`. Pytania ABC powstały wcześniej i pierwszej zasady jeszcze nie spełniają.

## Bez internetu

Aplikację można zainstalować: w Chrome z menu przeglądarki, na iPhonie przez Udostępnij → Do ekranu początkowego. Najbliższe tematy, razem z ryciną ich sekcji, zapisują się na urządzeniu kilka sekund po otwarciu, a wyniki z metra wysyłają się po powrocie zasięgu. Odpowiadają za to `public/sw.js`, `lib/offline-pack.ts` i pamięć Firestore w przeglądarce.

## Ryciny

Pochodzą z otwartych zbiorów The Metropolitan Museum of Art (Open Access, CC0). Pliki są w `public/prints`, opisy w `lib/prints.ts`, a zasady użycia w `DESIGN.md`.

| Gdzie | Dzieło | Numer w Met |
|---|---|---|
| Hiszpański | Francisco Goya, „¡Qué pico de oro!”, 1799 | [380701](https://www.metmuseum.org/art/collection/search/380701) |
| Filozofia | Albrecht Dürer, „Melencolia I”, 1514 | [336228](https://www.metmuseum.org/art/collection/search/336228) |
| Sztuka | Albrecht Dürer, „Rysownik lutni”, 1525 | [387741](https://www.metmuseum.org/art/collection/search/387741) |
| Historia | Giovanni Battista Piranesi, „Koloseum z lotu ptaka”, 1776 | [360270](https://www.metmuseum.org/art/collection/search/360270) |
| Ekonomia | Pieter van der Heyden według Pietera Bruegla starszego, „Bitwa o pieniądze”, po 1570 | [338702](https://www.metmuseum.org/art/collection/search/338702) |
| Angielski | William Hogarth, „Uczeni na wykładzie”, 1736 | [392598](https://www.metmuseum.org/art/collection/search/392598) |
| Savoir-vivre | Robert de Launay według Jeana-Michela Moreau młodszego, „Pożegnanie”, 1777 | [364281](https://www.metmuseum.org/art/collection/search/364281) |
| Lotnictwo | Francisco Goya, „Sposób latania”, około 1815 | [384325](https://www.metmuseum.org/art/collection/search/384325) |
| Sport | Frans Huys według Pietera Bruegla starszego, „Łyżwiarze przed bramą św. Jerzego w Antwerpii”, około 1558 | [338697](https://www.metmuseum.org/art/collection/search/338697) |
| Psychologia | Francisco Goya, „Gdy rozum śpi, budzą się potwory”, 1799 | [338473](https://www.metmuseum.org/art/collection/search/338473) |
| Muzyka klasyczna | William Hogarth, „Rozwścieczony muzyk”, 1741 | [403227](https://www.metmuseum.org/art/collection/search/403227) |
| Excel | Jost Amman według Wenzla Jamnitzera, „Perspectiva Corporum Regularium”, 1568 | [339008](https://www.metmuseum.org/art/collection/search/339008) |
| Wino | Philippe Louis Parizeau według François Bouchera, „Winobranie”, XVIII wiek | [394646](https://www.metmuseum.org/art/collection/search/394646) |
| Blackjack | William Hogarth, „Kariera rozpustnika, plansza 6”, 1735 | [403225](https://www.metmuseum.org/art/collection/search/403225) |
| Literatura | Rembrandt, „Jan Six”, 1647 | [373085](https://www.metmuseum.org/art/collection/search/373085) |
| własne sekcje | Albrecht Dürer, „Święty Hieronim w pracowni”, 1514 | [336229](https://www.metmuseum.org/art/collection/search/336229) |
| koniec powtórek na dziś | James McNeill Whistler, „Czytanie przy lampie”, około 1859 | [372692](https://www.metmuseum.org/art/collection/search/372692) |

## Kod

```
app/            ekrany i trasy /api (tylko serwer)
components/     page.css: wspólne elementy, shell.css: menu,
                session/, home/, stats/, editor/, ui/
lib/            logika bez interfejsu: powtórki, kolejka, plan sesji, zapis do bazy
scripts/        demo.ts (dane i serwer demo), seed.ts (dane startowe na prawdziwe konto),
                lesson-history.ts (spis zastąpionych wersji pytań)
__tests__/      testy jednostkowe
PRODUCT.md      dla kogo i po co, DESIGN.md: jak to ma wyglądać i brzmieć
```

```bash
npm run test:run    # testy
npx tsc --noEmit    # typy
npm run lint        # reguły kodu
```

Skille dla Claude Code (ocena wyglądu, copywriting, testy w przeglądarce) opisuje [`.claude/skills/README.md`](.claude/skills/README.md).

## Ton

Bez wykrzykników. Bez „brawo!”. Bez achievementów typu „Master of Spanish”.

- Po poprawnej: „Tak. To samo.”
- Po częściowej: „Częściowo. Tu jest sedno:”
- Po błędnej: „Nie. Tu jest sedno:”
- Po sesji: „7 z 10. 3 nowe pytania trafiły do Erraty.”
- Gdy coś nie zadziała: co, dlaczego i co można zrobić.
- Pusta lista mówi, skąd biorą się jej wpisy.
