/** Klient Claude dla route'ów w app/api. Tylko po stronie serwera. */

import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import type { AiErrorCode } from "./ai-error";

/** Układa temat z notatek. */
export const MODEL_GENERATE = "claude-sonnet-5-6";
/** Ocenia odpowiedzi, tłumaczy błędy, pisze uwagi i niedzielny list. */
export const MODEL_GRADE = "claude-haiku-5-5";

class MissingKey extends Error {}

let client: Anthropic | null = null;

export function getAnthropic(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new MissingKey("Brak ANTHROPIC_API_KEY w zmiennych środowiska");
    // Przeglądarka czeka na krótką ocenę 20 s, więc dłuższe próby nikomu nie służą.
    client = new Anthropic({ apiKey, timeout: 18_000, maxRetries: 1 });
  }
  return client;
}

/** Kilka zdań od tańszego modelu. null, gdy nie ma czego pokazać. */
export async function askBriefly(
  route: string,
  system: string,
  user: string
): Promise<string | null> {
  const message = await getAnthropic().messages.create({
    model: MODEL_GRADE,
    // Ten model myśli przed odpowiedzią, a limit obejmuje też myślenie. Stąd taki
    // zapas na kilka zdań.
    max_tokens: 2048,
    output_config: { effort: "low" },
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: user }],
  });
  // Odmowa i ucięta odpowiedź też przychodzą ze statusem 200.
  if (message.stop_reason !== "end_turn") {
    console.error(`${route}: model nie dokończył odpowiedzi`, message.stop_reason);
    return null;
  }
  return textOf(message);
}

function classify(err: unknown): { status: number; code: AiErrorCode } {
  if (err instanceof MissingKey) return { status: 503, code: "config" };
  if (err instanceof Anthropic.APIConnectionTimeoutError) return { status: 504, code: "timeout" };
  if (err instanceof Anthropic.APIError) {
    if (err.status === 402) return { status: 503, code: "credits" };
    if (err.status === 401 || err.status === 403) return { status: 503, code: "config" };
    if (err.status === 429) return { status: 429, code: "limit" };
    if (err.status === 504) return { status: 504, code: "timeout" };
  }
  return { status: 502, code: "unavailable" };
}

/** Powód niepowodzenia dla przeglądarki. Szczegóły zostają w logach serwera. */
export function aiErrorOf(err: unknown, route: string): { status: number; code: AiErrorCode } {
  console.error(`${route}: wywołanie Claude nie powiodło się`, err);
  return classify(err);
}

export function aiErrorResponse(err: unknown, route: string): NextResponse {
  const { status, code } = aiErrorOf(err, route);
  return aiFailed(code, status);
}

export function aiFailed(code: AiErrorCode, status = 502): NextResponse {
  return NextResponse.json({ code }, { status });
}

/** Tekst odpowiedzi: ostatni taki blok, bo przed nim bywa myślenie. */
export function textOf(message: { content: readonly { type: string }[] }): string | null {
  const texts = message.content.filter(
    (b): b is { type: "text"; text: string } => b.type === "text"
  );
  return texts.at(-1)?.text.trim() || null;
}

/** JSON z odpowiedzi modelu, także owinięty w blok kodu albo w zdanie obok. */
export function jsonOf(text: string | null): Record<string, unknown> | null {
  if (!text) return null;
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from === -1 || to < from) return null;
  try {
    return JSON.parse(text.slice(from, to + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
