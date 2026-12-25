/** Drobna korekta tekstu przy wyświetlaniu. W bazie zostaje tak, jak wpisano. */

/** Otwarcie „ zamknięte prostym " dostaje właściwy polski cudzysłów. */
export function tidy(text: string): string {
  return text.replace(/„([^„”"]*)"/g, "„$1”");
}

/** Skrót do pełnego słowa, z wielokropkiem tylko wtedy, gdy coś ucięto. */
export function clip(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = cut.lastIndexOf(" ");
  return `${cut.slice(0, end > max * 0.6 ? end : max).replace(/[\s,;:.–—-]+$/, "")}…`;
}
