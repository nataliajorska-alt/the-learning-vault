"use client";

/** Odczyt pytań z konta i zapis poprawek z biblioteki. Zmienia tylko pytania i wpisy
 *  Erraty, więc terminy, wyniki i historia zostają nietknięte. */

import {
  collection,
  deleteField,
  doc,
  getDocsFromServer,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { versionOf, type LessonChange } from "./lesson-update";
import { settle, type SaveResult } from "./topic-store";
import type { Question, VaultError } from "./types";

/** Firestore przyjmuje 500 zmian w jednej paczce. */
const BATCH = 450;

/** Prosto z serwera: pamięć urządzenia może mieć tylko część pytań. */
export async function loadLessonCopies(
  uid: string
): Promise<{ questions: Question[]; errata: VaultError[] }> {
  const { db } = getFirebase();
  const mine = async (name: string) => {
    const snap = await getDocsFromServer(query(collection(db, name), where("userId", "==", uid)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  };
  const [questions, errata] = await Promise.all([mine("questions"), mine("errors")]);
  return { questions: questions as Question[], errata: errata as VaultError[] };
}

/** Zapisuje nową wersję, a starą odkłada w pytaniu, żeby dało się do niej wrócić. */
export function applyChanges(changes: readonly LessonChange[]): Promise<SaveResult> {
  return write(changes, (c) => versionOf(c.question));
}

export function undoChanges(changes: readonly LessonChange[]): Promise<SaveResult> {
  return write(changes, () => deleteField());
}

async function write(
  changes: readonly LessonChange[],
  previous: (c: LessonChange) => unknown
): Promise<SaveResult> {
  const { db } = getFirebase();
  let result: SaveResult = "saved";
  let batch = writeBatch(db);
  let size = 0;
  const send = async () => {
    if ((await settle(batch.commit())) === "queued") result = "queued";
    batch = writeBatch(db);
    size = 0;
  };
  for (const c of changes) {
    // Pytanie i jego wpisy w Erracie idą razem, żeby przerwany zapis ich nie rozjechał.
    const cost = 1 + c.errata.length;
    if (size + cost > BATCH) await send();
    batch.update(doc(db, "questions", c.question.id), { ...c.next, previous: previous(c) });
    c.errata.forEach(({ id, change }) => batch.update(doc(db, "errors", id), change));
    size += cost;
  }
  if (size > 0) await send();
  return result;
}
