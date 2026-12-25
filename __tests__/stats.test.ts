import { describe, expect, it } from "vitest";
import {
  accuracy,
  accuracyByVault,
  dayLevel,
  durationText,
  sessionLabel,
  sessionTime,
  studyWeeks,
  totalsOfDays,
  totalsText,
  weakSpots,
  WEEKS,
} from "@/lib/stats";
import type { StudySession, Topic, Vault } from "@/lib/types";

// czwartek
const NOW = new Date(2026, 5, 18, 21, 0).getTime();
const at = (daysAgo: number, h = 19) => new Date(2026, 5, 18 - daysAgo, h, 5);

const session = (daysAgo: number, asked: number, correct: number, x: Partial<StudySession> = {}) =>
  ({
    id: `s${daysAgo}`,
    mode: "mix",
    vaultId: null,
    topicIds: ["a", "b"],
    startedAt: at(daysAgo),
    endedAt: at(daysAgo),
    questionsAttempted: asked,
    questionsCorrect: correct,
    duration: asked * 30,
    ...x,
  }) as StudySession;
const topic = (id: string, x: Partial<Topic> = {}) =>
  ({ id, vaultId: "v", title: id, status: "due", nextReview: at(0), ...x }) as Topic;

describe("studyWeeks", () => {
  it("układa dni od poniedziałku, a bieżący tydzień urywa na dziś", () => {
    const weeks = studyWeeks([], NOW);
    expect(weeks).toHaveLength(WEEKS);
    expect(weeks.slice(0, -1).every((w) => w.days.length === 7)).toBe(true);
    expect(weeks.at(-1)!.days).toHaveLength(4);
    expect(weeks[0]!.days[0]!.date.getDay()).toBe(1);
    expect(weeks.at(-1)!.days.at(-1)!.date.getDate()).toBe(18);
  });

  it("sumuje sesje dnia i tygodnia, a puste otwarcia pomija", () => {
    const weeks = studyWeeks(
      [session(0, 10, 8), session(0, 5, 5, { endedAt: null }), session(3, 20, 10), session(1, 0, 0)],
      NOW
    );
    const now = weeks.at(-1)!;
    expect(now.days.at(-1)).toMatchObject({ sessions: 2, questions: 15, correct: 13 });
    expect(now.days[0]).toMatchObject({ sessions: 1, questions: 20 });
    expect(now).toMatchObject({ sessions: 3, questions: 35, correct: 23 });
    expect(accuracy(now)).toBe(66);
  });

  it("sesja z późnego wieczoru należy do tego dnia, w którym się zaczęła", () => {
    const weeks = studyWeeks([session(1, 6, 6, { startedAt: new Date(2026, 5, 17, 23, 55) })], NOW);
    expect(weeks.at(-1)!.days[2]!.questions).toBe(6);
  });

  it("starsze niż dziennik nie wchodzą", () => {
    const weeks = studyWeeks([session(200, 6, 6)], NOW);
    expect(weeks.every((w) => w.questions === 0)).toBe(true);
  });
});

describe("totalsOfDays", () => {
  it("porównuje dwa kolejne okresy po siedem dni", () => {
    const weeks = studyWeeks([session(0, 10, 9), session(6, 10, 9), session(7, 4, 2)], NOW);
    expect(totalsOfDays(weeks, 7).questions).toBe(20);
    expect(totalsOfDays(weeks, 7, 7).questions).toBe(4);
  });
});

describe("weakSpots", () => {
  const wrong = (topicId: string, skill?: string) => ({ topicId, isCorrect: false, skill });
  const good = (topicId: string) => ({ topicId, isCorrect: true });

  it("jedna pomyłka to nie słaby punkt, a umiejętność podajemy od dwóch błędów", () => {
    const spots = weakSpots(
      [
        wrong("ser", "ser vs estar"),
        wrong("ser", "ser vs estar"),
        wrong("ser", "akcent"),
        good("ser"),
        wrong("kant", "imperatyw"),
        wrong("kant", "obowiązek"),
        wrong("raz"),
        wrong("skasowany"),
        wrong("skasowany"),
      ],
      [topic("ser"), topic("kant"), topic("raz")]
    );
    expect(spots.map((s) => [s.topic.id, s.wrong, s.total, s.skill])).toEqual([
      ["ser", 3, 4, "ser vs estar"],
      ["kant", 2, 2, null],
    ]);
  });
});

describe("accuracyByVault", () => {
  it("od najsłabszej, bez sekcji z garstką odpowiedzi", () => {
    const vaults = [
      { id: "v", name: "Sztuka" },
      { id: "w", name: "Wino" },
      { id: "z", name: "Sport" },
    ] as Vault[];
    const topics = [topic("a"), topic("b", { vaultId: "w" }), topic("c", { vaultId: "z" })];
    const many = (topicId: string, good: number, bad: number) => [
      ...Array.from({ length: good }, () => ({ topicId, isCorrect: true })),
      ...Array.from({ length: bad }, () => ({ topicId, isCorrect: false })),
    ];
    const rows = accuracyByVault(
      [...many("a", 9, 1), ...many("b", 3, 3), ...many("c", 0, 2)],
      topics,
      vaults
    );
    expect(rows.map((r) => [r.vault.name, r.pct])).toEqual([
      ["Wino", 50],
      ["Sztuka", 90],
    ]);
  });
});

describe("napisy", () => {
  it("odmienia liczby i nie udaje zera", () => {
    expect(totalsText({ sessions: 2, questions: 22, correct: 11, seconds: 0 })).toBe(
      "2 sesje, 22 pytania, 50% dobrze"
    );
    expect(totalsText({ sessions: 0, questions: 0, correct: 0, seconds: 0 })).toBe("bez nauki");
    expect(durationText(20)).toBe("poniżej minuty");
    expect(durationText(485)).toBe("8 min");
    expect(durationText(4800)).toBe("1 godz. 20 min");
    expect(durationText(7200)).toBe("2 godz.");
  });

  it("natężenie dnia rośnie z liczbą pytań", () => {
    expect([0, 1, 9, 10, 24, 25, 49, 50, 300].map(dayLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("nazywa sesję tym, czym była", () => {
    const topics = new Map([["a", topic("a", { title: "Mona Lisa" })]]);
    const vaults = new Map([["v", { id: "v", name: "Sztuka" } as Vault]]);
    const label = (x: Partial<StudySession>) => sessionLabel(session(0, 5, 5, x), topics, vaults);
    expect(label({ mode: "errors", topicIds: [] })).toBe("Powtórka Erraty");
    expect(label({ mode: "topic", topicIds: ["a"], vaultId: "v" })).toBe("Mona Lisa");
    expect(label({ mode: "topic", topicIds: ["x"] })).toBe("Usunięty temat");
    expect(label({ mode: "vault", vaultId: "v" })).toBe("Sztuka, 2 tematy");
    expect(label({ mode: "mix" })).toBe("Miks, 2 tematy");
  });

  it("czas sesji: dziś, wczoraj, potem data", () => {
    expect(sessionTime(at(0), NOW)).toBe("dziś, 19:05");
    expect(sessionTime(at(1), NOW)).toBe("wczoraj, 19:05");
    expect(sessionTime(at(9), NOW)).toMatch(/^9 cze, 19:05$/);
  });
});
