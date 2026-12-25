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

const SYSTEM_PROMPT = `Oceń odpowiedź użytkowniczki na pytanie. Bądź wymagająca, ale fair.

Skala:
- "correct": odpowiedź zawiera sedno wzorca, własnymi słowami też akceptujemy
- "partial": kierunek dobry, ale czegoś brakuje albo coś dodała źle
- "wrong": minęła się z tematem albo podała nieprawdę

Ton: konkretnie, bez "świetnie!", bez wykrzykników, bez emoji. Po polsku. Max 2 zdania feedbacku.

Odpowiedz WYŁĄCZNIE valid JSON: { "verdict": "correct" | "partial" | "wrong", "feedback": "..." }`;

interface GradeRequest {
  question: string;
  modelAnswer: string;
  userAnswer: string;
}

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  // Haiku, tani; wolany przy ocenie pytan otwartych. Hojny limit dla sesji.
  const limited = checkRateLimit(clientKey(req, auth.uid, "grade"), {
    limit: 30,
    windowSec: 60,
  });
  if (limited) return limited;

  let body: GradeRequest;
  try {
    body = (await req.json()) as GradeRequest;
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }

  const { question, modelAnswer, userAnswer } = body;
  if (!question || !modelAnswer) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const trimmed = (userAnswer ?? "").trim();
  if (trimmed.length === 0) {
    return NextResponse.json({
      verdict: "wrong",
      feedback: "Brak odpowiedzi.",
    });
  }

  try {
    const response = await getAnthropic().messages.create({
      model: MODEL_GRADE,
      max_tokens: 256,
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
          content: `Pytanie: ${question}\nWzorcowa odpowiedź: ${modelAnswer}\nOdpowiedź użytkowniczki: ${trimmed}`,
        },
      ],
    });

    const parsed = jsonOf(textOf(response));
    if (!parsed || !("verdict" in parsed)) {
      console.error("grade: nieczytelna odpowiedź modelu", response.stop_reason);
      return aiFailed("unavailable");
    }
    return NextResponse.json({ verdict: parsed.verdict, feedback: parsed.feedback });
  } catch (err: unknown) {
    return aiErrorResponse(err, "grade");
  }
}
