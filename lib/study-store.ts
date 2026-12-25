"use client";

/** Zapis i odczyt dla sesji nauki. Każdy zapis to jedna paczka (writeBatch),
 *  a nie transakcja: transakcje wymagają serwera i bez zasięgu po prostu
 *  odpadają, paczka czeka w kolejce i dośle się sama. Nic tutaj nie zatrzymuje
 *  interfejsu, wywołujący dostaje obietnicę tylko po to, żeby móc zgłosić błąd. */

import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  increment,
  query,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QuerySnapshot,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { computeStreakUpdateWithGrace } from "./streak";
import { isTopicOnDevice, markTopicOnDevice } from "./device-cache";
import { errataAfterAnswer, type ErrataEffect } from "./errata";
import { correctAnswerText, givenAnswerText } from "./question-format";
import {
  countsAsCorrect,
  type SessionAnswer,
  type TopicOutcome,
} from "./session-outcome";
import { toMillis } from "./queue";
import type { QuestionHistory } from "./study-plan";
import type { UserDoc } from "./firestore-data";
import type { Question, SessionMode, Topic, VaultError } from "./types";

/** Bez sieci Firestore potrafi czekać kilka sekund, zanim odda dane z pamięci
 *  urządzenia. Gdy przeglądarka już wie, że jest offline, pytamy pamięć wprost. */
async function read(q: Query<DocumentData>): Promise<QuerySnapshot<DocumentData>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return getDocsFromCache(q);
  }
  return getDocs(q);
}

export interface TopicMaterial {
  questions: Question[];
  history: Map<string, QuestionHistory>;
  /** wpisy Erraty tego tematu, aktywne i zrehabilitowane, wg id pytania */
  errata: Map<string, VaultError>;
  /** wynik ostatniej sesji z tym tematem */
  last: { at: number; correct: number; attempted: number } | null;
  /** dane z pamięci urządzenia, która może nie mieć wszystkich pytań tematu */
  partial: boolean;
}

/** Pytania tematu razem z tym, co wiadomo o wcześniejszych odpowiedziach. */
export async function loadTopicMaterial(
  uid: string,
  topicId: string
): Promise<TopicMaterial> {
  const { db } = getFirebase();
  const of = (name: string) =>
    read(
      query(
        collection(db, name),
        where("userId", "==", uid),
        where("topicId", "==", topicId)
      )
    );

  const [questionSnap, attempts, errors] = await Promise.all([
    of("questions"),
    // Historia i Errata tylko podpowiadają dobór pytań. Gdy nie dojdą,
    // sesja ma ruszyć bez nich.
    of("attempts").catch(() => null),
    of("errors").catch(() => null),
  ]);

  const fromCache = questionSnap.metadata.fromCache;
  if (!fromCache) markTopicOnDevice(uid, topicId);

  const questions = questionSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Question)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const history = new Map<string, QuestionHistory>();
  const sessions = new Map<string, { at: number; correct: number; attempted: number }>();
  attempts?.docs.forEach((d) => {
    const a = d.data();
    const id = a.questionId as string;
    const at = toMillis(a.createdAt);
    // pytanie dnia nie należy do żadnej sesji, więc nie udaje „ostatniej"
    const sid = a.sessionId as string | null;
    if (sid) {
      const s = sessions.get(sid) ?? { at: 0, correct: 0, attempted: 0 };
      sessions.set(sid, {
        at: Math.max(s.at, at),
        correct: s.correct + (a.isCorrect === false ? 0 : 1),
        attempted: s.attempted + 1,
      });
    }
    const prev = history.get(id);
    history.set(id, {
      asked: (prev?.asked ?? 0) + 1,
      lastWrong: !prev || at >= prev.lastAt ? a.isCorrect === false : prev.lastWrong,
      lastAt: Math.max(prev?.lastAt ?? 0, at),
    });
  });

  const errata = new Map<string, VaultError>();
  errors?.docs.forEach((d) => {
    const e = { id: d.id, ...d.data() } as VaultError;
    if (!e.questionId) return;
    const prev = errata.get(e.questionId);
    // przy starych duplikatach wygrywa wpis aktywny
    if (!prev || (prev.status !== "active" && e.status === "active")) {
      errata.set(e.questionId, e);
    }
  });

  const last =
    [...sessions.values()].sort((a, b) => b.at - a.at)[0] ?? null;

  return {
    questions,
    history,
    errata,
    last,
    partial: fromCache && !isTopicOnDevice(uid, topicId),
  };
}

