import { describe, it, expect } from "vitest";
import { checkClosed, compareTyped } from "@/lib/answer-check";
import {
  correctAnswerText,
  erratumWrongText,
  givenAnswerText,
  questionTask,
} from "@/lib/question-format";
import { clip, tidy } from "@/lib/typography";
import { errataAfterAnswer, pickErrata, questionFromErratum } from "@/lib/errata";
import {
  rewindTotals,
  sessionOutcomes,
  sessionXp,
  type SessionAnswer,
} from "@/lib/session-outcome";
import type { Question, Topic, VaultError } from "@/lib/types";

describe("compareTyped", () => {
  it.each([
    ["Estoy", "estoy", "exact"],
    ["  otro café. ", "Otro café", "exact"],
    ["1000", "1,000", "exact"],
    ["Regrese a casa", "Regresé a casa", "accent"],
    ["wolnosc", "wolność", "accent"],
    ["Nietsche", "Nietzsche", "near"],
    ["imperatyw kategoryczy", "imperatyw kategoryczny", "near"],
    ["ser", "estar", "off"],
    ["1889", "1888", "off"],
    ["", "cokolwiek", "off"],
    ["Kant", "Mill", "off"],
  ] as const)("„%s” wobec „%s” → %s", (given, expected, result) => {
    expect(compareTyped(given, expected)).toBe(result);
  });
  it("przyjmuje każdy z wariantów po ukośniku", () => {
    expect(compareTyped("saldo", "saldo / balance")).toBe("exact");
    expect(compareTyped("balance", "saldo | balance")).toBe("exact");
    expect(compareTyped("km/h", "km/h")).toBe("exact");
  });
  it("krótkie słowo z inną literą to inna odpowiedź, nie literówka", () => {
    expect(compareTyped("por", "par")).toBe("off");
  });
});

const abc = {
  id: "q", topicId: "t", type: "abc", text: "Kto?", options: ["Kant", "Mill"], correctAnswer: 1, explanation: "Mill.",
} as unknown as Question;

describe("pusta luka", () => {
  it("uznaje różne sposoby powiedzenia, że nic nie pasuje", () => {
    for (const given of ["-", "0", "zero", "Zero article", "nic", "brak"]) {
      expect(compareTyped(given, "")).toBe("exact");
    }
    expect(compareTyped("the", "")).toBe("off");
  });
});

describe("teksty odpowiedzi", () => {
  it("w zamkniętych pokazuje treść opcji, nie numer", () => {
    expect(correctAnswerText(abc)).toBe("Mill");
    expect(givenAnswerText(abc, "0")).toBe("Kant");
    expect(givenAnswerText(abc, "")).toBe("");
    expect(checkClosed(abc, 1)).toBe("correct");
    expect(checkClosed(abc, 0)).toBe("wrong");
  });
  it("przy wybrakowanych opcjach sięga po wyjaśnienie", () => {
    expect(correctAnswerText({ ...abc, options: [] })).toBe("Mill.");
  });
  it("polecenie zależy od typu", () => {
    expect(questionTask({ type: "fill", text: "Bóg _____" })).toBe("Uzupełnij lukę");
    expect(questionTask({ type: "fill", text: "Rok bitwy?" })).toBe("Wpisz odpowiedź");
    expect(questionTask({ type: "spot_error", text: "x" })).toBe("Wskaż fragment z błędem");
  });
  it("stary wpis Erraty z numerem opcji dostaje literę, liczba zostaje liczbą", () => {
    expect(erratumWrongText({ wrongVersion: "2", correctVersion: "Orangerie" })).toBe("odpowiedź C");
    expect(erratumWrongText({ wrongVersion: "7", correctVersion: "8" })).toBe("7");
    expect(erratumWrongText({ wrongVersion: "(brak)", correctVersion: "x" })).toBeNull();
    expect(erratumWrongText({ wrongVersion: "Luwr", correctVersion: "Orangerie" })).toBe("Luwr");
  });
});

