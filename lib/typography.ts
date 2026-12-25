/** Drobna korekta tekstu przy wyświetlaniu. W bazie zostaje tak, jak wpisano. */

const NBSP = "\u00a0";

/** Otwarcie „ zamknięte prostym " dostaje właściwy polski cudzysłów, a „i", „w"
 *  czy liczba nie zostają same na końcu wiersza. */
export function tidy(text: string): string {
  // Dwa przebiegi, bo w „i w domu" pierwszy zużywa spację przed drugim słowem.
  const tie = (s: string) =>
    s.replace(/(^|[\s(„])([aiouwzAIOUWZ]) (?=\S)/g, `$1$2${NBSP}`);
  return tie(tie(text.replace(/„([^„”"]*)"/g, "„$1”"))).replace(
    /(\d) (?=\p{L})/gu,
    `$1${NBSP}`
  );
}

/** Skrót do pełnego słowa, z wielokropkiem tylko wtedy, gdy coś ucięto. */
export function clip(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = cut.lastIndexOf(" ");
  return `${cut.slice(0, end > max * 0.6 ? end : max).replace(/[\s,;:.–—-]+$/, "")}…`;
}
