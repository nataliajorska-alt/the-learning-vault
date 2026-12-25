import { describe, it, expect } from "vitest";
import {
  choosePlan,
  interleave,
  optionOrder,
  pickMixTopics,
  pickQuestions,
  questionsPerTopic,
  shuffled,
  type QuestionHistory,
} from "@/lib/study-plan";
import type { Question, Topic } from "@/lib/types";

const NOW = new Date(2026, 2, 10, 8, 0).getTime();
const DAY = 86_400_000;

function q(n: number, over: Partial<Question> = {}): Question {
  return {
    id: `q${n}`,
    topicId: "t",
    type: "abc",
    text: "Pytanie",
    options: ["jeden", "dwa", "trzy"],
    correctAnswer: 0,
    explanation: "",
    order: n,
    ...over,
  } as Question;
}
const eight = Array.from({ length: 8 }, (_, i) => q(i + 1));
const ids = (qs: Question[]) => qs.map((x) => x.id);

describe("shuffled", () => {
  it("to samo ziarno daje tę samą kolejność, inne ziarno inną", () => {
    expect(shuffled(eight, "s1")).toEqual(shuffled(eight, "s1"));
    expect(ids(shuffled(eight, "s1"))).not.toEqual(ids(shuffled(eight, "s2")));
  });
  it("niczego nie gubi i nie rusza oryginału", () => {
    const before = ids(eight);
    expect(ids(shuffled(eight, "x")).sort()).toEqual([...before].sort());
    expect(ids(eight)).toEqual(before);
  });
});

describe("optionOrder", () => {
  it("tasuje ABC i zawsze zwraca permutację indeksów", () => {
    const orders = Array.from({ length: 40 }, (_, i) => optionOrder(q(1), `s${i}`));
    for (const o of orders) expect([...o].sort()).toEqual([0, 1, 2]);
    expect(new Set(orders.map(String)).size).toBeGreaterThan(3);
  });
  it("poprawna odpowiedź rozkłada się po pozycjach mniej więcej równo", () => {
    const hits = [0, 0, 0];
    for (let i = 0; i < 900; i++) hits[optionOrder(q(1), `sesja-${i}`).indexOf(0)]!++;
    for (const h of hits) expect(h).toBeGreaterThan(230);
  });
  it.each([
    [["pierwsza", "druga", "wszystkie powyższe"]],
    [["a", "b", "wszystko źle"]],
    [["jedno", "drugie", "obie odpowiedzi"]],
    [["to", "tamto", "żadna z nich"]],
    [["to", "tamto", "a i b"]],
    [["farbą olejną", "na desce", "oba fragmenty"]],
    [["the Poland", "the EY", "wszystkie trzy"]],
    [["to", "tamto", "wszystkie odpowiedzi są poprawne"]],
  ])("nie rusza opcji zależnych od miejsca: %j", (options) => {
    expect(optionOrder(q(1, { options }), "s")).toEqual([0, 1, 2]);
  });
  it.each([
    "wszystko może być sztuką, jeśli artysta tak powie",
    "oba kryzysy wzięły się z długów państw",
    "wszystkie trzy opisują ten sam okres",
  ])("zwykłe zdanie tasuje normalnie: %s", (sentence) => {
    const options = [sentence, "decyduje kontekst", "konsumpcjonizm"];
    const orders = new Set(Array.from({ length: 30 }, (_, i) => String(optionOrder(q(1, { options }), `s${i}`))));
    expect(orders.size).toBeGreaterThan(1);
  });
  it("„wskaż błąd” tasuje tak samo jak ABC", () => {
    const orders = Array.from({ length: 40 }, (_, i) => optionOrder(q(1, { type: "spot_error" }), `s${i}`));
    for (const o of orders) expect([...o].sort()).toEqual([0, 1, 2]);
    expect(new Set(orders.map(String)).size).toBeGreaterThan(3);
  });
  it.each(["wszystko OK", "wszystko się zgadza", "Wszystko jest w porządku.", "nic, jest OK", "brak błędu"])(
    "„%s” stoi na końcu, gdziekolwiek zapisał je autor",
    (fine) => {
      for (const at of [0, 1, 3]) {
        const options = ["jeden", "dwa", "trzy"];
        options.splice(at, 0, fine);
        const orders = Array.from({ length: 40 }, (_, i) =>
          optionOrder(q(1, { type: "spot_error", options }), `s${i}`)
        );
        expect(new Set(orders.map((o) => o[3]))).toEqual(new Set([at]));
        expect(new Set(orders.map(String)).size).toBeGreaterThan(3);
      }
    }
  );
  it("opcja zbiorcza zostaje za tym, co zbiera, a „wszystko OK” i tak je zamyka", () => {
    const options = ["wszystko OK", "to", "tamto", "obie konstrukcje"];
    expect(optionOrder(q(1, { type: "spot_error", options }), "s")).toEqual([1, 2, 3, 0]);
  });
  it("gdy wyjaśnienie wskazuje opcję literą, litery muszą się zgadzać", () => {
    const options = ["wszystko OK", "to", "tamto"];
    const explanation = "Dlatego odpowiedź B.";
    expect(optionOrder(q(1, { type: "spot_error", options, explanation }), "s")).toEqual([0, 1, 2]);
  });
});

