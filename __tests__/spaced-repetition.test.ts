import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  applySrs,
  MAX_INTERVAL,
  nextCorrectMasters,
  sessionVerdict,
  type Verdict,
} from "@/lib/spaced-repetition";
import type { Topic } from "@/lib/types";

/** Buduje Topic z minimalnymi polami, które czyta applySrs. */
function topic(over: Partial<Topic> = {}): Topic {
  return {
    interval: 0,
    ease: 2.5,
    correctStreak: 0,
    totalAttempts: 0,
    totalCorrect: 0,
    ...over,
  } as Topic;
}

describe("applySrs — correct", () => {
  it("ze świeżej karty: streak→1, interval→1, ease rośnie o 0.1", () => {
    const r = applySrs(topic(), "correct");
    expect(r.correctStreak).toBe(1);
    expect(r.interval).toBe(1);
    expect(r.ease).toBeCloseTo(2.6, 5);
    expect(r.status).toBe("due");
  });

  it("progresja interwału: 1 → 3 → 7", () => {
    expect(applySrs(topic({ correctStreak: 0 }), "correct").interval).toBe(1);
    expect(applySrs(topic({ correctStreak: 1 }), "correct").interval).toBe(3);
    expect(applySrs(topic({ correctStreak: 2 }), "correct").interval).toBe(7);
  });

  it("po 3. streaku interwał = round(interval * ease)", () => {
    const r = applySrs(topic({ correctStreak: 3, interval: 7, ease: 2.5 }), "correct");
    expect(r.correctStreak).toBe(4);
    expect(r.interval).toBe(Math.round(7 * 2.5)); // 18
  });

  it("ease jest ograniczone do 3.0", () => {
    expect(applySrs(topic({ ease: 2.95 }), "correct").ease).toBe(3.0);
  });

  it("mastered przy streak ≥ 4 i interval ≥ 30", () => {
    const r = applySrs(topic({ correctStreak: 3, interval: 15, ease: 2.5 }), "correct");
    expect(r.correctStreak).toBe(4);
    expect(r.interval).toBeGreaterThanOrEqual(30); // round(15*2.5)=38
    expect(r.status).toBe("mastered");
  });

  it("kolejne próby muszą być liczone na zaktualizowanym stanie tematu", () => {
    const start = topic();
    const first = applySrs(start, "correct");
    const afterFirst = topic({
      interval: first.interval,
      ease: first.ease,
      correctStreak: first.correctStreak,
      totalAttempts: 1,
      totalCorrect: 1,
    });
    const second = applySrs(afterFirst, "correct");
    expect(second.correctStreak).toBe(2);
    expect(second.interval).toBe(3);
  });
});

describe("applySrs — wrong", () => {
  it("zeruje streak, interval→1, ease spada o 0.2", () => {
    const r = applySrs(topic({ correctStreak: 5, interval: 30, ease: 2.5 }), "wrong");
    expect(r.correctStreak).toBe(0);
    expect(r.interval).toBe(1);
    expect(r.ease).toBeCloseTo(2.3, 5);
  });

  it("ease nie spada poniżej 1.3", () => {
    expect(applySrs(topic({ ease: 1.4 }), "wrong").ease).toBe(1.3);
  });

  it("struggling przy ≥4 odpowiedziach i >50% błędów (sumy już z tej sesji)", () => {
    const r = applySrs(topic({ totalAttempts: 4, totalCorrect: 1 }), "wrong");
    expect(r.status).toBe("struggling");
  });

  it("trzy odpowiedzi to za mało, żeby nazwać temat trudnym", () => {
    const r = applySrs(topic({ totalAttempts: 3, totalCorrect: 0 }), "wrong");
    expect(r.status).toBe("due");
  });
});

describe("applySrs — partial (łagodnie)", () => {
  it("nie zmienia ease ani streaku, interval→2", () => {
    const r = applySrs(topic({ correctStreak: 2, ease: 2.5, interval: 7 }), "partial");
    expect(r.correctStreak).toBe(2);
    expect(r.ease).toBe(2.5);
    expect(r.interval).toBe(2);
  });

  it("nie awansuje do mastered nawet przy wysokim streaku/interwale", () => {
    const r = applySrs(topic({ correctStreak: 10, interval: 60, ease: 3.0 }), "partial");
    expect(r.status).not.toBe("mastered");
  });

  it("dojrzałej karty nie zrzuca z długiego interwału do 2 — tylko skraca", () => {
    const r = applySrs(topic({ correctStreak: 10, interval: 90, ease: 3.0 }), "partial");
    expect(r.interval).toBe(45); // round(90/2), nie 2
    expect(r.correctStreak).toBe(10); // streak nietknięty
  });

  it("połowa trafnych to jeszcze nie struggling", () => {
    const r = applySrs(topic({ totalAttempts: 4, totalCorrect: 2 }), "partial");
    expect(r.status).not.toBe("struggling");
  });
});

