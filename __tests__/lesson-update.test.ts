import { describe, expect, it } from "vitest";
import { PRESETS } from "@/app/admin/preset/presets";
import { REPLACED } from "@/lib/lesson-history";
import {
  byLesson,
  fingerprint,
  planUpdate,
  recordReplaced,
  reversed,
  versionOf,
  type LessonChange,
} from "@/lib/lesson-update";
import { draftFromTopic, toQuestionPayload } from "@/lib/topic-draft";
import type { Question, Topic, VaultError } from "@/lib/types";

const topic = (id: string, title = id) => ({ id, title }) as Topic;
const question = (id: string, over: Partial<Question> = {}) =>
  ({
    id,
    topicId: "t",
    type: "spot_error",
    text: "La fiesta está en mi casa.",
    options: ["la fiesta", "está, bo wydarzenia łączą się z ser", "en mi casa", "wszystko OK"],
    correctAnswer: 1,
    explanation: "Wydarzenie: ser.",
    order: 1,
    ...over,
  }) as Question;
const entry = (over: Partial<VaultError> = {}) =>
  ({
    id: "e1",
    questionId: "q",
    correctVersion: "está, bo wydarzenia łączą się z ser",
    wrongVersion: "en mi casa",
    context: "Wydarzenie: ser.",
    timesWrong: 2,
    status: "active",
    ...over,
  }) as VaultError;

const OLD = question("q");
const NEW = { ...OLD, options: ["la fiesta", "está", "en mi casa", "wszystko OK"], explanation: "Wydarzenie: ser. Es en mi casa." };
const REPLACED_BY_NEW = { [fingerprint(OLD)]: fingerprint(NEW) };

const plan = (questions: Question[], errata: VaultError[] = [], topics = [topic("t")]) =>
  planUpdate({ library: [NEW], replaced: REPLACED_BY_NEW, topics, questions, errata });

/** To samo, co robi zapis do bazy. */
function apply(q: Question, c: LessonChange, undo = false): Question {
  const { previous: _, ...rest } = { ...q, ...c.next };
  return undo ? (rest as Question) : { ...rest, previous: versionOf(c.question) };
}

describe("planUpdate", () => {
  it("proponuje nową wersję pytaniu, które zgadza się ze starą", () => {
    const { fixes, undoable } = plan([OLD]);
    expect(fixes).toHaveLength(1);
    expect(fixes[0]!.next).toEqual(versionOf(NEW));
    expect(fixes[0]!.question).toBe(OLD);
    expect(undoable).toEqual([]);
  });

  it("nie rusza pytań obecnych, własnych ani zmienionych ręcznie", () => {
    const touched = [
      question("a", { ...NEW, id: "a" }),
      question("b", { text: "Własne pytanie" }),
      question("c", { explanation: "Po mojemu: ser." }),
      question("d", { options: ["fiesta", ...OLD.options!.slice(1)] }),
      question("e", { correctAnswer: 0 }),
    ];
    expect(plan(touched)).toEqual({ fixes: [], undoable: [] });
  });

  it("pomija pytania bez tematu, a dwie kopie lekcji poprawia obie", () => {
    const copies = [OLD, question("q2", { topicId: "u" }), question("q3", { topicId: "nie ma" })];
    const { fixes } = plan(copies, [], [topic("t"), topic("u")]);
    expect(fixes.map((f) => f.question.id)).toEqual(["q", "q2"]);
  });

  it("zapis w edytorze bez zmian w treści nie blokuje poprawki", () => {
    const draft = draftFromTopic(topic("t"), [OLD], null).questions[0]!;
    const saved = question("q", { ...toQuestionPayload(draft), explanation: " Wydarzenie:  ser.\n" });
    expect(saved.skill).toBe("");
    expect(plan([saved]).fixes).toHaveLength(1);
  });

  it("przenosi też pytanie, które zmieniło typ", () => {
    const fill = question("q", { type: "fill", options: null, correctAnswer: "" });
    const abc = { ...fill, type: "abc" as const, options: ["the", "nic"], correctAnswer: 1 };
    const { fixes } = planUpdate({
      library: [abc],
      replaced: { [fingerprint(fill)]: fingerprint(abc) },
      topics: [topic("t")],
      questions: [fill],
      errata: [entry({ correctVersion: "", wrongVersion: "the" })],
    });
    expect(fixes[0]!.next).toEqual(versionOf(abc));
    expect(fixes[0]!.errata[0]!.change).toMatchObject({ correctVersion: "nic" });
  });
});