describe("pickQuestions", () => {
  it("pierwszy raz trzyma kolejność autora", () => {
    expect(ids(pickQuestions([...eight].reverse(), { seed: "s", fresh: true }))).toEqual(ids(eight));
  });
  it("powtórka tasuje wszystkie pytania", () => {
    const out = pickQuestions(eight, { seed: "s", fresh: false });
    expect(out).toHaveLength(8);
    expect(ids(out)).not.toEqual(ids(eight));
  });
  it("z limitem bierze błędne i dawno niewidziane, nie zawsze pierwsze trzy", () => {
    const history = new Map<string, QuestionHistory>(
      eight.map((x) => [x.id, { asked: 2, lastWrong: x.id === "q7", lastAt: NOW - DAY }])
    );
    history.set("q5", { asked: 1, lastWrong: false, lastAt: NOW - 50 * DAY });
    const out = pickQuestions(eight, {
      seed: "s", fresh: false, limit: 3, history, errata: new Set(["q8"]), now: NOW,
    });
    expect(ids(out).sort()).toEqual(["q5", "q7", "q8"]);
  });
  it("limit większy niż pula nie psuje niczego", () => {
    expect(pickQuestions(eight, { seed: "s", fresh: false, limit: 20 })).toHaveLength(8);
  });
});

describe("miks dnia", () => {
  const t = (id: string, vaultId: string, over: Partial<Topic> = {}): Topic =>
    ({ id, vaultId, status: "due", interval: 3, nextReview: new Date(NOW - DAY), createdAt: new Date(0), ...over }) as Topic;

  it("bierze powtórki z różnych sekcji, zanim powtórzy sekcję", () => {
    const picked = pickMixTopics(
      [t("a1", "A"), t("a2", "A"), t("a3", "A"), t("b1", "B"), t("c1", "C")], NOW, 4
    );
    expect(new Set(picked.slice(0, 3).map((x) => x.vaultId))).toEqual(new Set(["A", "B", "C"]));
    expect(picked).toHaveLength(4);
  });
  it("pomija nowe i te z przyszłym terminem", () => {
    const picked = pickMixTopics(
      [t("nowy", "A", { status: "fresh" }), t("później", "B", { nextReview: new Date(NOW + 5 * DAY) }), t("dziś", "C")], NOW
    );
    expect(picked.map((x) => x.id)).toEqual(["dziś"]);
  });
  it("pytań wychodzi około dziesięciu", () => {
    expect([1, 2, 3, 4, 5].map((n) => n * questionsPerTopic(n))).toEqual([4, 8, 9, 8, 10]);
    expect(questionsPerTopic(0)).toBe(0);
  });
  it("przeplata tematy", () => {
    expect(interleave([["a1", "a2"], ["b1", "b2"], ["c1"]])).toEqual(["a1", "b1", "c1", "a2", "b2"]);
  });
});

describe("choosePlan", () => {
  const vaults = [{ id: "A", slug: "es" }, { id: "B", slug: "phil" }];
  const t = (id: string, vaultId: string, over: Partial<Topic> = {}): Topic =>
    ({ id, vaultId, status: "due", interval: 3, nextReview: new Date(NOW - DAY), createdAt: new Date(0), ...over }) as Topic;
  const mix = { topicId: null, mode: "mix" as const, vaultSlug: null, limit: null };
  const later = { nextReview: new Date(NOW + 4 * DAY) };

  it("kilka zaległych powtórek daje miks, jedna daje zwykłą sesję", () => {
    expect(choosePlan(mix, [t("1", "A"), t("2", "B")], vaults, NOW)).toMatchObject({ kind: "mix" });
    expect(choosePlan(mix, [t("1", "A"), t("2", "B", later)], vaults, NOW)).toMatchObject({ kind: "topic", topic: { id: "1" } });
  });
  it("dzień minimum to jeden temat, choćby zaległych było dziesięć", () => {
    const p = choosePlan({ ...mix, limit: 3 }, [t("1", "A"), t("2", "B"), t("3", "A")], vaults, NOW);
    expect(p.kind).toBe("topic");
  });
  it("bez powtórek bierze nowy temat", () => {
    expect(choosePlan(mix, [t("1", "A", later), t("n", "B", { status: "fresh" })], vaults, NOW)).toMatchObject({ kind: "topic", topic: { id: "n" } });
  });
  it("gdy wszystko zrobione, mówi to zamiast po cichu wciskać powtórkę", () => {
    expect(choosePlan(mix, [t("1", "A", later)], vaults, NOW)).toMatchObject({ kind: "done", next: { id: "1" } });
  });
  it("sekcja ogranicza pulę", () => {
    const all = [t("1", "A"), t("2", "B"), t("3", "B")];
    const p = choosePlan({ ...mix, mode: "vault", vaultSlug: "phil" }, all, vaults, NOW);
    expect(p).toMatchObject({ kind: "mix" });
    if (p.kind === "mix") expect(p.topics.every((x) => x.vaultId === "B")).toBe(true);
    expect(choosePlan({ ...mix, mode: "vault", vaultSlug: "nie-ma" }, all, vaults, NOW).kind).toBe("missing");
    expect(choosePlan({ ...mix, mode: "vault", vaultSlug: "es" }, [t("2", "B")], vaults, NOW).kind).toBe("empty");
  });
  it("usunięty temat z adresu nie udaje innego", () => {
    expect(choosePlan({ ...mix, topicId: "zniknął" }, [t("1", "A")], vaults, NOW).kind).toBe("missing");
  });
});
