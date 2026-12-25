import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODEL_GENERATE, MODEL_GRADE } from "@/lib/anthropic";
import { draftFromSuggestion, draftProblem } from "@/lib/topic-draft";

vi.mock("@/lib/api-auth", () => ({ requireAuth: async () => ({ ok: true, uid: "test" }) }));

type Json = Record<string, any>;
type Call = { url: string; beta: string | null; body: Json };

let calls: Call[];
/** Co odpowie API na poprawne zapytanie. */
let answer: () => Json | Response;

/** Zapytania, które obecne modele odrzucają błędem 400. Po zmianie modelu trzeba
 *  sprawdzić tę listę od nowa. */
function brokenRule({ body, beta }: Call): string | null {
  if (["temperature", "top_p", "top_k"].some((key) => key in body)) return "parametry losowania";
  if (body.messages.at(-1).role !== "user") return "zaczęta odpowiedź";
  if (body.thinking?.type === "enabled") return "budżet myślenia";
  if (body.model === MODEL_GENERATE) {
    if (["any", "tool"].includes(body.tool_choice?.type)) return "wymuszone narzędzie";
    if (body.thinking && body.thinking.type !== "adaptive") return "ustawienie myślenia";
    if (body.fallbacks && !beta?.includes("server-side-fallback-2026-07-01")) return "nagłówek";
    return null;
  }
  if (body.model === MODEL_GRADE) return body.fallbacks ? "model zapasowy" : null;
  return `nieznany model ${body.model}`;
}

const reply = (text: string, stop_reason = "end_turn"): Json => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "test",
  content: [
    { type: "thinking", thinking: "", signature: "x" },
    { type: "text", text },
  ],
  stop_reason,
  usage: { input_tokens: 1, output_tokens: 1 },
});

const failure = (status: number) =>
  Response.json({ type: "error", error: { type: "test", message: "test" } }, { status });

