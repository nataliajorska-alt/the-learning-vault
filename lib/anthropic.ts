/** Klient Claude dla route'ów w app/api. Tylko po stronie serwera. */

import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import type { AiErrorCode } from "./ai-error";

export const MODEL_GENERATE = "claude-opus-4-8";
export const MODEL_GRADE = "claude-haiku-4-5";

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

/** Odpowiedź na nieudane wywołanie. Szczegóły zostają w logach serwera,
 *  przeglądarka dostaje kod, z którego ekran układa zdanie. */
export function aiErrorResponse(err: unknown, route: string): NextResponse {
  console.error(`${route}: wywołanie Claude nie powiodło się`, err);
  const { status, code } = classify(err);
  return NextResponse.json({ code }, { status });
}

export function aiFailed(code: AiErrorCode, status = 502): NextResponse {
  return NextResponse.json({ code }, { status });
}

export function textOf(message: Anthropic.Message): string | null {
  const block = message.content.find((b) => b.type === "text");
  return block?.type === "text" ? block.text.trim() || null : null;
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
