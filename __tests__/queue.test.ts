import { describe, it, expect } from "vitest";
import {
  buildQueue,
  daysFromToday,
  displayStatus,
  isReviewDue,
  isTopicDue,
  reviewsOnDay,
  reviewsWithin,
} from "@/lib/queue";
import { queueSummary, reviewDateLabel, topicQueueReason } from "@/lib/learning-copy";
import type { Topic } from "@/lib/types";

const NOW = new Date(2026, 2, 10, 8, 0).getTime(); // wtorek rano
const at = (days: number, hour = 21) => new Date(2026, 2, 10 + days, hour);

function topic(over: Partial<Topic>): Topic {
  return {
    id: "t",
    status: "due",
    interval: 3,
    nextReview: at(0),
    createdAt: at(-30),
    ...over,
  } as Topic;
}

describe("co jest na dziś", () => {
  it("termin dziś o 21:00 jest na dziś już o 8 rano", () => {
    expect(isReviewDue(topic({ nextReview: at(0, 21) }), NOW)).toBe(true);
  });

  it("termin jutro o świcie nie jest na dziś", () => {
    expect(isReviewDue(topic({ nextReview: at(1, 0) }), NOW)).toBe(false);
  });

  it("nowy temat jest w kolejce, ale to nie powtórka", () => {
    const t = topic({ status: "fresh" });
    expect(isTopicDue(t, NOW)).toBe(true);
    expect(isReviewDue(t, NOW)).toBe(false);
  });

  it("trudny temat z terminem jutro nie wisi w kolejce tego samego dnia", () => {
    expect(isTopicDue(topic({ status: "struggling", nextReview: at(1) }), NOW)).toBe(false);
  });

  it("opanowany po terminie wraca do kolejki", () => {
    expect(isReviewDue(topic({ status: "mastered", nextReview: at(-2) }), NOW)).toBe(true);
  });

  it("zmiana czasu nie zjada ani nie dokłada dnia", () => {
    const beforeDst = new Date(2026, 2, 28, 23, 30).getTime();
    expect(daysFromToday(new Date(2026, 2, 30, 0, 30), beforeDst)).toBe(2);
  });
});

describe("buildQueue", () => {
  it("trudne najpierw, potem najbardziej spóźnione względem odstępu", () => {
    const q = buildQueue(
      [
        topic({ id: "dojrzały", interval: 60, nextReview: at(-5) }),
        topic({ id: "młody", interval: 1, nextReview: at(-3) }),
        topic({ id: "trudny", status: "struggling", interval: 1, nextReview: at(0) }),
        topic({ id: "przyszły", nextReview: at(4) }),
        topic({ id: "nowy", status: "fresh" }),
      ],
      NOW
    );
    expect(q.reviews.map((t) => t.id)).toEqual(["trudny", "młody", "dojrzały"]);
    expect(q.fresh.map((t) => t.id)).toEqual(["nowy"]);
  });

  it("nowe tematy idą w kolejności dodania", () => {
    const q = buildQueue(
      [
        topic({ id: "b", status: "fresh", createdAt: at(-1) }),
        topic({ id: "a", status: "fresh", createdAt: at(-9) }),
      ],
      NOW
    );
    expect(q.fresh.map((t) => t.id)).toEqual(["a", "b"]);
  });
});

describe("prognoza", () => {
  const topics = [
    topic({ nextReview: at(0) }),
    topic({ nextReview: at(1) }),
    topic({ nextReview: at(1) }),
    topic({ nextReview: at(7) }),
    topic({ nextReview: at(8) }),
    topic({ status: "fresh", nextReview: at(1) }),
  ];
  it("jutro i najbliższe 7 dni, bez dzisiejszych i bez nowych", () => {
    expect(reviewsOnDay(topics, 1, NOW)).toBe(2);
    expect(reviewsWithin(topics, 7, NOW)).toBe(3);
  });
});

describe("displayStatus", () => {
  it("„due” z przyszłym terminem to temat w rytmie, nie „do powtórki”", () => {
    expect(displayStatus(topic({ nextReview: at(3) }), NOW)).toBe("scheduled");
    expect(displayStatus(topic({ nextReview: at(-1) }), NOW)).toBe("due");
  });
  it("opanowany po terminie pokazuje, że czeka", () => {
    expect(displayStatus(topic({ status: "mastered", nextReview: at(9) }), NOW)).toBe("mastered");
    expect(displayStatus(topic({ status: "mastered", nextReview: at(-1) }), NOW)).toBe("due");
  });
});

describe("teksty", () => {
  it("odmienia liczby", () => {
    expect(queueSummary(1, 0)).toBe("1 powtórka");
    expect(queueSummary(3, 1)).toBe("3 powtórki i 1 nowy temat");
    expect(queueSummary(12, 2)).toBe("12 powtórek i 2 nowe tematy");
    expect(queueSummary(22, 5)).toBe("22 powtórki i 5 nowych tematów");
    expect(queueSummary(0, 0)).toBe("");
  });
  it("podaje rok tylko, gdy termin wypada w innym roku", () => {
    expect(reviewDateLabel(at(1), NOW)).toBe("jutro");
    expect(reviewDateLabel(at(-2), NOW)).toBe("2 dni temu");
    expect(reviewDateLabel(new Date(2026, 4, 2), NOW)).not.toMatch(/2026/);
    expect(reviewDateLabel(new Date(2031, 4, 2), NOW)).toMatch(/2031/);
    // styczeń widziany z grudnia nie jest dwuznaczny
    const december = new Date(2026, 11, 25).getTime();
    expect(reviewDateLabel(new Date(2027, 0, 9), december)).not.toMatch(/2027/);
  });
  it("uprzedza, że powtórka przed terminem nie przesunie kalendarza", () => {
    expect(topicQueueReason(topic({ nextReview: at(5) }), NOW)).toMatch(/nadprogramowa/);
    expect(topicQueueReason(topic({ nextReview: at(-4) }), NOW)).toBe("Powtórka czeka od 4 dni.");
  });
});
