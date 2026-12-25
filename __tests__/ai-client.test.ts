import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateFailureText, generateTopic, gradeOpenAnswer } from "@/lib/ai-client";
import { slowJson } from "@/lib/slow-json";

vi.mock("@/lib/firebase", () => ({
  getFirebase: () => ({ auth: { currentUser: { getIdToken: async () => "token" } } }),
}));

const NOTES = { notes: "Impresjoniści malowali światło.", vaultName: "Sztuka" };
const QUESTION = { question: "Dlaczego plener?", modelAnswer: "Światło.", userAnswer: "Bo tak." };

const serve = (respond: (init: RequestInit) => Response | Promise<Response>) =>
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => respond(init));

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("odpowiedzi serwera na długie zapytanie", () => {
  it.each(["refused", "too_long", "timeout", "credits"] as const)(
    "status 200 z powodem „%s” to niepowodzenie",
    async (code) => {
      serve(() => slowJson(async () => ({ code })));
      expect(await generateTopic(NOTES)).toEqual({ ok: false, reason: code });
    }
  );

  it("odpowiedź urwana w połowie to niepowodzenie, a nie pusty temat", async () => {
    serve(() => new Response("\n\n\n"));
    expect(await generateTopic(NOTES)).toEqual({ ok: false, reason: "unavailable" });
    serve(() => new Response('\n\n{"suggestion":{"title":"Impre'));
    expect(await generateTopic(NOTES)).toEqual({ ok: false, reason: "unavailable" });
  });

  it("gotowy temat dochodzi zza pustych linii", async () => {
    const suggestion = { title: "Impresjoniści", theory: "Malowali w plenerze." };
    serve(() => slowJson(async () => ({ suggestion })));
    const res = await generateTopic(NOTES);
    expect(res.ok && res.data.title).toBe("Impresjoniści");
  });

  it("przerwane na życzenie to nie awaria", async () => {
    const stop = new AbortController();
    const asked = vi.fn();
    serve(
      ({ signal }) =>
        new Promise((_, fail) => {
          signal!.addEventListener("abort", () => fail(signal!.reason));
          asked();
        })
    );
    const waiting = generateTopic(NOTES, stop.signal);
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());
    stop.abort();
    expect(await waiting).toEqual({ ok: false, reason: "aborted" });
  });

  it("odmowa mówi, co zrobić z notatkami", () => {
    expect(generateFailureText("refused")).toMatch(/Usuń fragment.*dodaj temat od zera/);
  });
});

describe("krótka odpowiedź", () => {
  it("bierze powód z treści także przy błędnym statusie", async () => {
    serve(() => Response.json({ code: "credits" }, { status: 503 }));
    expect(await gradeOpenAnswer(QUESTION)).toEqual({ ok: false, reason: "credits" });
  });

  it("ocena przechodzi bez zmian", async () => {
    serve(() => Response.json({ verdict: "partial", feedback: "Brakuje światła." }));
    expect(await gradeOpenAnswer(QUESTION)).toEqual({
      ok: true,
      data: { verdict: "partial", feedback: "Brakuje światła." },
    });
  });
});
