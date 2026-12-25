import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/study-store", () => ({
  loadQuestionsById: vi.fn(),
  loadTopicMaterial: vi.fn(),
}));

import { topicsToPack } from "@/lib/offline-pack";
import type { Topic } from "@/lib/types";

const now = new Date(2026, 4, 12, 9, 0).getTime();
const DAY = 86_400_000;

function topic(id: string, status: Topic["status"], inDays: number): Topic {
  return {
    id,
    status,
    interval: 3,
    createdAt: new Date(now - 30 * DAY),
    nextReview: new Date(now + inDays * DAY),
  } as unknown as Topic;
}

describe("topicsToPack", () => {
  it("bierze dzisiejsze powtórki, jutrzejsze i pierwsze nowe tematy", () => {
    const packed = topicsToPack(
      [
        topic("dzis", "due", 0),
        topic("jutro", "due", 1),
        topic("za-tydzien", "due", 7),
        topic("nowy", "fresh", 0),
      ],
      now
    ).map((t) => t.id);
    expect(packed).toEqual(["dzis", "jutro", "nowy"]);
  });

  it("trzyma się limitu, żeby nie pobierać całej biblioteki", () => {
    const many = [
      ...Array.from({ length: 30 }, (_, i) => topic(`d${i}`, "due", 0)),
      ...Array.from({ length: 30 }, (_, i) => topic(`j${i}`, "due", 1)),
      ...Array.from({ length: 30 }, (_, i) => topic(`n${i}`, "fresh", 0)),
    ];
    expect(topicsToPack(many, now)).toHaveLength(26);
  });
});
