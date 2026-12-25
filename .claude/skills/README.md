# Skille w tym repo

Claude Code widzi je automatycznie w każdej sesji na tym repo. Można je wywołać nazwą (`/impeccable`) albo po prostu poprosić o rzecz, do której służą.

| Skill | Do czego | Źródło i wersja | Licencja |
|---|---|---|---|
| `impeccable` | ocena, projektowanie i dopieszczanie wyglądu | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) 4.13.20, `dfc1d237` | Apache 2.0 |
| `taste-copywriting` | przyciski, komunikaty, opisy | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill), `bada7b70` | MIT |
| `design-taste-frontend` | nowe strony i redesign, gdy coś wygląda „jak z AI" | to samo repo, `bada7b70`, wersja odchudzona | MIT |
| `frontend-design` | kierunek i typografia nowego ekranu | skill Anthropic | Apache 2.0 |
| `awesome-design-md` | 134 opisy stylu marek, np. „zrób jak Notion" | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md), `990a5dcc` | MIT |
| `playwright-cli` | klikanie i testowanie stron w przeglądarce | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli), `e21cc1fb` | Apache 2.0 |
| `img2threejs` | model 3D z jednego zdjęcia | [img2threejs/img2threejs](https://github.com/img2threejs/img2threejs) 2.5.0, `d4a67955` | Apache 2.0 |

## Co różni się od oryginałów

- **design-taste-frontend**: same wytyczne. Bez skryptów, bez 112 MB materiałów i bez haka `Stop`, który po każdej odpowiedzi uruchamiał skrypt z limitem 10 minut.
- **img2threejs**: bez testów, materiałów demo i notatek opiekunów projektu.
- **awesome-design-md**: oryginał to sama kolekcja plików. `SKILL.md` i `INDEX.md` dopisano tutaj, żeby dało się z niej korzystać jak ze skilla.
- Pozostałe są skopiowane bez zmian.

## Warto wiedzieć przed użyciem

- `impeccable` przy pierwszym poleceniu pobiera z GitHuba swój silnik i sprawdza jego sumę kontrolną. Zbieranie statystyk jest wyłączone w `.impeccable/config.json`.
- `img2threejs` buduje modele proceduralne za darmo. Tryb z teksturami wymaga płatnego konta u zewnętrznego dostawcy.
- `playwright-cli` potrzebuje polecenia `npm install -g @playwright/cli@latest`. Jak otworzyć aplikację z danymi demo, bez logowania przez Google: sekcja „Tryb demo" w głównym `README.md`.

## Aktualizacja

Skopiuj folder skilla z repo źródłowego, powtórz opisane wyżej zmiany i popraw wersję w tabeli.