export async function loadQuestions(
  uid: string,
  topicId: string
): Promise<Question[]> {
  const { db } = getFirebase();
  const snap = await read(
    query(
      collection(db, "questions"),
      where("userId", "==", uid),
      where("topicId", "==", topicId)
    )
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Question)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function newSessionId(): string {
  const { db } = getFirebase();
  return doc(collection(db, "sessions")).id;
}

export interface SessionHeader {
  id: string;
  userId: string;
  mode: SessionMode;
  /** null, gdy sesja miesza sekcje */
  vaultId: string | null;
  topicIds: string[];
  startedAt: Date;
}

function sessionDoc(
  header: SessionHeader,
  answers: readonly SessionAnswer[],
  /** sekundy z sesją na ekranie, bez przerw na inną kartę czy obiad */
  activeSec: number,
  endedAt: Date | null
): Record<string, unknown> {
  return {
    userId: header.userId,
    mode: header.mode,
    vaultId: header.vaultId,
    topicIds: header.topicIds,
    startedAt: header.startedAt,
    endedAt,
    questionsAttempted: answers.length,
    questionsCorrect: answers.filter((a) => countsAsCorrect(a.verdict)).length,
    duration: Math.max(0, Math.round(activeSec)),
  };
}

/** Zapisuje jedną odpowiedź: próbę, sumy tematu, wpis w Erracie i stan sesji.
 *  Dokument sesji powstaje dopiero tutaj, więc samo otwarcie strony nie
 *  zostawia po sobie pustej sesji w statystykach. */
export function commitAnswer(opts: {
  session: SessionHeader;
  /** wszystkie odpowiedzi sesji razem z tą */
  answers: readonly SessionAnswer[];
  answer: SessionAnswer;
  question: Question;
  vaultName: string;
  entry: VaultError | null;
  activeSec: number;
}): { effect: ErrataEffect; entry: VaultError | null; saved: Promise<void> } {
  const { db } = getFirebase();
  const { session, answers, answer, question, vaultName, entry, activeSec } = opts;
  const batch = writeBatch(db);
  const result = writeAttempt(batch, {
    userId: session.userId,
    sessionId: session.id,
    answer,
    question,
    vaultName,
    entry,
  });

  batch.set(doc(db, "sessions", session.id), sessionDoc(session, answers, activeSec, null), {
    merge: true,
  });

  return { ...result, saved: batch.commit() };
}

/** Pytanie dnia: próba, sumy tematu i Errata, ale bez sesji. Jedna odpowiedź
 *  to za mało, żeby przesuwać termin tematu albo liczyć dzień do passy. */
export function commitSingleAnswer(opts: {
  userId: string;
  answer: SessionAnswer;
  question: Question;
  vaultName: string;
  entry: VaultError | null;
}): { effect: ErrataEffect; saved: Promise<void> } {
  const batch = writeBatch(getFirebase().db);
  const { effect } = writeAttempt(batch, { ...opts, sessionId: null });
  return { effect, saved: batch.commit() };
}

function writeAttempt(
  batch: ReturnType<typeof writeBatch>,
  opts: {
    userId: string;
    sessionId: string | null;
    answer: SessionAnswer;
    question: Question;
    vaultName: string;
    entry: VaultError | null;
  }
): { effect: ErrataEffect; entry: VaultError | null } {
  const { db } = getFirebase();
  const { userId, sessionId, answer, question, vaultName, entry } = opts;
  const now = new Date();

  batch.set(doc(collection(db, "attempts")), {
    userId,
    sessionId,
    questionId: question.id,
    topicId: answer.topicId,
    skill: question.skill || null,
    answer: answer.answer,
    isCorrect: countsAsCorrect(answer.verdict),
    verdict: answer.verdict,
    timeTaken: answer.timeTaken,
    createdAt: now,
  });
  batch.update(doc(db, "topics", answer.topicId), {
    totalAttempts: increment(1),
    totalCorrect: increment(countsAsCorrect(answer.verdict) ? 1 : 0),
    updatedAt: now,
  });
  return writeErratum(batch, {
    userId,
    entry,
    question,
    verdict: answer.verdict,
    answer: answer.answer,
    vaultName,
    now,
  });
}

function writeErratum(
  batch: ReturnType<typeof writeBatch>,
  opts: {
    userId: string;
    entry: VaultError | null;
    question: Question;
    verdict: SessionAnswer["verdict"];
    answer: string;
    vaultName: string;
    now: Date;
  }
): { effect: ErrataEffect; entry: VaultError | null } {
  const { db } = getFirebase();
  const { userId, entry, question, verdict, answer, vaultName, now } = opts;
  const { effect, patch } = errataAfterAnswer(
    entry,
    verdict,
    givenAnswerText(question, answer)
  );
  if (!patch) return { effect, entry };

  if (entry) {
    const change = {
      ...patch,
      lastAskedAt: now,
      ...(verdict === "wrong" ? { lastWrongAt: now } : {}),
    };
    batch.update(doc(db, "errors", entry.id), change);
    return { effect, entry: { ...entry, ...change } };
  }

  // Stały identyfikator: dwie karty otwarte naraz nie założą dwóch wpisów
  // o tym samym pytaniu.
  const created: Omit<VaultError, "id"> = {
    userId,
    topicId: question.topicId,
    questionId: question.id,
    vaultName,
    correctVersion: correctAnswerText(question),
    context: question.explanation ?? "",
    lastWrongAt: now,
    lastAskedAt: now,
    ...patch,
  };
  const id = `${userId}_${question.id}`;
  batch.set(doc(db, "errors", id), created);
  return { effect, entry: { id, ...created } };
}

/** Domyka sesję: jeden nowy termin na temat, podsumowanie i passa. */
export function commitSessionEnd(opts: {
  session: SessionHeader;
  answers: readonly SessionAnswer[];
  outcomes: readonly TopicOutcome[];
  userDoc: UserDoc | null;
  activeSec: number;
  now: Date;
}): Promise<void> {
  const { db } = getFirebase();
  const { session, answers, outcomes, userDoc, activeSec, now } = opts;
  const batch = writeBatch(db);

  for (const o of outcomes) {
    batch.update(doc(db, "topics", o.topic.id), {
      ...o.after,
      lastStudiedAt: now,
      updatedAt: now,
    });
  }
  batch.set(doc(db, "sessions", session.id), sessionDoc(session, answers, activeSec, now), {
    merge: true,
  });
  if (userDoc) {
    batch.update(doc(db, "users", session.userId), streakPatch(userDoc, now));
  }
  return batch.commit();
}

/** Passa liczy się od ostatniego dnia nauki. `lastActiveAt` zmienia się przy
 *  każdym wejściu, więc służy tylko kontom sprzed pola `lastStudyAt`. */
function streakPatch(userDoc: UserDoc, now: Date): Record<string, unknown> {
  const lastStudy = new Date(toMillis(userDoc.lastStudyAt ?? userDoc.lastActiveAt));
  const { alreadyToday, newStreak, graceUsed } = computeStreakUpdateWithGrace(
    lastStudy,
    now,
    userDoc.streak ?? 0,
    userDoc.lastGraceAt ? new Date(toMillis(userDoc.lastGraceAt)) : null
  );
  if (alreadyToday) return { lastActiveAt: now, lastStudyAt: now };
  return {
    streak: newStreak,
    longestStreak: Math.max(userDoc.longestStreak ?? 0, newStreak),
    lastStudyAt: now,
    lastActiveAt: now,
    ...(graceUsed ? { lastGraceAt: now } : {}),
  };
}

/** Odpowiedź w powtórce Erraty. Zmienia tylko wpis, bo pojedyncze pytanie
 *  wyrwane z tematu nie mówi nic o terminie całego tematu. */
export function commitErratumAnswer(
  entry: VaultError,
  verdict: SessionAnswer["verdict"],
  givenText: string
): { effect: ErrataEffect; saved: Promise<void> } {
  const { db } = getFirebase();
  const { effect, patch } = errataAfterAnswer(entry, verdict, givenText);
  if (!patch) return { effect, saved: Promise.resolve() };
  const now = new Date();
  const batch = writeBatch(db);
  batch.update(doc(db, "errors", entry.id), {
    ...patch,
    lastAskedAt: now,
    ...(verdict === "wrong" ? { lastWrongAt: now } : {}),
  });
  return { effect, saved: batch.commit() };
}

/** Pytania podpięte pod wpisy Erraty. Brakujące (usunięte) po prostu pomija. */
export async function loadQuestionsById(
  ids: readonly string[]
): Promise<Map<string, Question>> {
  const { db } = getFirebase();
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const snaps = await Promise.all(
    [...new Set(ids)].map((id) => {
      const ref = doc(db, "questions", id);
      // Reguły odmawiają odczytu dokumentu, którego nie ma, stąd catch.
      return (offline ? getDocFromCache(ref) : getDoc(ref)).catch(() => null);
    })
  );
  const out = new Map<string, Question>();
  for (const s of snaps) {
    if (s?.exists()) out.set(s.id, { id: s.id, ...s.data() } as Question);
  }
  return out;
}
