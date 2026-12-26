import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/study-store", () => ({
  loadQuestionsById: vi.fn(),
  loadTopicMaterial: vi.fn(),
}));

import { packForOffline, topicsToPack } from "@/lib/offline-pack";
import { loadTopicMaterial } from "@/lib/study-store";
import type { Topic, Vault } from "@/lib/types";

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

describe("packForOffline", () => {
  const vaults = [{ id: "v1", slug: "phil" }] as unknown as Vault[];
  const topics = () => [
    { ...topic("a", "due", 0), vaultId: "v1", imageUrl: "/art/a.avif" },
    { ...topic("b", "due", 0), vaultId: "v1", imageUrl: null },
  ] as Topic[];

  /** Dwa otwarcia aplikacji jedno po drugim, z tą samą pamięcią przeglądarki. */
  async function openTwice(workers: [boolean, boolean], ok = true) {
    const saved = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => saved.get(k) ?? null,
        setItem: (k: string, v: string) => saved.set(k, v),
      },
    });
    vi.useFakeTimers({ now });
    const asked: string[][] = [];
    for (const worker of workers) {
      const round: string[] = [];
      vi.stubGlobal("navigator", { serviceWorker: { controller: worker ? {} : null } });
      vi.stubGlobal("fetch", async (src: string) => (round.push(src), { ok }));
      await packForOffline("u", topics(), vaults, [], new AbortController().signal);
      asked.push(round);
    }
    return asked;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.mocked(loadTopicMaterial).mockClear();
  });

  it("pobiera obraz tematu i jedną planszę na sekcję, a drugi raz tego dnia już nic", async () => {
    expect(await openTwice([true, true])).toEqual([["/art/a.avif", "/prints/phil.avif"], []]);
    expect(loadTopicMaterial).toHaveBeenCalledTimes(2);
  });

  it("nie pobiera obrazów, dopóki nie ma ich kto zapisać", async () => {
    expect(await openTwice([false, true])).toEqual([[], ["/art/a.avif", "/prints/phil.avif"]]);
    // pytania ma już pamięć Firestore, więc nie pobierają się od nowa
    expect(loadTopicMaterial).toHaveBeenCalledTimes(2);
  });

  it("nie uznaje błędu serwera za pobrany obraz", async () => {
    const [first, second] = await openTwice([true, true], false);
    expect(second).toEqual(first);
  });
});
