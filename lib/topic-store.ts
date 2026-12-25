"use client";

/** Zapis treści: tematy, pytania, zdania do Salonu i sekcje. Każda operacja to
 *  jedna paczka, więc przerwany zapis nie zostawia tematu bez pytań. */

import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { correctAnswerText } from "./question-format";
import { toPayload, toQuestionPayload, type TopicDraft, type TopicPayload } from "./topic-draft";
import type { Question, SalonPhrase, Topic, Vault, VaultError } from "./types";

export type SaveResult = "saved" | "queued";

/** Czeka na potwierdzenie serwera, ale nie w nieskończoność: bez sieci paczka
 *  jest już bezpieczna na urządzeniu i wyśle się sama. Odmowa rzuca błąd. */
export async function settle(saved: Promise<void>, ms = 8000): Promise<SaveResult> {
  const late = new Promise<SaveResult>((ok) => {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    setTimeout(() => ok("queued"), offline ? 0 : ms);
  });
  const done = saved.then(() => "saved" as const);
  done.catch((e) => console.error("Zapis odrzucony", e));
  return Promise.race([done, late]);
}

/** Dane sekcji, która powstaje razem ze swoim pierwszym tematem. */
export type NewVault = Pick<Vault, "slug" | "name" | "icon" | "level" | "color" | "order">;

/** Zapisuje nowy temat, a jeśli trzeba, także jego sekcję. */
export function createTopic(opts: {
  userId: string;
  /** id istniejącej sekcji albo dane nowej */
  vault: string | NewVault;
  payload: TopicPayload;
  /** z którego szablonu pochodzi temat; po tym poznajemy, że jest już dodany */
  presetSlug?: string;
}): { topicId: string; vaultId: string; saved: Promise<void> } {
  const { db } = getFirebase();
  const { userId, payload, presetSlug } = opts;
  const now = new Date();
  const batch = writeBatch(db);

  let vaultId: string;
  if (typeof opts.vault === "string") {
    vaultId = opts.vault;
  } else {
    // Stały identyfikator: dwa szybkie kliknięcia nie założą dwóch sekcji.
    vaultId = `${userId}_${opts.vault.slug}`;
    batch.set(doc(db, "vaults", vaultId), { userId, ...opts.vault, createdAt: now });
  }

  const topicRef = doc(collection(db, "topics"));
  const concepts = payload.learningPoints ?? [];
  batch.set(topicRef, {
    userId,
    vaultId,
    title: payload.title,
    summary: payload.summary,
    theory: payload.theory,
    status: "fresh",
    interval: 0,
    ease: 2.5,
    nextReview: now,
    correctStreak: 0,
    totalAttempts: 0,
    totalCorrect: 0,
    lastShownInSalon: null,
    createdAt: now,
    updatedAt: now,
    ...(presetSlug ? { presetSlug } : {}),
    ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
    ...(payload.imageCaption ? { imageCaption: payload.imageCaption } : {}),
    ...(concepts.length > 0 ? { learningPoints: concepts } : {}),
  });
  payload.questions.forEach((q, i) => {
    batch.set(doc(collection(db, "questions")), {
      userId,
      topicId: topicRef.id,
      type: q.type,
      text: q.text,
      options: q.options ?? null,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      order: i + 1,
      createdAt: now,
      ...(q.skill ? { skill: q.skill } : {}),
    });
  });
  if (payload.salon?.short.trim()) {
    batch.set(doc(collection(db, "salon_phrases")), {
      userId,
      topicId: topicRef.id,
      ...payload.salon,
    });
  }
  return { topicId: topicRef.id, vaultId, saved: batch.commit() };
}

/** Zapisuje zmiany w temacie. Zwraca identyfikatory świeżo dodanych pytań (wg
 *  klucza szkicu), żeby kolejny zapis nie dodał ich drugi raz. */
export function saveTopic(opts: {
  userId: string;
  topicId: string;
  draft: TopicDraft;
  phrase: SalonPhrase | null;
  /** aktywne wpisy Erraty; dostają poprawioną odpowiedź razem z pytaniem */
  errata: readonly VaultError[];
}): { newIds: Map<string, string>; phraseId: string | null; saved: Promise<void> } {
  const { db } = getFirebase();
  const { userId, topicId, draft, phrase, errata } = opts;
  const now = new Date();
  const batch = writeBatch(db);
  const payload = toPayload(draft);

  batch.update(doc(db, "topics", topicId), {
    title: payload.title,
    summary: payload.summary,
    theory: payload.theory,
    learningPoints: payload.learningPoints ?? [],
    // pusty tekst usuwa ilustrację
    imageUrl: payload.imageUrl ?? "",
    imageCaption: payload.imageCaption ?? "",
    updatedAt: now,
  });

  const newIds = new Map<string, string>();
  let order = 0;
  for (const q of draft.questions) {
    const entries = q.id ? errata.filter((e) => e.questionId === q.id) : [];
    if (q.removed) {
      if (q.id) batch.delete(doc(db, "questions", q.id));
      entries.forEach((e) => batch.delete(doc(db, "errors", e.id)));
      continue;
    }
    order += 1;
    const data = { ...toQuestionPayload(q), order };
    if (!q.id) {
      const ref = doc(collection(db, "questions"));
      newIds.set(q.key, ref.id);
      batch.set(ref, { userId, topicId, ...data, createdAt: now });
      continue;
    }
    batch.update(doc(db, "questions", q.id), data);
    // Wpis w Erracie trzyma kopię odpowiedzi. Bez tego poprawiony błąd
    // w pytaniu dalej straszyłby starą wersją.
    const fixed = { correctVersion: correctAnswerText(data as Question), context: data.explanation };
    for (const e of entries) {
      if (e.correctVersion !== fixed.correctVersion || e.context !== fixed.context) {
        batch.update(doc(db, "errors", e.id), fixed);
      }
    }
  }

  let phraseId = phrase?.id ?? null;
  if (payload.salon) {
    const ref = phraseId ? doc(db, "salon_phrases", phraseId) : doc(collection(db, "salon_phrases"));
    phraseId = ref.id;
    batch.set(ref, { userId, topicId, ...payload.salon });
  } else if (phraseId) {
    batch.delete(doc(db, "salon_phrases", phraseId));
    phraseId = null;
  }
  return { newIds, phraseId, saved: batch.commit() };
}

/** Usuwa temat razem z pytaniami, zdaniami do Salonu i wpisami Erraty.
 *  Odpowiedzi z sesji zostają, bo są historią nauki. */
export async function removeTopic(userId: string, topicId: Topic["id"]): Promise<SaveResult> {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  const related = await Promise.all(
    ["questions", "salon_phrases", "errors"].map((name) =>
      getDocs(
        query(
          collection(db, name),
          where("userId", "==", userId),
          where("topicId", "==", topicId)
        )
      )
    )
  );
  related.forEach((snap) => snap.forEach((d) => batch.delete(d.ref)));
  batch.delete(doc(db, "topics", topicId));
  return settle(batch.commit());
}
