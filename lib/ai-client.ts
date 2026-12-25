"use client";

/** Wywołania „Bibliotekarza" (oceny i uwagi od AI) z przeglądarki. Każde ma
 *  limit czasu i mówi, dlaczego się nie udało. Decyzję, co wtedy, podejmuje ekran. */

import { getFirebase } from "./firebase";
import type { Verdict } from "./spaced-repetition";

export type AiFailure = "offline" | "limit" | "denied" | "unavailable" | "aborted";

export type AiResult<T> = { ok: true; data: T } | { ok: false; reason: AiFailure };

const TIMEOUT_MS = 20_000;

async function post<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal
): Promise<AiResult<T>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, reason: "offline" };
  }
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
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
    if (res.ok) return { ok: true, data: (await res.json()) as T };
    console.warn(`${path}: HTTP ${res.status}`);
    if (res.status === 429) return { ok: false, reason: "limit" };
    if (res.status === 401 || res.status === 403) return { ok: false, reason: "denied" };
    return { ok: false, reason: "unavailable" };
  } catch (e) {
    if (signal?.aborted) return { ok: false, reason: "aborted" };
    console.warn(`${path} nie odpowiedziało`, e);
    return { ok: false, reason: "unavailable" };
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

/** Jedno zdanie o tym, czemu ocenia człowiek, a nie AI. */
export function aiFailureText(reason: AiFailure): string {
  switch (reason) {
    case "offline":
      return "Nie ma internetu, więc tym razem oceniasz samodzielnie.";
    case "limit":
      return "Za dużo ocen w krótkim czasie. Tę odpowiedź oceń samodzielnie.";
    case "denied":
      return "Serwer nie rozpoznał konta, więc tę odpowiedź oceń samodzielnie.";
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
