import { NextResponse } from "next/server";
import { aiErrorResponse, aiFailed, getAnthropic, MODEL_GENERATE } from "@/lib/anthropic";
import { MAX_NOTES, MIN_NOTES } from "@/lib/ai-error";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM_PROMPT = `Jesteś asystentem nauki Natalii. Ona uczy się w stylu obycia kulturowego, nie szkolnej kartkówki. Cel: rozumienie, nie pamięciówka. Ton: konkretny, elegancki, bez infantylizacji, bez wykrzykników, bez emoji. Po polsku.

Z notatek użytkowniczki wygeneruj strukturę nauki. Wywołaj narzędzie save_topic z odpowiednimi argumentami.

Wymagania:
- DOKŁADNIE 8 pytań: 3 ABC, 2 fill, 2 open, 1 spot_error
- Dla typu "abc" i "spot_error": pole correctAnswer = liczba (indeks 0-based z options). Pole options = lista 3-4 stringów
- Dla typu "fill" i "open": pole correctAnswer = string (wzorcowa odpowiedź). Pole options = null
- W spot_error opcje to fragmenty zdania + ostatnia opcja "wszystko OK"
- "explanation": jedno krótkie zdanie, najlepiej w stylu "pułapka jest taka..."
- "learningPoints": 3-5 krótkich pojęć/podumiejętności, które temat ma ćwiczyć
- Każde pytanie może mieć "skill": jedno z learningPoints albo krótką etykietę podumiejętności
- Nie powtarzaj treści z notatek dosłownie — przerób na własne sformułowania, ale zachowaj fakty
- Salon: short = 2-3 zdania (30s mówienia), expand = co dodać (60s), trap = czego nie mówić`;

const SAVE_TOPIC_TOOL = {
  name: "save_topic",
  description:
    "Zapisuje wygenerowany temat nauki z pytaniami i frazami do Salonu",
  input_schema: {
    type: "object" as const,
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
        description:
          "3-5 krótkich pojęć lub podumiejętności ćwiczonych w temacie",
        items: { type: "string" },
      },
      questions: {
        type: "array",
        description: "Dokładnie 8 pytań: 3 ABC, 2 fill, 2 open, 1 spot_error",
        items: {
          type: "object",
          properties: {
            type: {
              type: "string",
              enum: ["abc", "fill", "open", "spot_error"],
            },
            text: { type: "string" },
            options: {
              type: ["array", "null"],
              items: { type: "string" },
              description:
                "Lista opcji dla ABC i spot_error. null dla fill i open.",
            },
            correctAnswer: {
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
        properties: {
          short: { type: "string", description: "2-3 zdania, 30s mówienia" },
          expand: { type: "string", description: "60s rozwinięcia" },
          trap: { type: "string", description: "Czego nie mówić" },
        },
        required: ["short", "expand", "trap"],
      },
    },
    required: ["title", "summary", "theory", "learningPoints", "questions", "salon"],
  },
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

  try {
    // Vercel kończy funkcję po 60 s bez słowa, więc przerywamy chwilę wcześniej,
    // żeby przeglądarka dostała powód. Powtórka i tak by się nie zmieściła.
    const response = await getAnthropic().messages.create(
      {
        model: MODEL_GENERATE,
        max_tokens: 16384,
        system: [
          {
            type: "text",
            text: SYSTEM_PROMPT,
            cache_control: { type: "ephemeral" },
          },
        ],
        tools: [SAVE_TOPIC_TOOL],
        tool_choice: { type: "tool", name: "save_topic" },
        messages: [
          {
            role: "user",
            content: `Sekcja: ${vaultName}\n\nNotatki:\n${notes}`,
          },
        ],
      },
      { timeout: 55_000, maxRetries: 0 }
    );

    // Ucięta odpowiedź to temat bez kilku pytań. Lepiej powiedzieć to wprost.
    if (response.stop_reason === "max_tokens") {
      console.error("generate: odpowiedź ucięta na limicie długości");
      return aiFailed("too_long");
    }
    const toolUse = response.content.find((b) => b.type === "tool_use");
    if (toolUse?.type !== "tool_use") {
      console.error("generate: model nie oddał tematu", response.stop_reason);
      return aiFailed("unavailable");
    }
    return NextResponse.json({ suggestion: toolUse.input });
  } catch (err: unknown) {
    return aiErrorResponse(err, "generate");
  }
}
