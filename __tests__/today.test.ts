import { describe, expect, it } from "vitest";
import {
  currentStreak,
  printOfDay,
  salonTopicOfDay,
  streakLine,
  todayPlan,
} from "@/lib/today";
import { PRINTS } from "@/lib/prints";
import { choosePlan } from "@/lib/study-plan";
import { tidy } from "@/lib/typography";
import type { SalonPhrase, Topic } from "@/lib/types";

const NOW = new Date(2026, 2, 10, 8, 0).getTime();
const at = (d: number) => new Date(2026, 2, 10 + d, 20);

function topic(id: string, over: Partial<Topic> = {}): Topic {
  return {
    id,
    vaultId: `v-${id}`,
    status: "due",
    interval: 3,
    nextReview: at(0),
    createdAt: at(-30),
    ...over,
  } as Topic;
}

describe("plan na dziś", () => {
  it("pokazuje dokładnie te tematy, które wejdą do miksu", () => {
    const topics = [
      ...["a", "b", "c", "d", "e", "f", "g"].map((id) => topic(id)),
      topic("nowy", { status: "fresh" }),
    ];
    const plan = todayPlan(topics, NOW);
    const session = choosePlan(
      { topicId: null, mode: "mix", vaultSlug: null, limit: null },
      topics,
      [],
      NOW
    );
    expect(plan.reviews).toBe(7);
    expect(plan.lineup).toHaveLength(5);
    expect(session.kind === "mix" && session.topics.map((t) => t.id)).toEqual(
      plan.lineup.map((t) => t.id)
    );
    expect(plan.freshNext?.id).toBe("nowy");
    expect(plan.start?.detail).toBe("10 pytań z 5 tematów, około 8 min");
  });

  it("jedna powtórka prowadzi prosto do tematu", () => {
    expect(todayPlan([topic("a")], NOW).start?.href).toBe("/study/session/new?topic=a");
  });

  it("bez powtórek proponuje nowy temat", () => {
    const plan = todayPlan([topic("n", { status: "fresh" })], NOW);
    expect(plan.start?.label).toBe("Otwórz nowy temat");
    expect(plan.freshNext).toBeNull();
  });

  it("gdy nic nie czeka, wskazuje najbliższą powtórkę", () => {
    const plan = todayPlan(
      [topic("za5", { nextReview: at(5) }), topic("za2", { nextReview: at(2) })],
      NOW
    );
    expect(plan.start).toBeNull();
    expect(plan.upcoming?.id).toBe("za2");
  });
});

describe("zdanie o passie", () => {
  const user = (streak: number, lastDays: number, graceDays?: number) => ({
    streak,
    lastStudyAt: at(-lastDays),
    ...(graceDays !== undefined ? { lastGraceAt: at(-graceDays) } : {}),
  });

  it("mówi, że dziś już zaliczone", () => {
    expect(streakLine(user(12, 0), NOW)).toBe("Passa: 12 dni, dzisiejszy już zaliczony.");
  });
  it("przypomina o bliskim kamieniu", () => {
    expect(streakLine(user(6, 0), NOW)).toContain("Do 7 brakuje jednego dnia.");
    expect(streakLine(user(27, 0), NOW)).toContain("Do 30 brakuje 3 dni.");
    expect(streakLine(user(25, 0), NOW)).toContain("Do 30 brakuje 5 dni.");
  });
  it("wczoraj była nauka: dziś ją przedłuż", () => {
    expect(streakLine(user(1, 1), NOW)).toBe("Passa: 1 dzień. Dzisiejsza sesja ją przedłuży.");
  });
  it("jeden pusty dzień nie przerywa, jeśli w tygodniu nie było innego", () => {
    expect(streakLine(user(9, 2), NOW)).toContain("Wczoraj wypadło");
    expect(currentStreak(user(9, 2, 3), NOW)).toBe(0);
  });
  it("po dłuższej przerwie zaczyna od nowa, bez wyrzutów", () => {
    expect(streakLine(user(9, 6), NOW)).toBe("Dzisiejsza sesja zacznie nową passę.");
    expect(streakLine(null, NOW)).toBe("Dzisiejsza sesja zacznie nową passę.");
  });
});

describe("temat dnia w Salonie", () => {
  const topics = [topic("a"), topic("b"), topic("c")];
  const phrases = topics.map((t) => ({ id: `p-${t.id}`, topicId: t.id }) as SalonPhrase);

  it("nie zmienia się w ciągu dnia, także po otwarciu", () => {
    const morning = salonTopicOfDay(topics, phrases, NOW);
    const opened = topics.map((t) => ({ ...t, lastShownInSalon: new Date(NOW) }));
    const night = salonTopicOfDay(opened, phrases, new Date(2026, 2, 10, 23, 50).getTime());
    expect(night?.topic.id).toBe(morning?.topic.id);
  });

  it("przez kolejne dni przechodzi po wszystkich", () => {
    const seen = [0, 1, 2].map(
      (d) => salonTopicOfDay(topics, phrases, at(d).getTime())?.topic.id
    );
    expect(new Set(seen).size).toBe(3);
  });

  it("pomija zdania po usuniętym temacie", () => {
    expect(salonTopicOfDay([], phrases, NOW)).toBeNull();
  });
});

describe("rycina dnia", () => {
  const shelf = ["es", "phil", "art"];

  it("jest ta sama od rana do nocy, a jutro inna", () => {
    const night = new Date(2026, 2, 10, 23, 50).getTime();
    expect(printOfDay(shelf, night)).toBe(printOfDay(shelf, NOW));
    const week = [0, 1, 2].map((d) => printOfDay(shelf, at(d).getTime()));
    expect(new Set(week)).toEqual(new Set([PRINTS.es, PRINTS.phil, PRINTS.art]));
  });

  it("nie powtarza się, gdy kilka własnych sekcji ma tę samą planszę", () => {
    const own = ["ceramika", "es", "taniec"];
    expect(printOfDay(own, at(0).getTime())).not.toBe(printOfDay(own, at(1).getTime()));
  });

  it("ma co pokazać także przy pustej półce", () => {
    expect(printOfDay([], NOW)).toBe(PRINTS.studio);
  });
});

describe("typografia", () => {
  it("nie zostawia spójnika ani liczby na końcu wiersza", () => {
    expect(tidy("23 powtórki i 6 nowych")).toBe("23\u00a0powtórki i\u00a06\u00a0nowych");
    expect(tidy("w domu, a „co\" z tego")).toBe("w\u00a0domu, a\u00a0„co” z\u00a0tego");
  });
  it("nie rusza zwykłych słów", () => {
    expect(tidy("ser vs estar")).toBe("ser vs estar");
  });
});
