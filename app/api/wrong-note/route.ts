import { NextResponse } from "next/server";
import {
  aiErrorResponse,
  aiFailed,
  getAnthropic,
  jsonOf,
  MODEL_GRADE,
  textOf,
} from "@/lib/anthropic";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 30;

const SYSTEM_PROMPT = `Wyjaśnij Natalii, dlaczego jej odpowiedź była błędna. To ma być mikro-korekta w aplikacji do nauki, nie wykład.

Zasady:
- po polsku
- max 2 zdania
- konkretnie: nazwij pułapkę albo brakujący element
- bez "świetnie", bez wykrzykników, bez emoji
- ton elegancki, wymagający, ale spokojny

Odpowiedz WYŁĄCZNIE valid JSON: { "feedback": "..." }`;

interface WrongNoteRequest {
  question: string;
  questionType: string;
  modelAnswer: string;
  userAnswer: string;
  explanation: string;
  skill?: string;
}

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(clientKey(req, auth.uid, "wrong-note"), {
    limit: 30,
    windowSec: 60,
  });
  if (limited) return limited;

  let body: WrongNoteRequest;
  try {
    body = (await req.json()) as WrongNoteRequest;
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }

  if (!body.question || !body.modelAnswer || !body.explanation) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  try {
    const response = await getAnthropic().messages.create({
      model: MODEL_GRADE,
      max_tokens: 220,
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
          content:
            `Pytanie: ${body.question}\n` +
            `Typ: ${body.questionType}\n` +
            `Skill: ${body.skill ?? "brak"}\n` +
            `Poprawna odpowiedź: ${body.modelAnswer}\n` +
            `Odpowiedź Natalii: ${(body.userAnswer ?? "").trim() || "(brak)"}\n` +
            `Wyjaśnienie w bazie: ${body.explanation}`,
        },
      ],
    });

    const feedback = String(jsonOf(textOf(response))?.feedback ?? "").trim();
    if (!feedback) {
      console.error("wrong-note: nieczytelna odpowiedź modelu", response.stop_reason);
      return aiFailed("unavailable");
    }
    return NextResponse.json({ feedback });
  } catch (err: unknown) {
    return aiErrorResponse(err, "wrong-note");
  }
}
