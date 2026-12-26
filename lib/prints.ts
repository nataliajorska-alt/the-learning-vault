/** Ryciny drukowane w księdze: jedna na sekcję, cała plansza i dwa zbliżenia.
 *  Skany z otwartych zbiorów The Metropolitan Museum of Art (CC0). Pliki
 *  w `public/prints` to sam atrament na przezroczystym tle, więc układają się na
 *  każdym papierze. Podpis nie może podpowiadać odpowiedzi na żadne pytanie. */

export interface PrintFrame {
  file: string;
  w: number;
  h: number;
  /** co widać, dla czytnika ekranu */
  alt: string;
}

export interface Print {
  author: string;
  title: string;
  year: string;
  /** numer obiektu w zbiorach Met */
  metId: number;
  /** kadr na szeroki pas (winieta i rycina dnia), dobrany pod proporcje od 2,3 do 3 */
  band: { frame: number; focus: string };
  /** pierwsza jest cała plansza, potem zbliżenia */
  frames: readonly PrintFrame[];
}

export const PRINTS = {
  es: {
    author: "Francisco Goya",
    title: "¡Qué pico de oro!",
    year: "1799",
    metId: 380701,
    band: { frame: 1, focus: "40% 22%" },
    frames: [
      { file: "es.avif", w: 595, h: 900, alt: "Papuga przemawia z pulpitu, a mnisi słuchają jej z otwartymi ustami." },
      { file: "es-2.avif", w: 800, h: 606, alt: "Papuga na pulpicie z uniesioną łapą." },
      { file: "es-3.avif", w: 800, h: 662, alt: "Zasłuchani mnisi z otwartymi ustami." },
    ],
  },
  phil: {
    author: "Albrecht Dürer",
    title: "Melencolia I",
    year: "1514",
    metId: 336228,
    band: { frame: 1, focus: "50% 6%" },
    frames: [
      { file: "phil.avif", w: 699, h: 900, alt: "Skrzydlata postać siedzi zamyślona wśród narzędzi, obok niej drabina, klepsydra i wielka bryła kamienia." },
      { file: "phil-2.avif", w: 800, h: 736, alt: "Skrzydlata postać w wieńcu opiera głowę na dłoni." },
      { file: "phil-3.avif", w: 800, h: 725, alt: "Klepsydra, dzwon i kwadrat magiczny na ścianie." },
    ],
  },
  art: {
    author: "Albrecht Dürer",
    title: "Rysownik lutni",
    year: "1525",
    metId: 387741,
    band: { frame: 0, focus: "50% 0%" },
    frames: [
      { file: "art.avif", w: 900, h: 648, alt: "Dwaj mężczyźni przenoszą kształt lutni na papier punkt po punkcie, za pomocą ramy i sznurka." },
      { file: "art-2.avif", w: 789, h: 800, alt: "Mężczyzna przykłada sznurek do lutni leżącej na stole." },
      { file: "art-3.avif", w: 800, h: 576, alt: "Rysownik przy ramie, na papierze lutnia z samych kropek." },
    ],
  },
  hist: {
    author: "Giovanni Battista Piranesi",
    title: "Koloseum z lotu ptaka",
    year: "1776",
    metId: 360270,
    band: { frame: 0, focus: "50% 45%" },
    frames: [
      { file: "hist.avif", w: 900, h: 625, alt: "Koloseum widziane z góry, z areną pośrodku i zrujnowanymi piętrami arkad." },
      { file: "hist-2.avif", w: 800, h: 499, alt: "Arena Koloseum, na niej drobne sylwetki ludzi." },
      { file: "hist-3.avif", w: 800, h: 604, alt: "Rząd arkad i zniszczone schody widowni." },
    ],
  },
  econ: {
    author: "Pieter van der Heyden według Pietera Bruegla starszego",
    title: "Bitwa o pieniądze",
    year: "po 1570",
    metId: 338702,
    band: { frame: 2, focus: "50% 40%" },
    frames: [
      { file: "econ.avif", w: 900, h: 644, alt: "Skarbonki, beczki i skrzynie pełne monet walczą ze sobą na miecze i włócznie." },
      { file: "econ-2.avif", w: 800, h: 605, alt: "Okuta skrzynia, z której sypią się monety." },
      { file: "econ-3.avif", w: 800, h: 660, alt: "Skarbonki w hełmach i z mieczami w ścisku bitwy." },
    ],
  },
  en: {
    author: "William Hogarth",
    title: "Uczeni na wykładzie",
    year: "1736",
    metId: 392598,
    band: { frame: 2, focus: "50% 37%" },
    frames: [
      { file: "en.avif", w: 761, h: 900, alt: "Tłum słuchaczy w biretach: jedni ziewają, inni śpią albo się krzywią, a wykładowca czyta z kartki." },
      { file: "en-2.avif", w: 800, h: 531, alt: "Wykładowca czyta z kartki, słuchacze odwracają głowy." },
      { file: "en-3.avif", w: 800, h: 450, alt: "Rząd znudzonych twarzy w biretach." },
    ],
  },
  savoir: {
    author: "Robert de Launay według Jeana-Michela Moreau młodszego",
    title: "Pożegnanie",
    year: "1777",
    metId: 364281,
    band: { frame: 1, focus: "50% 30%" },
    frames: [
      { file: "savoir.avif", w: 727, h: 900, alt: "Dama w szerokiej sukni wychodzi z loży w teatrze, a elegancki mężczyzna całuje ją w rękę." },
      { file: "savoir-2.avif", w: 800, h: 743, alt: "Dama z piórami we włosach pochyla się ku mężczyźnie, który całuje ją w rękę." },
      { file: "savoir-3.avif", w: 670, h: 800, alt: "Postać w drzwiach loży, w głębi zdobiony sufit teatru." },
    ],
  },
  avia: {
    author: "Francisco Goya",
    title: "Sposób latania",
    year: "około 1815",
    metId: 384325,
    band: { frame: 0, focus: "40% 40%" },
    frames: [
      { file: "avia.avif", w: 900, h: 603, alt: "Ludzie unoszą się nocą na skrzydłach podobnych do nietoperzowych, sterowanych linkami." },
      { file: "avia-2.avif", w: 800, h: 625, alt: "Lotnik w ptasim hełmie trzyma rozpięte skrzydła." },
      { file: "avia-3.avif", w: 800, h: 499, alt: "Żebrowane skrzydło na tle nocnego nieba." },
    ],
  },
  sport: {
    author: "Frans Huys według Pietera Bruegla starszego",
    title: "Łyżwiarze przed bramą św. Jerzego w Antwerpii",
    year: "około 1558",
    metId: 338697,
    band: { frame: 0, focus: "50% 45%" },
    frames: [
      { file: "sport.avif", w: 900, h: 654, alt: "Dziesiątki łyżwiarzy na zamarzniętej fosie pod murami miasta, jedni jadą, inni leżą." },
      { file: "sport-2.avif", w: 800, h: 520, alt: "Łyżwiarze na lodzie, jeden właśnie się przewrócił." },
      { file: "sport-3.avif", w: 800, h: 517, alt: "Brama miejska i wóz na moście nad zamarzniętą fosą." },
    ],
  },
  psy: {
    author: "Francisco Goya",
    title: "Gdy rozum śpi, budzą się potwory",
    year: "1799",
    metId: 338473,
    band: { frame: 1, focus: "50% 40%" },
    frames: [
      { file: "psy.avif", w: 600, h: 900, alt: "Mężczyzna zasnął z głową na stole, a za nim zrywają się sowy, nietoperze i czujny ryś." },
      { file: "psy-2.avif", w: 800, h: 477, alt: "Śpiący z głową na ramionach, nad nim sowy." },
      { file: "psy-3.avif", w: 800, h: 790, alt: "Nietoperze lecące w ciemności." },
    ],
  },
  music: {
    author: "William Hogarth",
    title: "Rozwścieczony muzyk",
    year: "1741",
    metId: 403227,
    band: { frame: 1, focus: "50% 60%" },
    frames: [
      { file: "music.avif", w: 900, h: 742, alt: "Skrzypek zatyka uszy w oknie, bo pod nim hałasuje cała ulica: obój, bęben i krzyk przekupniów." },
      { file: "music-2.avif", w: 800, h: 632, alt: "Skrzypek w oknie zatyka sobie uszy." },
      { file: "music-3.avif", w: 628, h: 800, alt: "Mleczarka z naczyniem na głowie i dziecko z bębnem." },
    ],
  },
  excel: {
    author: "Jost Amman według Wenzla Jamnitzera",
    title: "Perspectiva Corporum Regularium",
    year: "1568",
    metId: 339008,
    band: { frame: 0, focus: "50% 4%" },
    frames: [
      { file: "excel.avif", w: 900, h: 666, alt: "Dwie ażurowe bryły geometryczne na rzeźbionych podstawkach." },
      { file: "excel-2.avif", w: 661, h: 800, alt: "Ażurowa bryła złożona z trójkątów i pięciokątów." },
      { file: "excel-3.avif", w: 669, h: 800, alt: "Bryła, której ściany układają się w gwiazdy." },
    ],
  },
  wine: {
    author: "Philippe Louis Parizeau według François Bouchera",
    title: "Winobranie",
    year: "XVIII wiek",
    metId: 394646,
    band: { frame: 2, focus: "50% 40%" },
    frames: [
      { file: "wine.avif", w: 900, h: 661, alt: "Winobranie: mężczyzna niesie na plecach kosz pełen winorośli, wokół odpoczywają zbieracze." },
      { file: "wine-2.avif", w: 800, h: 713, alt: "Zbieracze odpoczywają w cieniu drzewa." },
      { file: "wine-3.avif", w: 800, h: 652, alt: "Mężczyzna zgięty pod koszem pełnym winorośli." },
    ],
  },
  blackjack: {
    author: "William Hogarth",
    title: "Kariera rozpustnika, plansza 6",
    year: "1735",
    metId: 403225,
    band: { frame: 2, focus: "50% 40%" },
    frames: [
      { file: "blackjack.avif", w: 900, h: 734, alt: "Sala gry w Londynie: przegrany klęczy z uniesioną pięścią, a reszta gra dalej, choć pod sufitem widać dym." },
      { file: "blackjack-2.avif", w: 752, h: 800, alt: "Przegrany klęczy obok przewróconego krzesła i wygraża pięścią." },
      { file: "blackjack-3.avif", w: 800, h: 766, alt: "Gracze przy stole liczą pieniądze, za nimi strażnik z latarnią." },
    ],
  },
  lit: {
    author: "Rembrandt",
    title: "Jan Six",
    year: "1647",
    metId: 373085,
    band: { frame: 1, focus: "50% 50%" },
    frames: [
      { file: "lit.avif", w: 724, h: 900, alt: "Młody mężczyzna czyta, oparty o parapet otwartego okna, a reszta pokoju tonie w mroku." },
      { file: "lit-2.avif", w: 800, h: 721, alt: "Jan Six czyta w świetle padającym z okna." },
      { file: "lit-3.avif", w: 800, h: 782, alt: "Stos ksiąg na krześle w ciemnym kącie pokoju." },
    ],
  },
  studio: {
    author: "Albrecht Dürer",
    title: "Święty Hieronim w pracowni",
    year: "1514",
    metId: 336229,
    band: { frame: 2, focus: "50% 20%" },
    frames: [
      { file: "studio.avif", w: 686, h: 900, alt: "Uczony pisze przy stole w zalanej słońcem pracowni, na podłodze śpią lew i pies." },
      { file: "studio-2.avif", w: 766, h: 727, alt: "Święty Hieronim pochylony nad pulpitem." },
      { file: "studio-3.avif", w: 800, h: 382, alt: "Lew i pies drzemią obok siebie na podłodze." },
    ],
  },
  lamp: {
    author: "James McNeill Whistler",
    title: "Czytanie przy lampie",
    year: "około 1859",
    metId: 372692,
    band: { frame: 0, focus: "50% 60%" },
    frames: [
      { file: "lamp.avif", w: 669, h: 900, alt: "Kobieta czyta wygodnie w fotelu przy wysokiej lampie, przed nią filiżanka." },
    ],
  },
} satisfies Record<string, Print>;