beforeEach(() => {
  calls = [];
  vi.resetModules();
  vi.stubEnv("ANTHROPIC_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: RequestInfo | URL, init: RequestInit) => {
    const call = {
      url: String(url),
      beta: new Headers(init.headers).get("anthropic-beta"),
      body: JSON.parse(String(init.body)),
    };
    calls.push(call);
    const broken = brokenRule(call);
    if (broken) throw new Error(`Nowy model odrzuci to zapytanie: ${broken}`);
    const out = answer();
    return out instanceof Response ? out : Response.json(out);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function ask(route: string, body: Json) {
  const { POST } = await import(`@/app/api/${route}/route.ts`);
  const res: Response = await POST(
    new Request("http://test/", { method: "POST", body: JSON.stringify(body) })
  );
  return { status: res.status, data: (await res.json()) as Json };
}

const TOPIC = {
  title: "Impresjoniści",
  summary: "Malowali światło.",
  theory: "Zaczęło się w Paryżu.",
  learningPoints: ["światło", "plener"],
  questions: [
    {
      type: "abc",
      text: "Kto namalował „Impresję”?",
      options: ["Monet", "Manet"],
      correctAnswer: 0,
      explanation: "Pułapka jest taka, że nazwiska różni jedna litera.",
    },
    {
      type: "open",
      text: "Dlaczego malowali w plenerze?",
      options: null,
      correctAnswer: "Dla światła.",
      explanation: "Światło zmienia się z godziny na godzinę.",
      skill: "plener",
    },
  ],
  salon: { short: "a", expand: "b", trap: "c" },
};
const NOTES = { vaultName: "Historia sztuki", notes: "Impresjoniści malowali światło. ".repeat(4) };

describe("temat z notatek", () => {
  it("prosi o schemat JSON i ma model zapasowy", async () => {
    answer = () => reply(JSON.stringify(TOPIC));
    const { data } = await ask("generate", NOTES);
    expect(data).toEqual({ suggestion: TOPIC });

    const [{ body }] = calls;
    expect(body.model).toBe(MODEL_GENERATE);
    expect(body.output_config).toMatchObject({ effort: "low", format: { type: "json_schema" } });
    expect(body.fallbacks).toBe("default");
    expect(body).not.toHaveProperty("tools");
    expect(body).not.toHaveProperty("betas");
  });

  it("schemat zamyka każdy obiekt, bo inaczej API go odrzuci", async () => {
    answer = () => reply(JSON.stringify(TOPIC));
    await ask("generate", NOTES);
    const open: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (!node || typeof node !== "object") return;
      const n = node as Json;
      if (n.type === "object" && n.additionalProperties !== false) open.push(path);
      for (const [key, value] of Object.entries(n)) walk(value, `${path}/${key}`);
    };
    walk(calls[0].body.output_config.format.schema, "");
    expect(open).toEqual([]);
  });

  it("odpowiedź daje się od razu zapisać jako szkic", async () => {
    answer = () => reply(JSON.stringify(TOPIC));
    const { data } = await ask("generate", NOTES);
    const draft = draftFromSuggestion(data.suggestion);
    expect(draft && draftProblem(draft)).toBeNull();
    expect(draft?.questions.map((q) => q.type)).toEqual(["abc", "open"]);
  });

  it("czyta odpowiedź modelu zapasowego", async () => {
    const message = reply(JSON.stringify(TOPIC));
    message.content.unshift({ type: "fallback", from: { model: "a" }, to: { model: "b" } });
    answer = () => message;
    expect((await ask("generate", NOTES)).data).toEqual({ suggestion: TOPIC });
  });

  // Wszystkie przychodzą ze statusem 200, więc bez sprawdzenia udawałyby sukces.
  it.each([
    ["max_tokens", "too_long"],
    ["refusal", "refused"],
    ["schema_enforcement_failed", "unavailable"],
  ])("nie bierze tematu, gdy model skończył przez %s", async (stop, code) => {
    answer = () => reply(JSON.stringify(TOPIC), stop);
    expect((await ask("generate", NOTES)).data).toEqual({ code });
  });

  it("odmowa bez treści to nadal odmowa", async () => {
    answer = () => ({ ...reply("", "refusal"), content: [] });
    expect((await ask("generate", NOTES)).data).toEqual({ code: "refused" });
  });

  it.each([
    [401, "config"],
    [402, "credits"],
    [429, "limit"],
    [529, "unavailable"],
  ])("błąd %i z API ma swój powód i nie ponawia zapytania", async (status, code) => {
    answer = () => failure(status);
    expect((await ask("generate", NOTES)).data).toEqual({ code });
    expect(calls).toHaveLength(1);
  });

  it("za krótkie notatki nie docierają do modelu", async () => {
    expect((await ask("generate", { ...NOTES, notes: "Monet." })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe("krótkie odpowiedzi", () => {
  const QUESTION = {
    question: "Dlaczego plener?",
    questionType: "open",
    modelAnswer: "Dla światła.",
    userAnswer: "Bo światło.",
    explanation: "Światło się zmienia.",
  };
  const NOTE = '{ "feedback": "Dodaj, że światło się zmienia." }';
  const GRADE = '{ "verdict": "correct", "feedback": "Sedno jest." }';
  const SALON = {
    topic: "Impresjoniści",
    reference: { short: "a", expand: "b", trap: "c" },
    attempt: "Malowali światło, nie rzeczy.",
  };
  const WEEK = { sessions: 3, minutes: 45, accuracy: "80", errata: 2, mastered: 1, streak: 4 };

  const ROUTES: [string, Json, string, Json][] = [
    ["grade", QUESTION, GRADE, { verdict: "correct", feedback: "Sedno jest." }],
    ["wrong-note", QUESTION, NOTE, { feedback: "Dodaj, że światło się zmienia." }],
    ["salon-feedback", SALON, "Dobre zdanie.", { feedback: "Dobre zdanie." }],
    ["weekly-letter", WEEK, "To był spokojny tydzień.", { letter: "To był spokojny tydzień." }],
  ];

  it.each(ROUTES)("%s: czyta tekst zza myślenia", async (route, body, text, expected) => {
    answer = () => reply(text);
    expect(await ask(route, body)).toEqual({ status: 200, data: expected });

    const sent = calls[0].body;
    expect(sent.model).toBe(MODEL_GRADE);
    expect(sent.output_config).toEqual({ effort: "low" });
    // Myślenie zjada ten sam limit co odpowiedź.
    expect(sent.max_tokens).toBeGreaterThanOrEqual(1024);
  });

  it.each(ROUTES.flatMap(([route, body, text]) =>
    ["refusal", "max_tokens"].map((stop) => [route, stop, body, text] as const)
  ))("%s: %s to nie odpowiedź", async (route, stop, body, text) => {
    answer = () => reply(text, stop);
    expect(await ask(route, body)).toEqual({ status: 502, data: { code: "unavailable" } });
  });

  it("ocena, której nie da się odczytać, nie udaje werdyktu", async () => {
    answer = () => reply("Moim zdaniem dobrze.");
    expect((await ask("grade", QUESTION)).data).toEqual({ code: "unavailable" });
  });

  it("bez klucza mówi, że to ustawienia", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await ask("grade", QUESTION)).toEqual({ status: 503, data: { code: "config" } });
    expect((await ask("generate", NOTES)).data).toEqual({ code: "config" });
  });
});
