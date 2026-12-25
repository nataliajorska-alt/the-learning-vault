import type Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { aiErrorOf, getAnthropic, jsonOf, MODEL_GENERATE, textOf } from "@/lib/anthropic";
import { MAX_NOTES, MIN_NOTES, type AiErrorCode } from "@/lib/ai-error";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";
import { slowJson } from "@/lib/slow-json";

export const runtime = "nodejs";
export const maxDuration = 120;

const SYSTEM_PROMPT = `Jesteś asystentem nauki Natalii. Ona uczy się w stylu obycia kulturowego, nie szkolnej kartkówki. Cel: rozumienie, nie pamięciówka. Ton: konkretny, elegancki, bez infantylizacji, bez wykrzykników, bez emoji. Po polsku.

Z notatek użytkowniczki wygeneruj strukturę nauki.

Wymagania:
- DOKŁADNIE 8 pytań: 3 ABC, 2 fill, 2 open, 1 spot_error
- Dla typu "abc" i "spot_error": pole correctAnswer = liczba (indeks 0-based z options). Pole options = lista 3-4 stringów
- Dla typu "fill" i "open": pole correctAnswer = string (wzorcowa odpowiedź). Pole options = null
- W spot_error opcje to fragmenty zdania + ostatnia opcja "wszystko OK"
- Opcje w pytaniu mają podobną długość, a fałszywe to typowe, wiarygodne pomyłki. Szczegóły i uzasadnienie wpisz do "explanation", nie do dobrej opcji
- Aplikacja tasuje opcje, więc "explanation" przytacza ich treść, a nie literę ani miejsce na liście
- "explanation": jedno krótkie zdanie, najlepiej w stylu "pułapka jest taka..."
- "learningPoints": 3-5 krótkich pojęć/podumiejętności, które temat ma ćwiczyć
- Każde pytanie może mieć "skill": jedno z learningPoints albo krótką etykietę podumiejętności
- Nie powtarzaj treści z notatek dosłownie — przerób na własne sformułowania, ale zachowaj fakty
- Salon: short = 2-3 zdania (30s mówienia), expand = co dodać (60s), trap = czego nie mówić`;

const TOPIC_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: {
      type: "string",
      description: "Krótki tytuł tematu, 3-6 słów",
    },
    summary: {
      type: "string",
      description: "3-4 zdania podsumowania w stylu eleganckim",
    },
    theory: {
      type: "string",
      description: "1-2 paragrafy treści teoretycznej, proza",
    },
    learningPoints: {
      type: "array",
      description: "3-5 krótkich pojęć lub podumiejętności ćwiczonych w temacie",
      items: { type: "string" },
    },
    questions: {
      type: "array",
      description: "Dokładnie 8 pytań: 3 ABC, 2 fill, 2 open, 1 spot_error",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          type: { enum: ["abc", "fill", "open", "spot_error"] },
          text: { type: "string" },
          options: {
            anyOf: [{ type: "array", items: { type: "string" } }, { type: "null" }],
            description: "Lista opcji dla ABC i spot_error. null dla fill i open.",
          },
          correctAnswer: {
            anyOf: [{ type: "integer" }, { type: "string" }],
            description:
              "Liczba (indeks 0-based) dla ABC/spot_error. String dla fill/open.",
          },
          explanation: { type: "string" },
          skill: {
            type: "string",
            description:
              "Krótka etykieta podumiejętności/pojęcia, którego dotyczy pytanie",
          },
        },
        required: ["type", "text", "correctAnswer", "explanation"],
      },
    },
    salon: {
      type: "object",
      additionalProperties: false,
      properties: {
        short: { type: "string", description: "2-3 zdania, 30s mówienia" },
        expand: { type: "string", description: "60s rozwinięcia" },
        trap: { type: "string", description: "Czego nie mówić" },
      },
      required: ["short", "expand", "trap"],
    },
  },
  required: ["title", "summary", "theory", "learningPoints", "questions", "salon"],
};

interface GenerateRequest {
  notes: string;
  vaultName: string;
}

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  // Najdroższe wywołanie w aplikacji. Człowiek układa najwyżej kilka tematów na minutę.
  const limited = checkRateLimit(clientKey(req, auth.uid, "generate"), {
    limit: 10,
    windowSec: 60,
  });
  if (limited) return limited;

  let body: GenerateRequest;
  try {
    body = (await req.json()) as GenerateRequest;
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }

  const notes = (body.notes ?? "").trim();
  const vaultName = (body.vaultName ?? "").trim();
  if (notes.length < MIN_NOTES || notes.length > MAX_NOTES) {
    return NextResponse.json({ error: "Notatki są za krótkie albo za długie." }, { status: 400 });
  }

  return slowJson((signal) => compose(notes, vaultName, signal));
}

/** Temat ułożony z notatek albo powód, dla którego nie powstał. */
async function compose(
  notes: string,
  vaultName: string,
  signal: AbortSignal
): Promise<{ suggestion: object } | { code: AiErrorCode }> {
  // `fallbacks` jest nowsze niż typy w naszej wersji SDK.
  const request: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming & {
    fallbacks: "default";
  } = {
    model: MODEL_GENERATE,
    max_tokens: 16384,
    output_config: {
      // Ten model zawsze myśli przed odpowiedzią i za to się płaci. "low" to
      // najkrótsze myślenie; gdyby tematy wychodziły płytkie, następne jest "medium".
      effort: "low",
      format: { type: "json_schema", schema: TOPIC_SCHEMA },
    },
    // Filtr bezpieczeństwa potrafi zatrzymać niewinne notatki. Przy części blokad
    // odpowiada wtedy model zapasowy, w tym samym zapytaniu.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [
      {
        type: "text",
        text: SYSTEM_PROMPT,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [
      {
        role: "user",
        content: `Sekcja: ${vaultName}\n\nNotatki:\n${notes}`,
      },
    ],
  };

  try {
    // Vercel kończy funkcję po 120 s bez słowa, więc przerywamy chwilę wcześniej,
    // żeby przeglądarka dostała powód. Powtórka i tak by się nie zmieściła.
    const response = await getAnthropic().beta.messages.create(request, {
      timeout: 110_000,
      maxRetries: 0,
      signal,
    });

    // Każdy inny powód zakończenia znaczy, że JSON jest ucięty albo go nie ma.
    if (response.stop_reason === "end_turn") {
      const suggestion = jsonOf(textOf(response));
      if (suggestion) return { suggestion };
    }
    console.error("generate: model nie oddał tematu", response.stop_reason);
    if (response.stop_reason === "max_tokens") return { code: "too_long" };
    if (response.stop_reason === "refusal") return { code: "refused" };
    return { code: "unavailable" };
  } catch (err: unknown) {
    // Przerwane na życzenie to nie awaria i nikt już nie czeka na powód.
    if (signal.aborted) return { code: "unavailable" };
    return { code: aiErrorOf(err, "generate").code };
  }
}
