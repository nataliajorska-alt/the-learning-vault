"use client";

/** Wywołania „Bibliotekarza" (oceny i uwagi od AI) z przeglądarki. Każde ma
 *  limit czasu i mówi, dlaczego się nie udało. Decyzję, co wtedy, podejmuje ekran. */

import type { AiErrorCode } from "./ai-error";
import { getFirebase } from "./firebase";
import type { Verdict } from "./spaced-repetition";
import { draftFromSuggestion, type TopicDraft } from "./topic-draft";

export type AiFailure = AiErrorCode | "offline" | "denied" | "aborted";

export type AiResult<T> = { ok: true; data: T } | { ok: false; reason: AiFailure };

const TIMEOUT_MS = 20_000;
/** Ułożenie całego tematu to najdłuższe wywołanie: serwer ma na nie dwie minuty. */
const GENERATE_TIMEOUT_MS = 125_000;

const CODES: readonly AiErrorCode[] = [
  "config", "credits", "limit", "timeout", "too_long", "refused", "unavailable",
];

/** Powód z treści odpowiedzi. null, gdy treść nic nie mówi o niepowodzeniu. */
function codeIn(body: unknown): AiErrorCode | null {
  const code = (body as { code?: AiErrorCode } | null)?.code;
  return code && CODES.includes(code) ? code : null;
}

/** Powód z treści, a gdy jej nie ma (np. odpowiedź przerwała sama platforma), ze statusu. */
async function failureOf(res: Response): Promise<AiFailure> {
  const code = codeIn(await res.json().catch(() => null));
  if (code) return code;
  if (res.status === 429) return "limit";
  if (res.status === 401 || res.status === 403) return "denied";
  if (res.status === 504) return "timeout";
  return "unavailable";
}

