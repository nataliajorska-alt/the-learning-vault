/** Statystyki: czyste wyliczenia z sesji i odpowiedzi. */

import { plPlural } from "./plural";
import { daysFromToday, toMillis } from "./queue";
import type { StudySession, Topic, Vault } from "./types";

/** Tyle tygodni mieści dziennik; tyle samo dni wstecz trzeba wczytać. */
export const WEEKS = 13;
export const HISTORY_DAYS = WEEKS * 7;

export interface Totals {
  sessions: number;
  questions: number;
  correct: number;
  seconds: number;
}
export interface Day extends Totals {
  date: Date;
}
export interface Week extends Totals {
  /** od poniedziałku; w bieżącym tygodniu tylko do dziś */
  days: Day[];
}

const zero = (): Totals => ({ sessions: 0, questions: 0, correct: 0, seconds: 0 });

function add(to: Totals, x: Totals): void {
  to.sessions += x.sessions;
  to.questions += x.questions;
  to.correct += x.correct;
  to.seconds += x.seconds;
}

export function sum(items: readonly Totals[]): Totals {
  const out = zero();
  items.forEach((x) => add(out, x));
  return out;
}

/** Sesja liczy się od pierwszej odpowiedzi. Same otwarcia strony nie są nauką. */
export function countedSessions(sessions: readonly StudySession[]): StudySession[] {
  return sessions
    .filter((s) => (s.questionsAttempted ?? 0) > 0 && toMillis(s.startedAt) > 0)
    .sort((a, b) => toMillis(b.startedAt) - toMillis(a.startedAt));
}

const sessionTotals = (s: StudySession): Totals => ({
  sessions: 1,
  questions: s.questionsAttempted,
  correct: s.questionsCorrect ?? 0,
  seconds: s.duration ?? 0,
});

/** Ostatnie 13 tygodni, dzień po dniu, od najdawniejszego. */
export function studyWeeks(sessions: readonly StudySession[], now = Date.now()): Week[] {
  const byDay = new Map<number, Totals>();
  for (const s of countedSessions(sessions)) {
    const ago = -daysFromToday(s.startedAt, now);
    const day = byDay.get(ago) ?? zero();
    add(day, sessionTotals(s));
    byDay.set(ago, day);
  }
  const today = new Date(now);
  const weekday = (today.getDay() + 6) % 7; // poniedziałek = 0
  return Array.from({ length: WEEKS }, (_, w) => {
    const mondayAgo = weekday + (WEEKS - 1 - w) * 7;
    const days = Array.from({ length: Math.min(7, mondayAgo + 1) }, (_, d): Day => {
      const ago = mondayAgo - d;
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
      return { ...(byDay.get(ago) ?? zero()), date };
    });
    return { ...sum(days), days };
  });
}

/** Suma z `length` dni, które skończyły się `skip` dni temu. */
export function totalsOfDays(weeks: readonly Week[], length: number, skip = 0): Totals {
  const days = weeks.flatMap((w) => w.days);
  const end = days.length - skip;
  return sum(days.slice(Math.max(0, end - length), end));
}

/** Procent dobrych odpowiedzi albo null, gdy nie było żadnej. */
export function accuracy(t: Pick<Totals, "questions" | "correct">): number | null {
  return t.questions > 0 ? Math.round((t.correct / t.questions) * 100) : null;
}

/** Natężenie dnia: 0 to wolne, 1 krótka sesja, 4 naprawdę dużo. */
export const DAY_LEVELS = [1, 10, 25, 50] as const;
export function dayLevel(questions: number): number {
  return DAY_LEVELS.filter((min) => questions >= min).length;
}

export interface WeakSpot {
  topic: Topic;
  wrong: number;
  total: number;
  /** umiejętność, na której pada najwięcej błędów, o ile padły przynajmniej dwa */
  skill: string | null;
}

interface Answer {
  topicId: string;
  isCorrect: boolean;
  skill?: string | null;
}

/** Tematy, w których ostatnio pada najwięcej błędów. Jedna pomyłka to jeszcze
 *  nie słaby punkt. */
