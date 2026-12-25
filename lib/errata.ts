/** Co dzieje się z wpisem w Erracie po odpowiedzi. Czysta decyzja, bez Firestore. */

import { rehabError } from "./streak";
import { erratumWrongText } from "./question-format";
import { toMillis } from "./queue";
import type { Question, VaultError } from "./types";
import type { Verdict } from "./spaced-repetition";

export type ErrataEffect =
  | { kind: "none" }
  | { kind: "created" }
  | { kind: "reinforced"; timesWrong: number }
  | { kind: "progress"; correctStreak: number }
  | { kind: "rehabilitated" };

export type ErrataEntry = Pick<
  VaultError,
  "timesWrong" | "correctStreak" | "status" | "wrongVersion"
> &
  Partial<Pick<VaultError, "lastAskedAt">>;

export interface ErrataDecision {
  effect: ErrataEffect;
  /** pola wpisu do zapisania; null = wpis zostaje, jaki był */
  patch: Omit<ErrataEntry, "lastAskedAt"> | null;
}

export function errataAfterAnswer(
  entry: ErrataEntry | null,
  verdict: Verdict,
  /** odpowiedź słowami, nie numer opcji */
  givenText: string,
  now: number = Date.now()
): ErrataDecision {
  if (verdict === "wrong") {
    if (!entry) {
      return {
        effect: { kind: "created" },
        patch: {
          timesWrong: 1,
          correctStreak: 0,
          status: "active",
          wrongVersion: givenText || "(brak)",
        },
      };
    }
    const timesWrong = (entry.timesWrong ?? 0) + 1;
    return {
      effect: { kind: "reinforced", timesWrong },
      patch: {
        timesWrong,
        correctStreak: 0,
        status: "active",
        wrongVersion: givenText || entry.wrongVersion,
      },
    };
  }

  // Wpis już na półce honorowej (albo nigdy nie istniał) nie potrzebuje niczego.
  // Druga dobra odpowiedź tego samego dnia też nic nie dodaje.
  if (!entry || entry.status === "rehabilitated" || restsToday(entry, now)) {
    return { effect: { kind: "none" }, patch: null };
  }

  const next = rehabError({ correctStreak: entry.correctStreak ?? 0 }, verdict);
  if (!next) return { effect: { kind: "none" }, patch: null };
  return {
    effect:
      next.status === "rehabilitated"
        ? { kind: "rehabilitated" }
        : { kind: "progress", correctStreak: next.correctStreak },
    patch: {
      timesWrong: entry.timesWrong ?? 1,
      wrongVersion: entry.wrongVersion,
      correctStreak: next.correctStreak,
      status: next.status,
    },
  };
}

// --- powtórka Erraty ---------------------------------------------------------

export const ERRATA_QUIZ_SIZE = 10;

function sameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/** Wpis, na który dziś już padła dobra odpowiedź, ma wolne do jutra. Trzy dobre
 *  z rzędu mają znaczyć „pamiętam po kilku dniach", nie „trzy razy w kwadrans". */
export function restsToday(
  e: Pick<ErrataEntry, "correctStreak" | "lastAskedAt">,
  now = Date.now()
): boolean {
  const asked = toMillis(e.lastAskedAt);
  return (e.correctStreak ?? 0) > 0 && asked > 0 && sameDay(asked, now);
}

/** Wpisy na jedną powtórkę: najdawniej pytane, a wśród nich najczęściej mylone. */
export function pickErrata(
  errors: readonly VaultError[],
  opts: { now?: number; max?: number; includeResting?: boolean } = {}
): VaultError[] {
  const { now = Date.now(), max = ERRATA_QUIZ_SIZE, includeResting = false } = opts;
  const day = (e: VaultError) => {
    const ms = toMillis(e.lastAskedAt);
    return ms ? new Date(ms).setHours(0, 0, 0, 0) : 0;
  };
  return errors
    .filter((e) => e.status === "active" && (includeResting || !restsToday(e, now)))
    .sort(
      (a, b) =>
        day(a) - day(b) ||
        (b.timesWrong ?? 0) - (a.timesWrong ?? 0) ||
        toMillis(a.lastWrongAt) - toMillis(b.lastWrongAt)
    )
    .slice(0, max);
}

/** Wpis bez pytania w bazie (startowy albo po usuniętym pytaniu) zamienia
 *  w zadanie „popraw to". Zwraca null, gdy nie wiadomo, co poprawiać. */
export function questionFromErratum(e: VaultError): Question | null {
  const wrong = erratumWrongText(e);
  if (!wrong) return null;
  const answer = e.correctVersion.trim();
  // Krótkie wyrażenie da się sprawdzić co do litery, zdanie z „=" już nie.
  const typed = answer.split(/\s+/).length <= 8 && !/[=;:—]/.test(answer);
  return {
    id: `erratum:${e.id}`,
    topicId: e.topicId ?? "",
    userId: e.userId,
    type: typed ? "fill" : "open",
    text: `Popraw: „${wrong}”`,
    options: null,
    correctAnswer: answer,
    explanation: e.context,
    order: 0,
    createdAt: new Date(0),
  };
}

/** Zdanie o tym, co odpowiedź zmieniła we wpisie. */
export function errataEffectText(effect: ErrataEffect): string | null {
  switch (effect.kind) {
    case "rehabilitated":
      return "Trzecia dobra z rzędu. To pytanie schodzi z Erraty.";
    case "progress":
      return effect.correctStreak === 1
        ? "Pierwsza dobra z rzędu. Po trzeciej pytanie zejdzie z Erraty."
        : "Druga dobra z rzędu. Jeszcze jedna i pytanie zejdzie z Erraty.";
    case "reinforced":
      return "Licznik dobrych odpowiedzi rusza od zera.";
    case "created":
      return "Pytanie trafi do Erraty i wróci w powtórce.";
    default:
      return null;
  }
}
