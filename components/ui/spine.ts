/** Kolor grzbietu sekcji: ten sam na półce, w regale i na oprawie księgi. */
const SPINE_BY_SLUG: Record<string, string> = {
  es: "spine-terracotta",
  psy: "spine-slate",
  wine: "spine-wine",
  en: "spine-oxford",
  art: "spine-lapis",
  music: "spine-aubergine",
  savoir: "spine-buff",
  phil: "spine-steel",
  hist: "spine-forest-v2",
  econ: "spine-oxford",
  blackjack: "spine-racing-v2",
  avia: "spine-lapis",
  excel: "spine-moss",
  sport: "spine-maroon",
  lit: "spine-forest-v2",
};
const SPARE_SPINES = [...new Set(Object.values(SPINE_BY_SLUG))];

/** Nowa sekcja też ma swój stały kolor, a nie wieczną szarość. */
export function spineFor(slug: string): string {
  let hash = 0;
  for (const c of slug) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return SPINE_BY_SLUG[slug] ?? SPARE_SPINES[hash % SPARE_SPINES.length]!;
}