describe("errataAfterAnswer", () => {
  const entry = { timesWrong: 2, correctStreak: 1, status: "active" as const, wrongVersion: "Kant" };
  it("pierwszy błąd zakłada wpis z treścią odpowiedzi", () => {
    const d = errataAfterAnswer(null, "wrong", "Kant");
    expect(d.effect.kind).toBe("created");
    expect(d.patch).toMatchObject({ timesWrong: 1, wrongVersion: "Kant", status: "active" });
  });
  it("kolejny błąd zeruje postęp i zlicza", () => {
    const d = errataAfterAnswer(entry, "wrong", "");
    expect(d.effect).toEqual({ kind: "reinforced", timesWrong: 3 });
    expect(d.patch).toMatchObject({ correctStreak: 0, wrongVersion: "Kant" });
  });
  it("trzecia dobra z rzędu zdejmuje wpis z listy", () => {
    expect(errataAfterAnswer(entry, "correct", "").effect).toEqual({ kind: "progress", correctStreak: 2 });
    expect(errataAfterAnswer({ ...entry, correctStreak: 2 }, "correct", "").effect).toEqual({ kind: "rehabilitated" });
  });
  it("częściowa jest neutralna, a wpis już zrehabilitowany nie wraca po dobrej", () => {
    expect(errataAfterAnswer(entry, "partial", "x").patch).toBeNull();
    expect(errataAfterAnswer({ ...entry, status: "rehabilitated" }, "correct", "x").patch).toBeNull();
  });
  it("dwie dobre odpowiedzi jednego dnia liczą się jak jedna", () => {
    const now = new Date(2026, 2, 10, 20).getTime();
    const today = { ...entry, lastAskedAt: new Date(2026, 2, 10, 9) };
    expect(errataAfterAnswer(today, "correct", "", now).patch).toBeNull();
    expect(errataAfterAnswer(today, "wrong", "", now).patch).toMatchObject({ correctStreak: 0 });
    expect(errataAfterAnswer({ ...today, lastAskedAt: new Date(2026, 2, 9, 22) }, "correct", "", now).effect.kind).toBe("progress");
  });
  it("błąd po rehabilitacji przywraca wpis", () => {
    expect(errataAfterAnswer({ ...entry, status: "rehabilitated", correctStreak: 3 }, "wrong", "x").patch).toMatchObject({ status: "active", correctStreak: 0 });
  });
});

describe("sessionOutcomes", () => {
  const now = new Date(2026, 0, 10, 20);
  const topic = (id: string, over: Partial<Topic> = {}) =>
    ({ id, status: "due", interval: 3, ease: 2.6, correctStreak: 2, totalAttempts: 10, totalCorrect: 8, nextReview: new Date(2026, 0, 9), ...over }) as Topic;
  const ans = (topicId: string, verdict: SessionAnswer["verdict"]): SessionAnswer => ({ questionId: Math.random().toString(), topicId, answer: "", verdict, timeTaken: 5 });

  it("każdy temat miksu dostaje własny werdykt i termin", () => {
    const out = sessionOutcomes(
      [topic("a"), topic("b"), topic("c")],
      [ans("a", "correct"), ans("b", "correct"), ans("a", "correct"), ans("b", "wrong")],
      now
    );
    expect(out.map((o) => [o.topic.id, o.verdict, o.after.interval])).toEqual([
      ["a", "correct", 7],
      ["b", "partial", 2],
    ]);
  });
  it("osiem dobrych odpowiedzi w nowym temacie to jutro, nie rok 2031", () => {
    const [o] = sessionOutcomes(
      [topic("n", { status: "fresh", interval: 0, correctStreak: 0, totalAttempts: 0, totalCorrect: 0 })],
      Array.from({ length: 8 }, () => ans("n", "correct")),
      now
    );
    expect(o!.after.interval).toBe(1);
    expect(o!.justMastered).toBe(false);
    expect(o!.after.nextReview).toEqual(new Date(2026, 0, 11));
  });
  it("rozpoznaje moment opanowania", () => {
    const [o] = sessionOutcomes([topic("m", { interval: 20, correctStreak: 4, ease: 2.9 })], [ans("m", "correct")], now);
    expect(o!.justMastered).toBe(true);
    expect(o!.oneAway).toBe(false);
  });
  it("po odświeżeniu strony nie liczy zapisanych odpowiedzi dwa razy", () => {
    const done = [ans("r", "correct"), ans("r", "wrong")];
    // baza zna już obie odpowiedzi: 10+2 prób, 8+1 trafień
    const live = topic("r", { totalAttempts: 12, totalCorrect: 9 });
    expect(rewindTotals(live, done)).toMatchObject({ totalAttempts: 10, totalCorrect: 8 });
    expect(rewindTotals(live, [ans("inny", "correct")])).toBe(live);
  });
  it("XP: krótka sesja 10, pełna 25, plus najwyżej 8 za trafienia", () => {
    expect(sessionXp([ans("a", "correct"), ans("a", "wrong"), ans("a", "partial")])).toBe(12);
    expect(sessionXp(Array.from({ length: 10 }, () => ans("a", "correct")))).toBe(33);
  });
});