export function weakSpots(
  answers: readonly Answer[],
  topics: readonly Topic[],
  limit = 5
): WeakSpot[] {
  const byTopic = new Map<string, { wrong: number; total: number; skills: Map<string, number> }>();
  for (const a of answers) {
    const row = byTopic.get(a.topicId) ?? { wrong: 0, total: 0, skills: new Map() };
    row.total += 1;
    if (!a.isCorrect) {
      row.wrong += 1;
      const skill = a.skill?.trim();
      if (skill) row.skills.set(skill, (row.skills.get(skill) ?? 0) + 1);
    }
    byTopic.set(a.topicId, row);
  }
  return topics
    .flatMap((topic): WeakSpot[] => {
      const row = byTopic.get(topic.id);
      if (!row || row.wrong < 2) return [];
      const top = [...row.skills].sort((a, b) => b[1] - a[1])[0];
      return [
        { topic, wrong: row.wrong, total: row.total, skill: top && top[1] > 1 ? top[0] : null },
      ];
    })
    .sort((a, b) => b.wrong - a.wrong || b.wrong / b.total - a.wrong / a.total)
    .slice(0, limit);
}

export interface VaultAccuracy {
  vault: Vault;
  total: number;
  pct: number;
}

/** Trafność w sekcjach, od najsłabszej. Z garstki odpowiedzi procent nic nie
 *  mówi, więc takie sekcje pomijamy. */
export function accuracyByVault(
  answers: readonly Answer[],
  topics: readonly Topic[],
  vaults: readonly Vault[],
  minAnswers = 5
): VaultAccuracy[] {
  const vaultOf = new Map(topics.map((t) => [t.id, t.vaultId]));
  const rows = new Map<string, { questions: number; correct: number }>();
  for (const a of answers) {
    const id = vaultOf.get(a.topicId);
    if (!id) continue;
    const row = rows.get(id) ?? { questions: 0, correct: 0 };
    row.questions += 1;
    if (a.isCorrect) row.correct += 1;
    rows.set(id, row);
  }
  return vaults
    .flatMap((vault): VaultAccuracy[] => {
      const row = rows.get(vault.id);
      return row && row.questions >= minAnswers
        ? [{ vault, total: row.questions, pct: accuracy(row)! }]
        : [];
    })
    .sort((a, b) => a.pct - b.pct || b.total - a.total);
}

const count = (n: number, one: string, few: string, many: string) =>
  `${n} ${plPlural(n, one, few, many)}`;

/** „2 sesje, 24 pytania, 83% dobrze" */
export function totalsText(t: Totals): string {
  if (t.questions === 0) return "bez nauki";
  return `${count(t.sessions, "sesja", "sesje", "sesji")}, ${count(
    t.questions,
    "pytanie",
    "pytania",
    "pytań"
  )}, ${accuracy(t)}% dobrze`;
}

export function dayName(date: Date): string {
  return date.toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
}

/** „dziś, 19:20", „wczoraj, 8:05", „22 gru, 19:20" */
export function sessionTime(value: unknown, now = Date.now()): string {
  const d = new Date(toMillis(value));
  const ago = -daysFromToday(value, now);
  const day =
    ago === 0
      ? "dziś"
      : ago === 1
        ? "wczoraj"
        : d.toLocaleDateString("pl-PL", { day: "numeric", month: "short" });
  return `${day}, ${d.toLocaleTimeString("pl-PL", { hour: "numeric", minute: "2-digit" })}`;
}

/** „8 min", „1 godz. 20 min" */
export function durationText(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "poniżej minuty";
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} godz.${rest ? ` ${rest} min` : ""}`;
}

/** Czego dotyczyła sesja, słowami. */
export function sessionLabel(
  s: Pick<StudySession, "mode" | "topicIds" | "vaultId">,
  topics: ReadonlyMap<string, Topic>,
  vaults: ReadonlyMap<string, Vault>
): string {
  if (s.mode === "errors") return "Powtórka Erraty";
  const ids = s.topicIds ?? [];
  if (ids.length === 1) return topics.get(ids[0]!)?.title ?? "Usunięty temat";
  const n = count(ids.length, "temat", "tematy", "tematów");
  const vault = s.vaultId ? vaults.get(s.vaultId)?.name : null;
  return vault ? `${vault}, ${n}` : `Miks, ${n}`;
}
