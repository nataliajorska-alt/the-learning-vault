import { describe, expect, it } from "vitest";
import { daysFromToday, lastStudied } from "@/lib/queue";
import {
  dateShift,
  hasOldSchedule,
  PER_DAY,
  rescheduleTopics,
  type PastAnswer,
} from "@/lib/reschedule";
import { applySrs, isEarlyReview, type Verdict } from "@/lib/spaced-repetition";
import type { Topic } from "@/lib/types";

const NOW = new Date(2026, 5, 18, 12, 0).getTime();
const day = (ago: number, h = 19) => new Date(2026, 5, 18 - ago, h, 0);

const topic = (id: string, x: Partial<Topic> = {}) =>
  ({
    id,
    status: "mastered",
    interval: 381,
    ease: 3,
    correctStreak: 8,
    totalAttempts: 8,
    totalCorrect: 8,
    nextReview: day(-371),
    ...x,
  }) as Topic;

/** Sesja: tyle odpowiedzi, ile werdyktów, jednego wieczoru. */
const evening = (topicId: string, ago: number, verdicts: Verdict[], id = `${topicId}@${ago}`) =>
  verdicts.map(
    (verdict, i): PastAnswer => ({
      topicId,
      sessionId: id,
      verdict,
      at: day(ago).getTime() + i * 60_000,
    })
  );
const good = (n: number) => Array<Verdict>(n).fill("correct");

describe("rescheduleTopics", () => {
  it("osiem dobrych odpowiedzi w jeden wieczór to jedna powtórka, nie osiem", () => {
    const [row] = rescheduleTopics([topic("a")], evening("a", 0, good(8)), new Set(), NOW);
    expect(row!.sessions).toBe(1);
    expect(row!.after).toMatchObject({ interval: 1, correctStreak: 1, status: "due" });
    expect(daysFromToday(row!.after.nextReview, NOW)).toBe(1);
  });

  it("odtwarza kolejne powtórki w ich terminach", () => {
    const answers = [
      ...evening("a", 40, good(4)),
      ...evening("a", 39, good(4)),
      ...evening("a", 36, good(4)),
      ...evening("a", 29, good(4)),
    ];
    const [row] = rescheduleTopics(
      [topic("a", { totalAttempts: 16, totalCorrect: 16 })],
      answers,
      new Set(),
      NOW
    );
    // 1, 3, 7, a czwarta mnoży odstęp przez łatwość 2,8
    expect(row!.after).toMatchObject({ interval: 20, correctStreak: 4 });
    expect(row!.after.lastStudiedAt).toEqual(new Date(day(29).getTime() + 3 * 60_000));
  });

  it("nie rusza tematu, któremu nic się nie zmienia", () => {
    const now = applySrs(
      { interval: 0, ease: 2.5, correctStreak: 0, totalAttempts: 4, totalCorrect: 4 },
      "correct",
      day(0)
    );
    const same = topic("a", { ...now, totalAttempts: 4, totalCorrect: 4 });
    expect(rescheduleTopics([same], evening("a", 0, good(4)), new Set(), NOW)).toEqual([]);
  });

  it("pomija pytanie dnia, powtórki Erraty i tematy bez pełnej historii", () => {
    const answers = [
      ...evening("a", 5, good(4)),
      ...evening("a", 3, ["wrong", "wrong"], "errata"),
      { topicId: "a", sessionId: null, verdict: "wrong" as const, at: day(1).getTime() },
      ...evening("luka", 5, good(2)),
    ];
    const rows = rescheduleTopics(
      [topic("a"), topic("luka", { totalAttempts: 30 }), topic("nowy", { status: "fresh" })],
      answers,
      new Set(["errata"]),
      NOW
    );
    expect(rows.map((r) => r.topic.id)).toEqual(["a"]);
    expect(rows[0]).toMatchObject({ sessions: 1, after: { interval: 1, correctStreak: 1 } });
  });

  it("zaległości rozkłada po kilka dziennie od jutra, omijając zajęte dni", () => {
    const many = Array.from({ length: 23 }, (_, i) => topic(`t${i}`));
    const booked = Array.from({ length: 8 }, (_, i) =>
      topic(`b${i}`, { interval: 7, nextReview: day(-1), totalAttempts: 0 })
    );
    const answers = many.flatMap((t, i) => evening(t.id, 60 + i, good(8)));
    const rows = rescheduleTopics([...many, ...booked], answers, new Set(), NOW);
    expect(rows).toHaveLength(23);
    const perDay = new Map<number, number>();
    for (const r of rows) {
      const d = daysFromToday(r.after.nextReview, NOW);
      perDay.set(d, (perDay.get(d) ?? 0) + 1);
    }
    expect(perDay.get(1)).toBe(PER_DAY - 8);
    expect(perDay.get(2)).toBe(PER_DAY);
    expect(perDay.get(3)).toBe(PER_DAY);
    expect(perDay.get(4)).toBe(1);
    // najdawniej powtarzany temat jest najpilniejszy
    const first = rows.find((r) => r.topic.id === "t22")!;
    expect(daysFromToday(first.after.nextReview, NOW)).toBe(1);
  });

  it("temat, który i tak już czeka, zachowuje termin, a zmienia mu się tylko odstęp", () => {
    const due = topic("a", { status: "due", interval: 3, nextReview: day(2) });
    const [row] = rescheduleTopics([due], evening("a", 5, good(8)), new Set(), NOW);
    expect(row!.after).toMatchObject({ interval: 1, nextReview: day(2) });
    expect(dateShift(row!)).toBe(0);
  });
});

describe("data ostatniej sesji", () => {
  it("jest ważniejsza niż wyliczenie z terminu", () => {
    const t = topic("a", { interval: 3, nextReview: day(-6), lastStudiedAt: day(40) });
    expect(daysFromToday(new Date(lastStudied(t, NOW)), NOW)).toBe(-40);
    expect(hasOldSchedule([t])).toBe(false);
    expect(hasOldSchedule([topic("b")])).toBe(true);
    expect(hasOldSchedule([topic("n", { status: "fresh" })])).toBe(false);
  });

  it("odsunięta zaległość nie udaje powtórki przed terminem", () => {
    const t = topic("a", { status: "due", interval: 3, nextReview: day(-6), lastStudiedAt: day(40) });
    expect(isEarlyReview(t, new Date(NOW))).toBe(false);
    expect(isEarlyReview({ ...t, lastStudiedAt: day(1) }, new Date(NOW))).toBe(true);
  });
});
