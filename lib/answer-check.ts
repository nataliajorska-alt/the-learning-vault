import { answersMatch, normalizeAnswer } from "./answer-normalization";
import type { Question } from "./types";
import type { Verdict } from "./spaced-repetition";

/** Skąd bierze się ocena wpisanej odpowiedzi:
 *  - `exact`  zgadza się co do znaku (poza wielkością liter i interpunkcją)
 *  - `accent` dobra, ale bez polskich albo hiszpańskich znaków
 *  - `near`   różni się literą lub dwiema, więc to może być literówka
 *  - `off`    inna odpowiedź */
export type Closeness = "exact" | "accent" | "near" | "off";

function loose(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]!;
      row[j] = Math.min(
        above + 1,
        row[j - 1]! + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      diagonal = above;
    }
  }
  return row[b.length]!;
}

/** Warianty rozdzielone ukośnikiem ze spacjami albo kreską pionową: każdy jest dobry. */
function variants(expected: string): string[] {
  const parts = expected.split(/\s+\/\s+|\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
  return parts.length > 1 ? [expected, ...parts] : [expected];
}

/** Pusty klucz odpowiedzi znaczy „w lukę nic nie pasuje", np. angielskie zero article. */
const NOTHING = /^(?:[-–—0ø]+|nic|brak|zero(?: article)?|none|nothing|puste)$/i;

export function compareTyped(given: string, expected: string): Closeness {
  const g = given.trim();
  if (!g) return "off";
  if (!expected.trim()) return NOTHING.test(g) ? "exact" : "off";
  let best: Closeness = "off";
  for (const v of variants(expected)) {
    if (answersMatch(g, v)) {
      if (loose(g) === loose(v) || normalizeAnswer(v) === loose(v)) return "exact";
      best = "accent";
      continue;
    }
    if (best !== "off") continue;
    const a = normalizeAnswer(g);
    const b = normalizeAnswer(v);
    // przy liczbach i krótkich słowach jedna litera to już inna odpowiedź
    if (b.length < 5 || /\d/.test(b)) continue;
    if (editDistance(a, b) <= (b.length >= 10 ? 2 : 1)) best = "near";
  }
  return best;
}

export function checkTyped(
  given: string,
  expected: string
): { verdict: Verdict; closeness: Closeness } {
  const closeness = compareTyped(given, expected);
  return {
    verdict: closeness === "exact" || closeness === "accent" ? "correct" : "wrong",
    closeness,
  };
}

export function checkClosed(question: Question, optionIndex: number): Verdict {
  return optionIndex === Number(question.correctAnswer) ? "correct" : "wrong";
}