/** Rycina sekcji. Sekcja spoza listy dostaje pracownię uczonego. */
export function printFor(slug: string | undefined): Print {
  return (PRINTS as Record<string, Print>)[slug ?? ""] ?? PRINTS.studio;
}

export const printSrc = (frame: PrintFrame) => `/prints/${frame.file}`;

export interface Plate {
  print: Print;
  frame: PrintFrame;
}

/** Rycina do każdego pytania sesji. Kolejne pytania z tej samej sekcji pokazują
 *  kolejne kadry: najpierw całą planszę, potem zbliżenia. `shown` to liczba kadrów,
 *  które sesja pokazała już przed pierwszym pytaniem. */
export function plateSequence(slugs: readonly (string | undefined)[], shown = 0): Plate[] {
  const seen = new Map<Print, number>();
  return slugs.map((slug) => {
    const print = printFor(slug);
    const n = seen.get(print) ?? shown;
    seen.set(print, n + 1);
    return { print, frame: print.frames[n % print.frames.length]! };
  });
}

export const wholePlate = (print: Print): Plate => ({ print, frame: print.frames[0]! });

/** „Francisco Goya, „¡Qué pico de oro!”, fragment, 1799" */
export function printCaption({ print, frame }: Plate): string {
  // Po nazwie pliku, bo strona z serwera dostaje kopię danych, a nie te same obiekty.
  const detail = frame.file === print.frames[0]!.file ? "" : ", fragment";
  return `${print.author}, „${print.title}”${detail}, ${print.year}`;
}

/** Ściąga obraz z wyprzedzeniem, żeby kolejna strona nie otwierała się pusta. */
export function preloadPlate(plate: Plate | undefined): void {
  if (!plate || typeof Image === "undefined") return;
  new Image().src = printSrc(plate.frame);
}