describe("Errata po aktualizacji", () => {
  const change = (e: VaultError) => plan([OLD], [e]).fixes[0]!.errata;

  it("dostaje nową odpowiedź i wyjaśnienie, a historia pomyłki zostaje", () => {
    expect(change(entry())).toEqual([
      { id: "e1", change: { correctVersion: "está", context: NEW.explanation } },
    ]);
  });
  it("numer opcji zamienia na słowa ze starej wersji", () => {
    expect(change(entry({ wrongVersion: "2" }))[0]!.change.wrongVersion).toBe("en mi casa");
    expect(change(entry({ wrongVersion: "(brak)" }))[0]!.change).not.toHaveProperty("wrongVersion");
  });
  it("nie dotyka wpisów o innych pytaniach", () => {
    expect(change(entry({ questionId: "inne" }))).toEqual([]);
    expect(change(entry({ questionId: null }))).toEqual([]);
  });
});

describe("cofnięcie", () => {
  it("od razu po zapisie i po czasie prowadzi do tej samej starej wersji", () => {
    const [fix] = plan([OLD], [entry({ wrongVersion: "2" })]).fixes;
    const updated = apply(OLD, fix!);
    const later = plan([updated], [entry({ ...fix!.errata[0]!.change })]);
    expect(later.fixes).toEqual([]);
    expect(later.undoable).toHaveLength(1);
    expect(later.undoable[0]).toEqual(reversed(fix!));
    expect(later.undoable[0]!.errata[0]!.change).toEqual({
      correctVersion: OLD.options![1],
      context: OLD.explanation,
    });

    const back = apply(updated, later.undoable[0]!, true);
    expect(back).toEqual(OLD);
    expect(plan([back]).fixes).toHaveLength(1);
  });
  it("nie cofa pytania zmienionego ręcznie już po aktualizacji", () => {
    const updated = apply(OLD, plan([OLD]).fixes[0]!);
    expect(plan([{ ...updated, explanation: "Po mojemu" }])).toEqual({ fixes: [], undoable: [] });
  });
});

describe("byLesson", () => {
  it("układa lekcje alfabetycznie po polsku, a pytania po kolei", () => {
    const item = (t: Topic, order: number) =>
      ({ topic: t, question: question(`${t.id}${order}`, { order }) }) as LessonChange;
    const [z, l, s] = [topic("z", "Zorn"), topic("l", "Łuk"), topic("s", "Świt")];
    const out = byLesson([item(z, 2), item(s, 1), item(z, 1), item(l, 3)]);
    expect(out.map((x) => x.topic.title)).toEqual(["Łuk", "Świt", "Zorn"]);
    expect(out[2]!.changes.map((c) => c.question.order)).toEqual([1, 2]);
  });
});

describe("spis zastąpionych wersji", () => {
  it("starsze wersje przeskakują na najnowszą", () => {
    expect(recordReplaced({ a: "b" }, [["b", "c"], ["x", "x"]])).toEqual({ a: "c", b: "c" });
  });
  it("wersja, do której wróciła biblioteka, przestaje być stara", () => {
    expect(recordReplaced({ a: "b" }, [["b", "a"]])).toEqual({ b: "a" });
  });

  const library = PRESETS.flatMap((p) => p.payload.questions);
  const current = new Set(library.map(fingerprint));
  it("każde pytanie w bibliotece ma własny skrót", () => {
    expect(current.size).toBe(library.length);
  });
  it("prowadzi wyłącznie do obecnych pytań", () => {
    const hint = "Zmienione lekcje? Uruchom: npx tsx scripts/lesson-history.ts";
    const entries = Object.entries(REPLACED);
    expect(entries.length).toBeGreaterThan(170);
    expect(entries.filter(([, to]) => !current.has(to)), hint).toEqual([]);
    expect(entries.filter(([from]) => current.has(from)), hint).toEqual([]);
  });
});