async function post<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
  timeoutMs: number = TIMEOUT_MS
): Promise<AiResult<T>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, reason: "offline" };
  }
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  const cancel = () => timeout.abort();
  signal?.addEventListener("abort", cancel);
  try {
    const token = await getFirebase().auth.currentUser?.getIdToken();
    if (!token) return { ok: false, reason: "denied" };
    const res = await fetch(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: timeout.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as T;
      // Długa odpowiedź zaczyna się, zanim wiadomo, czy się uda (lib/slow-json.ts).
      const code = codeIn(data);
      if (!code) return { ok: true, data };
      console.warn(`${path}: ${code}`);
      return { ok: false, reason: code };
    }
    const reason = await failureOf(res);
    console.warn(`${path}: HTTP ${res.status} (${reason})`);
    return { ok: false, reason };
  } catch (e) {
    if (signal?.aborted) return { ok: false, reason: "aborted" };
    console.warn(`${path} nie odpowiedziało`, e);
    return { ok: false, reason: timeout.signal.aborted ? "timeout" : "unavailable" };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

export interface Grade {
  verdict: Verdict;
  feedback: string | null;
}

/** Ocena odpowiedzi na pytanie otwarte. */
export async function gradeOpenAnswer(
  input: { question: string; modelAnswer: string; userAnswer: string },
  signal?: AbortSignal
): Promise<AiResult<Grade>> {
  const res = await post<{ verdict?: string; feedback?: string }>(
    "/api/grade",
    input,
    signal
  );
  if (!res.ok) return res;
  const { verdict, feedback } = res.data;
  // Nieznany werdykt to usterka oceny, nie błąd odpowiadającej osoby.
  if (verdict !== "correct" && verdict !== "partial" && verdict !== "wrong") {
    return { ok: false, reason: "unavailable" };
  }
  return { ok: true, data: { verdict, feedback: feedback?.trim() || null } };
}

/** Dwuzdaniowa uwaga do konkretnej błędnej odpowiedzi. */
export async function explainWrongAnswer(
  input: {
    question: string;
    questionType: string;
    modelAnswer: string;
    userAnswer: string;
    explanation: string;
    skill?: string;
  },
  signal?: AbortSignal
): Promise<string | null> {
  const res = await post<{ feedback?: string }>("/api/wrong-note", input, signal);
  return res.ok ? res.data.feedback?.trim() || null : null;
}

/** Uwagi do własnej wersji wypowiedzi w Salonie. */
export async function reviewSalonAttempt(
  input: {
    topic: string;
    reference: { short: string; expand: string; trap: string };
    attempt: string;
  },
  signal?: AbortSignal
): Promise<AiResult<string>> {
  const res = await post<{ feedback?: string }>("/api/salon-feedback", input, signal);
  if (!res.ok) return res;
  const feedback = res.data.feedback?.trim();
  return feedback ? { ok: true, data: feedback } : { ok: false, reason: "unavailable" };
}

/** Jedno zdanie o tym, czemu ocenia człowiek, a nie AI. */
export function aiFailureText(reason: AiFailure): string {
  switch (reason) {
    case "offline":
      return "Nie ma internetu, więc tym razem oceniasz samodzielnie.";
    case "limit":
      return "Za dużo ocen w krótkim czasie. Tę odpowiedź oceń samodzielnie.";
    case "denied":
      return "Serwer nie rozpoznał konta, więc tę odpowiedź oceń samodzielnie.";
    case "credits":
      return "Skończyły się środki na AI, więc tym razem oceniasz samodzielnie.";
    default:
      return "Ocena AI nie odpowiada, więc tym razem oceniasz samodzielnie.";
  }
}

export interface WeekNumbers {
  sessions: number;
  minutes: number;
  accuracy: string | null;
  errata: number;
  mastered: number;
  streak: number;
}

/** Niedzielny list o minionym tygodniu; null, gdy się nie udało. */
export async function writeWeeklyLetter(
  input: WeekNumbers,
  signal?: AbortSignal
): Promise<string | null> {
  const res = await post<{ letter?: string }>("/api/weekly-letter", input, signal);
  return res.ok ? res.data.letter?.trim() || null : null;
}

/** Temat ułożony z notatek: szkic do przeczytania i poprawienia, nic nie zapisuje. */
export async function generateTopic(
  input: { notes: string; vaultName: string },
  signal?: AbortSignal
): Promise<AiResult<TopicDraft>> {
  const res = await post<{ suggestion?: unknown }>(
    "/api/generate",
    input,
    signal,
    GENERATE_TIMEOUT_MS
  );
  if (!res.ok) return res;
  const draft = draftFromSuggestion(res.data.suggestion);
  return draft ? { ok: true, data: draft } : { ok: false, reason: "unavailable" };
}

/** Co się stało z układaniem tematu i co można zrobić. Notatki zawsze zostają. */
export function generateFailureText(reason: AiFailure): string {
  switch (reason) {
    case "offline":
      return "Nie ma internetu. Notatki zostają tutaj, spróbuj, gdy wróci połączenie.";
    case "limit":
      return "Za dużo prób w krótkim czasie. Odczekaj minutę i spróbuj ponownie.";
    case "denied":
      return "Serwer nie rozpoznał konta. Wyloguj się, zaloguj ponownie i spróbuj jeszcze raz.";
    case "timeout":
      return "AI nie zdążyło w dwie minuty. Skróć notatki o połowę albo podziel je na dwa tematy.";
    case "too_long":
      return "Z tych notatek wyszedł za długi temat. Podziel je na dwie części.";
    case "refused":
      return "Filtr bezpieczeństwa AI zatrzymał te notatki. Usuń fragment, który mógł go zaniepokoić, albo dodaj temat od zera.";
    case "credits":
      return "Na koncie Anthropic skończyły się środki. Doładuj je w konsoli Anthropic, a na razie dodaj gotową lekcję albo temat od zera.";
    case "config":
      return "Serwer nie ma działającego klucza do AI. Sprawdź ANTHROPIC_API_KEY w ustawieniach projektu na Vercelu.";
    default:
      return "AI nie odpowiedziało. Notatki zostają tutaj, spróbuj za chwilę. Jeśli to się powtarza, sprawdź klucz i środki w konsoli Anthropic.";
  }
}
