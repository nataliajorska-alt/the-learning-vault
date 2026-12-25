import { describe, it, expect } from "vitest";
import {
  draftFromPayload,
  draftFromSuggestion,
  draftProblem,
  emptyDraft,
  newQuestion,
  parseConcepts,
  questionProblem,
  slugify,
  toPayload,
  toQuestionPayload,
  type QuestionDraft,
} from "@/lib/topic-draft";

const q = (over: Partial<QuestionDraft>): QuestionDraft => ({
  ...newQuestion(),
  text: "Kto to namalował?",
  options: ["Monet", "Manet", "Degas"],
  right: 1,
  ...over,
});

describe("braki w pytaniu", () => {
  it("komplet nie ma uwag", () => {
    expect(questionProblem(q({}))).toBeNull();
    expect(questionProblem(q({ type: "open", answer: "bo światło" }))).toBeNull();
  });
  it("mówi, czego brakuje", () => {
    expect(questionProblem(q({ text: " " }))).toMatch(/treść/);
    expect(questionProblem(q({ options: ["Monet", "", ""], right: 0 }))).toMatch(/dwie/);
    expect(questionProblem(q({ options: ["Monet", "monet", "Degas"] }))).toMatch(/takie same/);
    expect(questionProblem(q({ options: ["Monet", "Manet", ""], right: 2 }))).toMatch(/dobra/);
    expect(questionProblem(q({ right: -1 }))).toMatch(/dobra/);
    expect(questionProblem(q({ type: "fill", answer: "" }))).toMatch(/wzorcową/);
  });
  it("pytanie do usunięcia nie blokuje zapisu", () => {
    const d = {
      ...emptyDraft(),
      title: "Impresjoniści",
      questions: [q({}), q({ text: "", removed: true })],
    };
    expect(draftProblem(d)).toBeNull();
    expect(toPayload(d).questions).toHaveLength(1);
  });
  it("temat bez pytań nie nadaje się do powtórek", () => {
    const d = { ...emptyDraft(), title: "Impresjoniści", questions: [q({ removed: true })] };
    expect(draftProblem(d)?.where).toBe("questions");
  });
  it("numeruje tylko pytania, które zostają", () => {
    const d = {
      ...emptyDraft(),
      title: "Impresjoniści",
      questions: [q({ removed: true }), q({}), q({ text: "" })],
    };
    expect(draftProblem(d)?.text).toMatch(/^Pytanie 2\./);
  });
});

describe("zapis pytania", () => {
  it("po wyrzuceniu pustej opcji dobra odpowiedź nadal wskazuje to samo", () => {
    const saved = toQuestionPayload(q({ options: ["", "Manet", "Degas"], right: 2 }));
    expect(saved.options).toEqual(["Manet", "Degas"]);
    expect(saved.options![Number(saved.correctAnswer)]).toBe("Degas");
  });
  it("pytanie wpisywane nie niesie opcji", () => {
    const saved = toQuestionPayload(q({ type: "translate", answer: " perro " }));
    expect(saved).toMatchObject({ options: null, correctAnswer: "perro" });
  });
  it("pusty początek rozmowy usuwa temat z Salonu", () => {
    expect(toPayload({ ...emptyDraft(), title: "x" }).salon).toBeNull();
  });
  it("szkic z szablonu wraca do tej samej postaci", () => {
    const payload = {
      title: "Manet",
      summary: "s",
      theory: "t",
      learningPoints: ["światło", "skandal"],
      questions: [
        { type: "abc" as const, text: "a?", options: ["x", "y"], correctAnswer: 1, explanation: "e", skill: "" },
        { type: "fill" as const, text: "b?", options: null, correctAnswer: "z", explanation: "", skill: "" },
      ],
      salon: { short: "a", expand: "b", trap: "c" },
      imageUrl: "/art/x.jpg",
      imageCaption: "",
    };
    expect(toPayload(draftFromPayload(payload))).toEqual(payload);
  });
});

describe("propozycja od AI", () => {
  const base = { title: "T", summary: "S", theory: "Th" };
  it("rozpoznaje dobrą odpowiedź podaną numerem, treścią albo literą", () => {
    const right = (correctAnswer: unknown) =>
      draftFromSuggestion({
        ...base,
        questions: [{ type: "ABC", text: "?", options: ["Monet", "Manet"], correctAnswer }],
      })!.questions[0]!.right;
    expect(right(1)).toBe(1);
    expect(right("1")).toBe(1);
    expect(right("manet")).toBe(1);
    expect(right("B")).toBe(1);
  });
  it("nieczytelna dobra odpowiedź nie udaje pierwszej opcji", () => {
    const d = draftFromSuggestion({
      ...base,
      questions: [{ type: "abc", text: "?", options: ["Monet", "Manet"], correctAnswer: "Renoir" }],
    })!;
    expect(questionProblem(d.questions[0]!)).toMatch(/dobra/);
  });
  it("odrzuca odpowiedź bez podstaw i pomija nieznane typy", () => {
    expect(draftFromSuggestion(null)).toBeNull();
    expect(draftFromSuggestion({ title: "T" })).toBeNull();
    expect(draftFromSuggestion({ ...base, questions: [{ type: "krzyżówka" }] })!.questions).toEqual([]);
  });
});

describe("drobiazgi", () => {
  it("pojęcia: po linii albo przecinku, bez powtórek, najwyżej sześć", () => {
    expect(parseConcepts("ser vs estar\n lokalizacja , ser vs estar")).toEqual([
      "ser vs estar",
      "lokalizacja",
    ]);
    expect(parseConcepts("a,b,c,d,e,f,g")).toHaveLength(6);
  });
  it("adres sekcji z polskiej nazwy, bez kolizji", () => {
    expect(slugify("Żeglarstwo i łodzie")).toBe("zeglarstwo-i-lodzie");
    expect(slugify("Wino", ["wino", "wino-2"])).toBe("wino-3");
    expect(slugify("!!!")).toBe("sekcja");
  });
});
