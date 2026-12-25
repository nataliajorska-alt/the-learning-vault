/** Kalendarz powtórek. Jednostką jest SESJA, nie pojedyncze pytanie: osiem
 *  dobrych odpowiedzi w jeden wieczór to jedna powtórka tematu, nie osiem.
 *  Zapisywanie odpowiedzi i sum tematu robi firestore-data, tutaj jest tylko
 *  czysta arytmetyka terminów. */

import type { Topic, TopicStatus } from "./types";

export type Verdict = "correct" | "partial" | "wrong";

export interface SrsUpdate {
  interval: number;
  ease: number;
  correctStreak: number;
  nextReview: Date;
  status: TopicStatus;
}

/** Pola tematu, których potrzebuje algorytm. Sumy (totalAttempts,
 *  totalCorrect) mają już uwzględniać odpowiedzi z bieżącej sesji. */
export type SrsState = Pick<
  Topic,
  "interval" | "ease" | "correctStreak" | "totalAttempts" | "totalCorrect"
> &
  Partial<Pick<Topic, "status" | "nextReview" | "lastStudiedAt">>;

/** Tyle udanych powtórek z rzędu potrzebuje temat, żeby zostać opanowany… */
export const MASTERY_STREAK = 4;
/** …o ile odstęp między nimi zdążył urosnąć do tylu dni. */
export const MASTERY_INTERVAL = 30;
/** Nawet opanowany temat wraca przynajmniej dwa razy w roku. */
export const MAX_INTERVAL = 180;

const PASS_RATIO = 0.8;
const PARTIAL_RATIO = 0.5;

/** Werdykt całej sesji: od 80% udana, od 50% częściowa, niżej do powtórzenia. */
export function sessionVerdict(verdicts: readonly Verdict[]): Verdict {
  if (verdicts.length === 0) return "wrong";
  const points = verdicts.reduce(
    (sum, v) => sum + (v === "correct" ? 1 : v === "partial" ? 0.5 : 0),
    0
  );
  const ratio = points / verdicts.length;
  if (ratio >= PASS_RATIO) return "correct";
  if (ratio >= PARTIAL_RATIO) return "partial";
  return "wrong";
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, days: number): Date {
  const out = startOfDay(d);
  out.setDate(out.getDate() + days);
  return out;
}

function asDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "object" && value && "toDate" in value) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

/** Czy to powtórka przed terminem (termin wypada najwcześniej jutro). Termin
 *  przesunięty przy rozkładaniu zaległości się nie liczy: odstęp dawno minął. */
export function isEarlyReview(state: SrsState, now: Date): boolean {
  if (!state.interval || state.status === "fresh") return false;
  const today = startOfDay(now).getTime();
  const last = asDate(state.lastStudiedAt);
  if (last && addDays(last, state.interval).getTime() <= today) return false;
  const due = asDate(state.nextReview);
  return due !== null && startOfDay(due).getTime() > today;
}

/** Nowy termin tematu po jednej sesji. */
export function applySrs(
  state: SrsState,
  verdict: Verdict,
  now: Date = new Date()
): SrsUpdate {
  let interval = state.interval ?? 0;
  let ease = state.ease ?? 2.5;
  let correctStreak = state.correctStreak ?? 0;
  const early = isEarlyReview(state, now);

  if (verdict === "correct" && early) {
    // Powtórka przed terminem utrwala, ale nie dowodzi, że pamięć wytrzymałaby
    // dłużej. Odstęp i seria zostają, tylko zegar rusza od dzisiaj.
  } else if (verdict === "correct") {
    correctStreak += 1;
    if (correctStreak === 1) interval = 1;
    else if (correctStreak === 2) interval = 3;
    else if (correctStreak === 3) interval = 7;
    else interval = Math.round(interval * ease);
    ease = Math.min(3.0, ease + 0.1);
  } else if (verdict === "partial") {
    // Bez kary dla serii. Świeży temat wraca za chwilę, dojrzały tylko się
    // skraca, żeby jedna słabsza sesja nie kasowała miesięcy pracy.
    const shortened =
      interval >= 14 ? Math.max(7, Math.round(interval / 2)) : 2;
    interval = early ? Math.min(shortened, interval) : shortened;
  } else {
    correctStreak = 0;
    interval = 1;
    ease = Math.max(1.3, ease - 0.2);
  }

  interval = Math.min(MAX_INTERVAL, Math.max(1, interval));

  const attempts = state.totalAttempts ?? 0;
  const wrongRatio =
    (attempts - (state.totalCorrect ?? 0)) / Math.max(1, attempts);

  let status: TopicStatus = "due";
  if (
    verdict === "correct" &&
    correctStreak >= MASTERY_STREAK &&
    interval >= MASTERY_INTERVAL
  ) {
    status = "mastered";
  } else if (attempts >= 4 && wrongRatio > 0.5) {
    status = "struggling";
  }

  return {
    interval,
    ease,
    correctStreak,
    nextReview: addDays(now, interval),
    status,
  };
}

/** Czy jedna kolejna udana powtórka w terminie przeniesie temat w "mastered".
 *  Symuluje applySrs, bo opanowanie zależy też od odstępu, nie tylko serii. */
export function nextCorrectMasters(topic: SrsState): boolean {
  if (topic.status === "mastered") return false;
  return (
    applySrs({ ...topic, nextReview: new Date(0) }, "correct").status ===
    "mastered"
  );
}
