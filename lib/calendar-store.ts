"use client";

/** Odczyt pełnej historii i zapis przeliczonych terminów. */

import {
  collection,
  doc,
  getDocsFromServer,
  query,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { toMillis } from "./queue";
import type { PastAnswer, Reschedule } from "./reschedule";
import type { Verdict } from "./spaced-repetition";
import type { Topic } from "./types";

/** Firestore przyjmuje 500 zmian w jednej paczce. */
const BATCH = 450;

export interface History {
  answers: PastAnswer[];
  /** powtórki Erraty: nie przesuwają terminów */
  errataSessions: Set<string>;
}

/** Cała historia odpowiedzi, prosto z serwera: przeliczenie na podstawie tego,
 *  co akurat pamięta przeglądarka, skróciłoby odstępy bez powodu. */
export async function loadHistory(uid: string): Promise<History> {
  const { db } = getFirebase();
  const mine = (name: string) => query(collection(db, name), where("userId", "==", uid));
  const [attempts, sessions] = await Promise.all([
    getDocsFromServer(mine("attempts")),
    getDocsFromServer(mine("sessions")),
  ]);
  return {
    answers: attempts.docs.map((d) => {
      const a = d.data();
      const verdict: Verdict = a.verdict ?? (a.isCorrect ? "correct" : "wrong");
      return {
        topicId: a.topicId,
        sessionId: a.sessionId ?? null,
        verdict,
        at: toMillis(a.createdAt),
      };
    }),
    errataSessions: new Set(
      sessions.docs.filter((d) => d.data().mode === "errors").map((d) => d.id)
    ),
  };
}

type Schedule = Pick<
  Topic,
  "interval" | "ease" | "correctStreak" | "nextReview" | "status" | "lastStudiedAt"
>;

const FIELDS = ["interval", "ease", "correctStreak", "nextReview", "status"] as const;

async function writeSchedules(
  uid: string,
  rows: readonly { id: string; schedule: Partial<Schedule> }[],
  checked: Date | null
): Promise<void> {
  const { db } = getFirebase();
  const now = new Date();
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = writeBatch(db);
    for (const { id, schedule } of rows.slice(i, i + BATCH)) {
      batch.update(doc(db, "topics", id), { ...schedule, updatedAt: now });
    }
    await batch.commit();
  }
  await markCalendarChecked(uid, checked);
}

export function applyReschedule(uid: string, rows: readonly Reschedule[]): Promise<void> {
  return writeSchedules(
    uid,
    rows.map((r) => ({ id: r.topic.id, schedule: r.after })),
    new Date()
  );
}

/** Przywraca terminy sprzed przeliczenia. */
export function undoReschedule(uid: string, rows: readonly Reschedule[]): Promise<void> {
  return writeSchedules(
    uid,
    rows.map(({ topic }) => ({
      id: topic.id,
      schedule: {
        ...Object.fromEntries(FIELDS.map((f) => [f, topic[f]])),
        lastStudiedAt: topic.lastStudiedAt ?? null,
      },
    })),
    null
  );
}

/** Data sprawdzenia: po niej „Dziś" już o to nie pyta. */
export async function markCalendarChecked(uid: string, at: Date | null): Promise<void> {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid), { calendarCheckedAt: at }, { merge: true });
  await batch.commit();
}

/** Zrzut wszystkiego, co należy do konta, razem z historią nauki. Tylko z serwera:
 *  kopia zrobiona bez sieci wyglądałaby na pełną, a byłaby dziurawa. */
export async function exportEverything(uid: string): Promise<{
  json: string;
  topics: number;
  questions: number;
}> {
  const { db } = getFirebase();
  const names = [
    "vaults",
    "topics",
    "questions",
    "salon_phrases",
    "errors",
    "sessions",
    "attempts",
  ] as const;
  const snaps = await Promise.all(
    names.map((name) =>
      getDocsFromServer(query(collection(db, name), where("userId", "==", uid)))
    )
  );
  const readable = (value: unknown) =>
    value instanceof Timestamp ? value.toDate().toISOString() : value;
  const data = Object.fromEntries(
    names.map((name, i) => [
      name,
      snaps[i]!.docs.map((d) => ({
        id: d.id,
        ...Object.fromEntries(Object.entries(d.data()).map(([k, v]) => [k, readable(v)])),
      })),
    ])
  ) as Record<(typeof names)[number], unknown[]>;
  return {
    json: JSON.stringify(
      { app: "the-learning-vault", exportedAt: new Date().toISOString(), ...data },
      null,
      2
    ),
    topics: data.topics.length,
    questions: data.questions.length,
  };
}
