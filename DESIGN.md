---
name: The Learning Vault
description: Stara biblioteka na jeden wieczór. Ciemny pulpit, papier do pracy, dawne ryciny, aksamit do rozmowy.
colors:
  desk: "#1b1108"
  desk-bar: "#140b04"
  desk-text: "#ecdfc4"
  desk-soft: "#cdbf9f"
  desk-muted: "#b7a888"
  desk-alert: "#35140f"
  good-on-desk: "#9cc08a"
  bad-on-desk: "#e58a78"
  paper: "#e2d6ba"
  paper-light: "#f4ecd8"
  paper-dim: "#d4c39e"
  paper-field: "#f6efdc"
  paper-ink: "#2a1810"
  paper-soft: "#5f4428"
  paper-hint: "#74593a"
  bronze: "#7a4a1f"
  mid-on-paper: "#6f500f"
  good-on-paper: "#1f4a2c"
  bad-on-paper: "#8b2e1f"
  oxblood: "#7a1d15"
  oxblood-deep: "#5a1410"
  oxblood-text: "#fbf1dc"
  gold: "#b8924d"
  gold-mid: "#c8a25c"
  gold-lit: "#d9b878"
  gold-pale: "#ead3a0"
  velvet: "#3a0f1c"
  velvet-text: "#f0dfd2"
  velvet-soft: "#e0c3b8"
typography:
  title-page:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "clamp(38px, 4.6vw, 54px)"
    fontWeight: 500
    lineHeight: 1.06
    letterSpacing: "-0.015em"
  title-xl:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "clamp(34px, 3.8vw, 42px)"
    fontWeight: 500
    lineHeight: 1.08
  title-l:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "30px"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  title-m:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.25
  title-s:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "20px"
    fontWeight: 500
    lineHeight: 1.2
  body:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  row:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  secondary:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.55
  meta:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  micro:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  none: "0px"
  sm: "3px"
spacing:
  row: "18px"
  section: "60px"
  page: "32px"
components:
  button-primary:
    backgroundColor: "{colors.oxblood}"
    textColor: "{colors.oxblood-text}"
    rounded: "{rounded.sm}"
    padding: "10px 22px"
    height: "46px"
  button-primary-active:
    backgroundColor: "{colors.oxblood-deep}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.desk-text}"
    rounded: "{rounded.sm}"
    padding: "10px 22px"
    height: "46px"
  slip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.none}"
  velvet:
    backgroundColor: "{colors.velvet}"
    textColor: "{colors.velvet-text}"
---

# Design System: The Learning Vault

## Overview

**Creative North Star: „Biblioteka po godzinach”**

Ciemny pulpit, jedna lampa i otwarta księga. Wszystko, co się czyta albo wypełnia, leży na papierze. Wszystko, co tylko prowadzi dalej, zostaje na ciemnym blacie. Aksamit pojawia się wyłącznie w Salonie, bo tam się już nie uczy, tylko rozmawia.

Klimat niosą materiał, dawna rycina i krój pisma, nie ozdoby. Zamiast stempli, wstążek i sygnatur jest jedna mocna rzecz na ekran: księga na „Dziś”, regał w „Sekcjach”, rycina na stronie sekcji i w sesji, zdanie na aksamicie w Salonie, dziennik w Statystykach.

**Key Characteristics:**
- trzy materiały z ustalonym znaczeniem: pulpit, papier, aksamit, a skóra tylko jako oprawa
- prawdziwe ryciny z XVI do XIX wieku, odbite tym samym atramentem co tekst
- kursywa szeryfowa tylko w tytułach, reszta spokojnym krojem bezszeryfowym
- odpowiedzi zakryte paskiem okładki, dopóki się ich nie odkryje
- jeden czerwony przycisk na sprawę, ten najważniejszy

## Colors

Ciepłe brązy i pergamin, złoto jako światło, czerwień lakowa jako decyzja. Wszystkie kolory do użytku są zmiennymi na początku `components/page.css` i `app/globals.css`.