describe("applySrs — nextReview", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("nextReview wypada za interval dni, od samego rana", () => {
    const r = applySrs(topic({ correctStreak: 1 }), "correct"); // interval 3
    expect(r.nextReview.getDate()).toBe(4); // 1 stycznia + 3
    expect(r.nextReview.getHours()).toBe(0);
    expect(r.nextReview.getMinutes()).toBe(0);
  });
});

describe("sessionVerdict — jeden werdykt na sesję", () => {
  const of = (c: number, p: number, w: number): Verdict[] => [
    ...Array<Verdict>(c).fill("correct"),
    ...Array<Verdict>(p).fill("partial"),
    ...Array<Verdict>(w).fill("wrong"),
  ];

  it.each([
    ["8/8", of(8, 0, 0), "correct"],
    ["7/8", of(7, 0, 1), "correct"],
    ["5/6", of(5, 0, 1), "correct"],
    ["4/5, dokładnie próg", of(4, 0, 1), "correct"],
    ["6/8", of(6, 0, 2), "partial"],
    ["2/3 w dniu minimum", of(2, 0, 1), "partial"],
    ["4/8", of(4, 0, 4), "partial"],
    ["3/8", of(3, 0, 5), "wrong"],
    ["2/8", of(2, 0, 6), "wrong"],
    ["same częściowe", of(0, 4, 0), "partial"],
    ["pusta sesja", [], "wrong"],
  ] as const)("%s", (_label, verdicts, expected) => {
    expect(sessionVerdict(verdicts)).toBe(expected);
  });
});

describe("kalendarz po kilku sesjach", () => {
  /** Kolejne udane sesje, każda dokładnie w terminie. */
  function perfectReviews(n: number) {
    let state = topic({ status: "fresh" });
    let now = new Date(2026, 0, 1, 20, 0);
    const intervals: number[] = [];
    let status = "fresh";
    for (let i = 0; i < n; i++) {
      const r = applySrs(state, "correct", now);
      intervals.push(r.interval);
      status = r.status;
      state = { ...state, ...r };
      now = new Date(r.nextReview.getTime() + 20 * 3_600_000);
    }
    return { intervals, status };
  }

  it("jedna bezbłędna sesja: temat wraca jutro i nie jest opanowany", () => {
    const r = perfectReviews(1);
    expect(r.intervals).toEqual([1]);
    expect(r.status).toBe("due");
  });

  it("odstępy rosną 1, 3, 7, 20, 58, a opanowanie przychodzi po piątej", () => {
    expect(perfectReviews(4)).toEqual({ intervals: [1, 3, 7, 20], status: "due" });
    expect(perfectReviews(5)).toEqual({
      intervals: [1, 3, 7, 20, 58],
      status: "mastered",
    });
  });

  it("odstęp nigdy nie przekracza pół roku", () => {
    const { intervals } = perfectReviews(12);
    expect(Math.max(...intervals)).toBe(MAX_INTERVAL);
  });
});

describe("powtórka przed terminem", () => {
  const now = new Date(2026, 0, 10, 20, 0);
  const inFiveDays = new Date(2026, 0, 15);
  const base = { interval: 7, correctStreak: 3, status: "due" as const, nextReview: inFiveDays };

  it("udana nie rozciąga odstępu ani serii, tylko liczy od dziś", () => {
    const r = applySrs(topic(base), "correct", now);
    expect(r.interval).toBe(7);
    expect(r.correctStreak).toBe(3);
    expect(r.nextReview).toEqual(new Date(2026, 0, 17));
  });

  it("trzy udane sesje jednego wieczoru nie robią z tematu opanowanego", () => {
    let state = topic({ status: "fresh" });
    for (let i = 0; i < 3; i++) state = { ...state, ...applySrs(state, "correct", now) };
    expect(state.correctStreak).toBe(1);
    expect(state.interval).toBe(1);
  });

  it("częściowa nie wydłuża krótkiego odstępu", () => {
    const r = applySrs(topic({ ...base, interval: 1, nextReview: new Date(2026, 0, 11) }), "partial", now);
    expect(r.interval).toBe(1);
  });

  it("nieudana działa jak zwykle: wraca jutro", () => {
    const r = applySrs(topic(base), "wrong", now);
    expect(r.interval).toBe(1);
    expect(r.correctStreak).toBe(0);
  });

  it("termin wypadający dziś wieczorem nie jest przed czasem", () => {
    const r = applySrs(topic({ ...base, nextReview: new Date(2026, 0, 10, 23, 0) }), "correct", new Date(2026, 0, 10, 8, 0));
    expect(r.correctStreak).toBe(4);
  });
});

describe("nextCorrectMasters", () => {
  it("patrzy na następną powtórkę w terminie, nawet gdy termin dopiero będzie", () => {
    const t = topic({ correctStreak: 4, interval: 20, ease: 2.9, status: "due", nextReview: new Date(2999, 0, 1) });
    expect(nextCorrectMasters(t)).toBe(true);
  });

  it("nie obiecuje opanowania, gdy odstęp jest jeszcze za krótki", () => {
    expect(nextCorrectMasters(topic({ correctStreak: 3, interval: 7, ease: 2.8 }))).toBe(false);
  });
});
