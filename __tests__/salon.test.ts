import { describe, expect, it } from "vitest";
import { practicedToday, salonEntries, speakingTime } from "@/lib/salon";
import type { SalonPhrase, Topic, Vault } from "@/lib/types";

const NOW = new Date(2026, 5, 15, 18, 0).getTime();
const day = (n: number) => new Date(2026, 5, 15 - n, 9, 0);
const vault = (id: string, order: number) => ({ id, name: id, order }) as Vault;
const topic = (id: string, vaultId: string, last: Date | null) =>
  ({ id, vaultId, title: id, lastShownInSalon: last }) as Topic;
const phrase = (topicId: string) =>
  ({ id: `p_${topicId}`, topicId, short: "a", expand: "b", trap: "c" }) as SalonPhrase;

describe("salonEntries", () => {
  const vaults = [vault("sztuka", 2), vault("wino", 1)];

  it("najpierw niećwiczone, potem ćwiczone najdawniej", () => {
    const topics = [
      topic("wczoraj", "sztuka", day(1)),
      topic("dawno", "sztuka", day(30)),
      topic("nowy-b", "sztuka", null),
      topic("nowy-a", "wino", null),
    ];
    const ids = salonEntries(topics, topics.map((t) => phrase(t.id)), vaults).map(
      (e) => e.topic.id
    );
    expect(ids).toEqual(["nowy-a", "nowy-b", "dawno", "wczoraj"]);
  });

  it("pomija zdania po usuniętym temacie i temat bez sekcji", () => {
    const topics = [topic("jest", "sztuka", null), topic("sierota", "skasowana", null)];
    const phrases = [phrase("jest"), phrase("sierota"), phrase("skasowany-temat")];
    expect(salonEntries(topics, phrases, vaults).map((e) => e.topic.id)).toEqual(["jest"]);
  });
});

describe("practicedToday", () => {
  it("liczy dzień kalendarzowy, nie ostatnie 24 godziny", () => {
    expect(practicedToday(topic("t", "v", day(0)), NOW)).toBe(true);
    expect(practicedToday(topic("t", "v", new Date(2026, 5, 14, 23, 50)), NOW)).toBe(false);
    expect(practicedToday(topic("t", "v", null), NOW)).toBe(false);
  });
});

describe("speakingTime", () => {
  const words = (n: number) => Array.from({ length: n }, () => "słowo").join(" ");
  it("podaje czas zwykłymi słowami", () => {
    expect(speakingTime("Krótko.")).toBe("około 5 sekund");
    expect(speakingTime(words(44))).toBe("około 20 sekund");
    expect(speakingTime(words(140))).toBe("około minuty");
    expect(speakingTime(words(200))).toBe("około półtorej minuty");
    expect(speakingTime(words(270))).toBe("około 2 minut");
  });
});
