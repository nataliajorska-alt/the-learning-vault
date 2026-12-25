/** Kolejka nauki: jedno miejsce, które wie, co jest „na dziś". Wszystkie
 *  liczniki w aplikacji (nawigacja, Dziś, Ucz mnie, Sekcje, Statystyki) biorą
 *  liczby stąd, więc nie mogą się ze sobą kłócić. */

import type { Topic } from "./types";

const DAY_MS = 86_400_000;

export function toMillis(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "object" && "toMillis" in value) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === "object" && "toDate" in value) {
    return (value as { toDate: () => Date }).toDate().getTime();
  }
  return 0;
}

/** Ile dni kalendarzowych dzieli datę od dziś: 0 = dziś, 1 = jutro, −2 = przedwczoraj. */
export function daysFromToday(value: unknown, now = Date.now()): number {
  const day = (ms: number) => {
    const d = new Date(ms);
    // UTC z lokalnych składowych: różnica dni nie potknie się o zmianę czasu
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((day(toMillis(value)) - day(now)) / DAY_MS);
}

/** Temat jeszcze nieotwarty. */
export function isNew(topic: Topic): boolean {
  return topic.status === "fresh";
}

/** Powtórka na dziś albo zaległa. Liczy się dzień, nie godzina: temat
 *  z terminem „dziś" czeka od rana, nie dopiero od pory ostatniej sesji. */
export function isReviewDue(topic: Topic, now = Date.now()): boolean {
  return !isNew(topic) && daysFromToday(topic.nextReview, now) <= 0;
}

/** Cokolwiek do zrobienia z tym tematem dziś: nowy albo do powtórki. */
export function isTopicDue(topic: Topic, now = Date.now()): boolean {
  return isNew(topic) || isReviewDue(topic, now);
}

/** Pilność powtórki: ile spóźnienia przypada na długość odstępu. Trzy dni po
 *  terminie przy odstępie 1 dnia grożą zapomnieniem bardziej niż przy 60. */
export function urgency(topic: Topic, now = Date.now()): number {
  const late = Math.max(0, -daysFromToday(topic.nextReview, now));
  const relative = (late + 1) / Math.max(1, topic.interval || 1);
  return topic.status === "struggling" ? relative + 1000 : relative;
}

export interface Queue {
  /** powtórki na dziś, od najpilniejszej */
  reviews: Topic[];
  /** nieotwarte tematy, od najdawniej dodanego */
  fresh: Topic[];
}

export function buildQueue(topics: readonly Topic[], now = Date.now()): Queue {
  return {
    reviews: topics
      .filter((t) => isReviewDue(t, now))
      .sort(
        (a, b) =>
          urgency(b, now) - urgency(a, now) ||
          toMillis(a.nextReview) - toMillis(b.nextReview)
      ),
    fresh: topics
      .filter(isNew)
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt)),
  };
}

/** Kiedy ostatnio odbyła się sesja z tym tematem (0 = nigdy). Starsze tematy nie
 *  mają tej daty zapisanej, ale każda sesja ustawiała termin na „dziś + odstęp",
 *  więc cofnięcie o odstęp daje jej dzień. */
export function lastStudied(topic: Topic, now = Date.now()): number {
  if (topic.lastStudiedAt) return toMillis(topic.lastStudiedAt);
  const due = toMillis(topic.nextReview);
  if (isNew(topic) || !topic.interval || !due) return 0;
  const d = new Date(due);
  d.setDate(d.getDate() - topic.interval);
  // Data z przyszłości znaczy, że ktoś zmienił termin ręcznie: wtedy nie wiemy.
  return daysFromToday(d, now) > 0 ? 0 : d.getTime();
}

/** Powtórki przypadające dokładnie za `day` dni (1 = jutro). */
export function reviewsOnDay(
  topics: readonly Topic[],
  day: number,
  now = Date.now()
): number {
  return topics.filter((t) => !isNew(t) && daysFromToday(t.nextReview, now) === day)
    .length;
}

/** Powtórki od jutra do `days` dni włącznie. */
export function reviewsWithin(
  topics: readonly Topic[],
  days: number,
  now = Date.now()
): number {
  return topics.filter((t) => {
    if (isNew(t)) return false;
    const d = daysFromToday(t.nextReview, now);
    return d >= 1 && d <= days;
  }).length;
}

export type DisplayStatus = "new" | "due" | "hard" | "scheduled" | "mastered";

/** Stan do pokazania na karcie. Zapisany `status: "due"` znaczy tylko „w toku",
 *  więc o tym, czy karta czeka dziś, rozstrzyga termin. */
export function displayStatus(topic: Topic, now = Date.now()): DisplayStatus {
  if (isNew(topic)) return "new";
  if (topic.status === "struggling") return "hard";
  if (isReviewDue(topic, now)) return "due";
  return topic.status === "mastered" ? "mastered" : "scheduled";
}

export const DISPLAY_STATUS_LABEL: Record<DisplayStatus, string> = {
  new: "Nowy",
  due: "Do powtórki",
  hard: "Trudny",
  scheduled: "W rytmie",
  mastered: "Opanowany",
};