describe("powtórka Erraty", () => {
  const NOW = new Date(2026, 2, 10, 18).getTime();
  const err = (id: string, over: Partial<VaultError> = {}): VaultError =>
    ({ id, userId: "u", topicId: null, questionId: null, vaultName: "Hiszpański", correctVersion: "otro café", wrongVersion: "un otro café", context: "", timesWrong: 1, lastWrongAt: new Date(NOW - 5 * 86_400_000), status: "active", correctStreak: 0, ...over });

  it("dobra odpowiedź dziś daje wpisowi wolne do jutra", () => {
    const today = err("a", { correctStreak: 1, lastAskedAt: new Date(NOW - 3_600_000) });
    const yesterday = err("b", { correctStreak: 1, lastAskedAt: new Date(NOW - 26 * 3_600_000) });
    const wrongToday = err("c", { correctStreak: 0, lastAskedAt: new Date(NOW - 3_600_000) });
    expect(pickErrata([today, yesterday, wrongToday], { now: NOW }).map((e) => e.id)).toEqual(["b", "c"]);
    expect(pickErrata([today], { now: NOW, includeResting: true })).toHaveLength(1);
  });
  it("najpierw dawno niepytane, potem najczęściej mylone, najwyżej dziesięć", () => {
    const many = Array.from({ length: 14 }, (_, i) => err(`e${i}`, { timesWrong: i }));
    const recent = err("świeży", { timesWrong: 99, lastAskedAt: new Date(NOW - 86_400_000) });
    const out = pickErrata([recent, ...many], { now: NOW });
    expect(out).toHaveLength(10);
    expect(out[0]!.id).toBe("e13");
    expect(out.some((e) => e.id === "świeży")).toBe(false);
  });
  it("wpis startowy staje się zadaniem „popraw to” i nie zdradza odpowiedzi", () => {
    const q = questionFromErratum(err("a", { context: "'Otro' nie łączy się z 'un'." }))!;
    expect(q.type).toBe("fill");
    expect(q.text).toBe("Popraw: „un otro café”");
    expect(q.text).not.toContain("otro café nie");
    const long = questionFromErratum(err("b", { correctVersion: "Kant = zasada, obowiązek, rozum", wrongVersion: "Kant = konsekwencje" }))!;
    expect(long.type).toBe("open");
    expect(questionFromErratum(err("c", { wrongVersion: "(brak)" }))).toBeNull();
  });
});

describe("korekta tekstu na ekranie", () => {
  it("domyka polski cudzysłów, a reszty nie rusza", () => {
    expect(tidy('nie są „brzydkim van Goghem"?')).toBe("nie są „brzydkim van Goghem”?");
    expect(tidy('„a" i „b”')).toBe("„a” i\u00a0„b”");
    expect(tidy('he said "hello"')).toBe('he said "hello"');
  });
  it("skraca do pełnego słowa", () => {
    expect(clip("krótko", 20)).toBe("krótko");
    expect(clip("jedno dwa trzy cztery", 14)).toBe("jedno dwa…");
    expect(clip("jedno dwa, trzy", 11)).toBe("jedno dwa…");
  });
});