### Primary
- **Oxblood** (#7a1d15): główny przycisk, odnośniki i fokus na papierze. Ciemniejszy #5a1410 po najechaniu i wciśnięciu.

### Secondary
- **Gold** (#b8924d, #c8a25c, #d9b878, #ead3a0): linie, fokus, zaznaczenie w menu, odnośniki, ikony i tłoczone tytuły na ciemnym.

### Neutral
- **Desk** (#1b1108): tło. Tekst #ecdfc4, drugi plan #cdbf9f, drobny i podpowiedzi w polach #b7a888.
- **Paper** (#e2d6ba): kartka. Atrament #2a1810, drugi plan #5f4428, podpowiedzi w polach #74593a, wnętrze pól #f6efdc, ikony i słupki w brązie #7a4a1f.
- **Velvet** (#3a0f1c): tekst #f0dfd2, drugi plan #e0c3b8.

### Named Rules
**Zasada materiału.** Kolor tekstu wynika z tego, na czym leży. Zmienne `--p-*` są na papier, `--d-*` na pulpit, `--v-*` na aksamit. Nie mieszamy.
**Zasada trzech linii.** `rule` rozdziela wiersze, `frame` obejmuje księgę i regał, `line` obrysowuje to, co się klika albo wypełnia. Tylko `line` musi mieć kontrast 3:1, i ma.
**Zasada dwóch znaków.** Kolor nigdy nie jest jedyną informacją. Wynik odpowiedzi to słowo i kształt: ptaszek i „Tak. To samo.”, przekreślone kółko i „Częściowo”, krzyżyk i „Nie”.
**Zasada natężenia.** W wykresach jedna barwa od jasnej do ciemnej (#b98d3f, #8f6424, #653f12, #3a2108 na papierze). Tekst zostaje w kolorach tekstu.
**Wyjątek.** Oprawy książek, światło na papierze i cienie mają własne odcienie, zapisane przy swoim elemencie. To rysunek, nie paleta. Skóra pod złotym napisem jest na tyle ciemna, żeby napis miał kontrast 4,5:1 także w najjaśniejszym miejscu grzbietu.

## Typography

**Display:** Cormorant Garamond, 500, kursywa w tytułach, prosty w pytaniach i odpowiedziach. **Body:** Manrope 400 do 700. Obie czcionki idą z własnej domeny, więc działają bez sieci. Trzeciego kroju nie ma, także do liczb: wystarczą cyfry tabelaryczne.

### Hierarchy
- **Title page** (`--title-page`, 38 do 54 px): jeden na ekran.
- **Title XL** (`--title-xl`, 34 do 42 px): tytuł tematu w sesji, liczba powtórek na „Dziś”.
- **Title L** (`--title-l`, 30 px, na telefonie 27): nagłówek części, treść pytania.
- **Title M** (`--title-m`, 24 px): tytuł karty, długie pytanie, poprawna odpowiedź w Erracie.
- **Title S** (`--title-s`, 20 px): pasek sesji i nazwa w menu.
- **Body** (17 px, 1.6): najwyżej `--measure` (34em), czyli około 75 znaków w wierszu. Jednostka `ch` tu kłamie, bo zero w Manrope jest szersze od liter.
- **Row** (16 px): tytuł w liście i tabeli, treść odpowiedzi, pola.
- **Secondary** (15 px): przyciski i tekst pomocniczy.
- **Meta** (14 px): drugi plan.
- **Micro** (12 px): tylko dolne menu, licznik i oś wykresu. Mniejszego tekstu nie ma.

Poza skalą są trzy miejsca: napis na ekranie logowania (46 do 76 px), wynik sesji (64 px) i grzbiety książek, które muszą się zmieścić w swojej szerokości. W czytniku teorii rozmiar wybiera się samodzielnie.

## Layout

Kolumna do 1184 px, marginesy 32 px, na telefonie 20 px. Od 1024 px menu jest u góry, niżej na dole, pod kciukiem. Sekcje dzieli 60 px, wiersze listy linia i 18 px powietrza. Papier na telefonie sięga krawędzi ekranu tam, gdzie jest główną treścią.

## Elevation & Depth

Głębię dają materiały. Papier rzuca jeden miękki cień na blat, przyciski krótki cień pod spodem, listy na pulpicie są płaskie. Fokus to obwódka 2 px: złota na pulpicie, ciemnoczerwona na papierze.

Blat, półka, skóra, papier i aksamit to pięć małych tekstur w `components/ui/textures/` (razem około 32 KB). Skóra i papier są szare, a kolor dostają w CSS, więc nowa oprawa to jedna zmienna `--hide`. Światło pada zawsze z góry, od lampy.

Od 1024 px księga ma oprawę, blok kartek i grzbiet. W sesji lewy blok rośnie, a prawy maleje z każdym pytaniem, tak jak w czytanej książce.

## Motion

Duży ruch jest jeden: przewracana kartka między stronami sesji (`lib/page-turn.ts`). Trwa pół sekundy, działa tylko na rozkładówce od 900 px i kończy się od razu, gdy ktoś naciśnie klawisz albo dotknie ekranu. Na telefonie, przy ograniczonym ruchu i w przeglądarce bez View Transitions strona po prostu się zmienia.

## Imagery

Każda sekcja ma jedną planszę i dwa zbliżenia, opisane w `lib/prints.ts`. To prawdziwe dzieła z otwartych zbiorów, zawsze z autorem, tytułem i rokiem. Własne sekcje dostają „Świętego Hieronima w pracowni”, a pusty dzień „Czytanie przy lampie”.

- **Druk.** Plik to jeden kolor atramentu (38, 21, 13) z rysunkiem w kanale przezroczystości. Papier prześwituje sam, bez trybów mieszania. Ślad płyty dookoła robi `components/ui/print.css`.
- **Kolejność.** Na wstępie tematu cała plansza, przy pytaniach zbliżenia, przy wyniku znów całość.
- **Finalik** (`Tailpiece`): rycina na końcu strony, tylko gdy zostało na nią co najmniej 230 px. Nigdy nie odsuwa treści ani przycisku.
- **Pas** (`PrintStrip`): szeroki kadr w proporcji od 2,3 do 3, z własnym polem `band`, żeby nikomu nie uciąć głowy. Dotknięcie otwiera całą planszę. Na telefonie to winieta od krawędzi do krawędzi kartki.
- **Rycina dnia** (`printOfDay`): na „Dziś” codziennie pas z następnej sekcji na półce. Na komputerze to luźna karta wsunięta pod księgę, na telefonie winieta pod przyciskami.
- **Podmiana.** Nowy obraz dostaje nową nazwę pliku, bo stary siedzi w pamięci telefonu. Wymiary i komplet plików sprawdza `__tests__/prints.test.ts`.

## Shapes

Kartki mają ostre rogi, przyciski, pola i okna 3 px. Koło tylko dla pieczęci, awatara, liter przy odpowiedziach i kropek postępu. Końce słupków i grzbiety książek mają własne zaokrąglenia.

## Components

- **Przyciski** (`.btn-primary`, `.btn-ghost`, `.btn-paper`, `.btn-danger`): 46 px wysokości, czasownik i rzecz: „Zacznij miks”, „Zapisz nowe terminy”. Wyłączony ma 55% krycia, zajęty mówi, co robi: „Zapisuję…”.
- **Kartka** (`.slip`) i **księga** (`.tome`): papier na jedną sprawę i rozkładówka na dwie.
- **Wiersze** (`.rows`, `.row-link`): cała linia jest odnośnikiem, tytuł podkreśla się po najechaniu.
- **Zakryte zdanie** (`.cover`): brązowy pasek „Odkryj” w miejscu odpowiedzi.
- **Pola** (`.field`, `.input`, `.pick`): etykieta zawsze nad polem, błąd nad polem i słowami.
- **Stany** (`.empty`, `.alert`, `.skeleton`, `.page-status`): pusta lista mówi, skąd biorą się wpisy, błąd mówi, co zrobić, szkielet pojawia się dopiero, gdy czekanie trwa.
- **Komunikat na całą stronę** (`components/ui/PageMessage.tsx`): otwarta księga, po lewej słowa i przyciski, po prawej rycina. Tak wyglądają strona 404, błąd aplikacji i potwierdzenie dodanego tematu.
- **Regał** (`components/ui/Bookcase.tsx`): grzbiety z liczbą powtórek na zakładce. Tom jest tym grubszy, im więcej ma tematów, a kolor skóry i tłoczony znak są zawsze te same.
- **Znaki sekcji** (`components/ui/vault-signs.ts`): piętnaście własnych rysunków z pełnych kształtów, czytelnych od 20 px. Rysowane na siatce 32 px, jednym kolorem.
- **Znak aplikacji** (`components/ui/VaultMark.tsx`): biblioteka widziana przez dziurkę od klucza, w mosiężnej ramie, zawsze na ciemnym. W laku odciska się sam obrys.
- **Ikona** (`design/icon.svg`, gotowe pliki w `public/icons`): ten sam znak na skórzanej oprawie. Na kartę przeglądarki jest osobna, uproszczona wersja ustawiona na siatce 16 px. Zmieniona ikona dostaje nowe nazwy plików, bo Chrome nie odświeża jej pod starym adresem. Na iPhonie widać ją dopiero po ponownym dodaniu aplikacji do ekranu.

## Do's and Don'ts

### Do:
- **Do** pokazać jedną najważniejszą rzecz na ekran, resztę w prostych listach.
- **Do** liczyć i odmieniać: „1 powtórka”, „2 powtórki”, „5 powtórek” (`lib/plural.ts`).
- **Do** trzymać kontrast tekstu od 4,5:1 i pola dotyku od 24 px, główne od 44 px.
- **Do** dawać cofnięcie zamiast pytania „na pewno?”, gdy się da.

### Don't:
- **Don't** dodawać etykiet kapitalikami nad nagłówkami, stempli, dat rzymskich ani numerów porządkowych bez potrzeby.
- **Don't** używać kroju maszynowego ani znaków typu ✦ w roli ikon. Ikony w przyciskach i menu są z Lucide, znaki sekcji są własne.
- **Don't** wprowadzać aksamitu poza Salonem ani papieru pod samą nawigację.
- **Don't** wstawiać obrazu bez podpisu, bez pewnych praw albo udającego dawną rycinę.
- **Don't** pisać „Error Vault”, „streak”, „mastered”. Są polskie słowa: Errata, passa, opanowany.
