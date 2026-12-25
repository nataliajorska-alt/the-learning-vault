/** Przeliczenie starych terminów. Dawniej każda dobra odpowiedź wydłużała odstęp,
 *  jakby była osobną powtórką, więc jeden udany wieczór odsuwał temat o miesiące.
 *  Tu odtwarzamy historię sesja po sesji, już według obecnych zasad. */

import { daysFromToday, isNew, isReviewDue, toMillis, urgency } from "./queue";
import {
  applySrs,
  sessionVerdict,
  startOfDay,
  type SrsState,
  type SrsUpdate,
  type Verdict,
} from "./spaced-repetition";
import { countsAsCorrect } from "./session-outcome";
import type { Topic } from "./types";

export interface PastAnswer {
  topicId: string;
  /** null: pytanie dnia, które terminów nie rusza */
  sessionId: string | null;
  verdict: Verdict;
  at: number;
}

export interface Reschedule {
  topic: Topic;
  /** tyle prawdziwych powtórek ma za sobą temat */
  sessions: number;
  after: SrsUpdate & { lastStudiedAt: Date };
}

/** Więcej niż tyle powtórek dziennie zniechęca, więc zaległości rozkładamy. */
export const PER_DAY = 10;
/** Bez takiej części historii wynik byłby zgadywaniem. */
const KNOWN_ENOUGH = 0.8;

/** Tematy, którym termin, odstęp albo stan się zmieni. */
export function rescheduleTopics(
  topics: readonly Topic[],
  answers: readonly PastAnswer[],
  /** sesje, które nie przesuwają terminów (powtórki Erraty) */
  ignored: ReadonlySet<string> = new Set(),
  now = Date.now()
): Reschedule[] {
  const byTopic = new Map<string, PastAnswer[]>();
  for (const a of answers) {
    const list = byTopic.get(a.topicId);
    if (list) list.push(a);
    else byTopic.set(a.topicId, [a]);
  }

  const replayed: Reschedule[] = [];
  for (const topic of topics) {
    const known = byTopic.get(topic.id) ?? [];
    if (isNew(topic) || known.length < (topic.totalAttempts ?? 0) * KNOWN_ENOUGH) continue;
    const result = replay(known.filter((a) => a.sessionId && !ignored.has(a.sessionId)));
    if (result) replayed.push({ topic, ...result });
  }
  return spread(replayed, topics, now).filter(changed);
}

function replay(answers: readonly PastAnswer[]): Omit<Reschedule, "topic"> | null {
  const sessions = new Map<string, { at: number; verdicts: Verdict[] }>();
  for (const a of answers) {
    const s = sessions.get(a.sessionId!) ?? { at: 0, verdicts: [] };
    s.at = Math.max(s.at, a.at);
    s.verdicts.push(a.verdict);
    sessions.set(a.sessionId!, s);
  }
  let state: SrsState = {
    interval: 0,
    ease: 2.5,
    correctStreak: 0,
    totalAttempts: 0,
    totalCorrect: 0,
    status: "fresh",
  };
  let after: Reschedule["after"] | null = null;
  for (const { at, verdicts } of [...sessions.values()].sort((a, b) => a.at - b.at)) {
    state.totalAttempts += verdicts.length;
    state.totalCorrect += verdicts.filter(countsAsCorrect).length;
    const when = new Date(at);
    after = { ...applySrs(state, sessionVerdict(verdicts), when), lastStudiedAt: when };
    state = { ...state, ...after };
  }
  return after && { sessions: sessions.size, after };
}

/** Tematy, które wróciłyby wszystkie naraz, dostają kolejne dni od jutra, od
 *  najpilniejszego. Temat, który i tak już czeka, zachowuje swój termin. */
function spread(
  rows: readonly Reschedule[],
  topics: readonly Topic[],
  now: number
): Reschedule[] {
  const afterOf = new Map(rows.map((r) => [r.topic.id, r.after]));
  const planned = new Map<number, number>();
  const returning: Reschedule[] = [];
  const dates = new Map<string, Date>();
  for (const topic of topics) {
    if (isNew(topic)) continue;
    const day = daysFromToday((afterOf.get(topic.id) ?? topic).nextReview, now);
    if (day >= 1) planned.set(day, (planned.get(day) ?? 0) + 1);
  }
  for (const r of rows) {
    if (daysFromToday(r.after.nextReview, now) > 0) continue;
    if (isReviewDue(r.topic, now)) dates.set(r.topic.id, new Date(toMillis(r.topic.nextReview)));
    else returning.push(r);
  }
  let day = 1;
  for (const r of returning.sort(
    (a, b) => urgency({ ...b.topic, ...b.after }, now) - urgency({ ...a.topic, ...a.after }, now)
  )) {
    while ((planned.get(day) ?? 0) >= PER_DAY) day++;
    planned.set(day, (planned.get(day) ?? 0) + 1);
    const date = startOfDay(new Date(now));
    date.setDate(date.getDate() + day);
    dates.set(r.topic.id, date);
  }
  return rows.map((r) => {
    const nextReview = dates.get(r.topic.id);
    return nextReview ? { ...r, after: { ...r.after, nextReview } } : r;
  });
}

/** O ile dni przesunie się termin. Ujemne: temat wróci wcześniej. */
export function dateShift({ topic, after }: Reschedule): number {
  return daysFromToday(after.nextReview, toMillis(topic.nextReview));
}

function changed(row: Reschedule): boolean {
  return (
    row.topic.interval !== row.after.interval ||
    row.topic.status !== row.after.status ||
    dateShift(row) !== 0
  );
}

/** Czy są tematy z terminem policzonym po staremu: nowe sesje zapisują też datę. */
export function hasOldSchedule(topics: readonly Topic[]): boolean {
  return topics.some((t) => !isNew(t) && !t.lastStudiedAt);
}
