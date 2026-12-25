"use client";

import { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { useUser } from "./auth-context";
import { effectiveStreakWithGrace, REHAB_THRESHOLD } from "./streak";
import type {
  Question,
  SalonPhrase,
  StudySession,
  Topic,
  Vault,
  VaultColor,
  VaultError,
} from "./types";

// Sekcje, tematy, Errata i karta konta mają jeden wspólny nasłuch.
export {
  useErrors,
  useLibraryStatus,
  useTopics,
  useUserDoc,
  useVaultBySlug,
  useVaults,
} from "./library-context";

function unwrap<T>(snap: QuerySnapshot<DocumentData>): T[] {
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}

function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date(0);
}

// --- USER DOC --------------------------------------------------------------

export interface UserDoc {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  createdAt: Timestamp | Date;
  lastActiveAt: Timestamp | Date;
  /** ostatni dzień, w którym domknięto sesję — podstawa passy (odrębne od lastActiveAt) */
  lastStudyAt: Timestamp | Date | null;
  streak: number;
  longestStreak: number;
  /** kiedy ostatnio zużyto „urlop dziekański" (1 dzień ochrony / 7 dni) */
  lastGraceAt?: Timestamp | Date | null;
  timezone: string;
}

export async function ensureUserDoc(): Promise<void> {
  const { auth, db } = getFirebase();
  const u = auth.currentUser;
  if (!u) return;
  const ref = doc(db, "users", u.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      photoURL: u.photoURL,
      createdAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
      lastStudyAt: null,
      streak: 0,
      longestStreak: 0,
      lastGraceAt: null,
      timezone: "Europe/Warsaw",
    });
  } else {
    await updateDoc(ref, { lastActiveAt: serverTimestamp() });
  }
}

// --- TOPICS ----------------------------------------------------------------

export async function getTopic(id: string): Promise<Topic | null> {
  const { db } = getFirebase();
  const snap = await getDoc(doc(db, "topics", id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Topic;
}

// --- QUESTIONS -------------------------------------------------------------

export async function getQuestionsForTopic(topicId: string): Promise<Question[]> {
  const { auth, db } = getFirebase();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Nikt nie jest zalogowany.");
  const q = query(
    collection(db, "questions"),
    where("userId", "==", uid),
    where("topicId", "==", topicId),
    orderBy("order", "asc")
  );
  const snap = await getDocs(q);
  return unwrap<Question>(snap);
}

// --- ERRORS ----------------------------------------------------------------

/** Rehabilitowane wpisy Erraty — archiwum („półka honorowa") na /errors.
 *  Bez orderBy w zapytaniu: same równości nie wymagają indeksu złożonego,
 *  a kolejność (lastWrongAt malejąco) ustala klient. */
export function useRehabilitatedErrors() {
  const user = useUser();
  const [errors, setErrors] = useState<VaultError[] | null>(null);

  useEffect(() => {
    if (!user) return;
    const { db } = getFirebase();
    const q = query(
      collection(db, "errors"),
      where("userId", "==", user.uid),
      where("status", "==", "rehabilitated")
    );
    const unsub = onSnapshot(q, (snap) => setErrors(unwrap<VaultError>(snap)));
    return () => unsub();
  }, [user]);

  return errors;
}

// --- SALON -----------------------------------------------------------------

export function useSalonPhrases() {
  const user = useUser();
  const [phrases, setPhrases] = useState<SalonPhrase[] | null>(null);

  useEffect(() => {
    if (!user) return;
    const { db } = getFirebase();
    const q = query(
      collection(db, "salon_phrases"),
      where("userId", "==", user.uid)
    );
    const unsub = onSnapshot(q, (snap) => setPhrases(unwrap<SalonPhrase>(snap)));
    return () => unsub();
  }, [user]);

  return phrases;
}

export async function markTopicShownInSalon(topicId: string): Promise<void> {
  const { db } = getFirebase();
  await updateDoc(doc(db, "topics", topicId), {
    lastShownInSalon: new Date(),
  });
}

// --- AI SUGGESTIONS --------------------------------------------------------

export interface SuggestionPayload {
  title: string;
  summary: string;
  theory: string;
  learningPoints?: string[];
  questions: Array<{
    type: "abc" | "fill" | "open" | "spot_error" | "translate";
    text: string;
    options: string[] | null;
    correctAnswer: string | number;
    explanation: string;
    skill?: string;
  }>;
  salon: {
    short: string;
    expand: string;
    trap: string;
  } | null;
  /** opcjonalna ścieżka do obrazu (np. /art/mona-lisa.jpg) — wyświetlany w detail topica */
  imageUrl?: string;
  /** podpis pod obrazem (autor + tytuł + rok), wyświetlany pod obrazem małą czcionką */
  imageCaption?: string;
}

/**
 * Sprawdza, czy user ma vault o danym slugu — jeśli nie, tworzy go z podanymi
 * metadanymi. Zwraca id istniejącego lub nowo utworzonego vaulta.
 *
 * Używane przez /admin/preset, gdy preset definiuje nowy vaultSlug (np. „sport"),
 * którego user jeszcze nie ma w swojej kolekcji — wtedy preset dorzuca też
 * metadane vaulta (vaultMeta) i sekcja powstaje on-demand bez ręcznego seed.
 */
export async function ensureVault(opts: {
  userId: string;
  slug: string;
  name: string;
  icon: string;
  level: string;
  color: VaultColor;
  order: number;
}): Promise<string> {
  const { db } = getFirebase();
  const existing = await getDocs(
    query(
      collection(db, "vaults"),
      where("userId", "==", opts.userId),
      where("slug", "==", opts.slug)
    )
  );
  if (!existing.empty) {
    return existing.docs[0]!.id;
  }
  const ref = await addDoc(collection(db, "vaults"), {
    userId: opts.userId,
    slug: opts.slug,
    name: opts.name,
    icon: opts.icon,
    level: opts.level,
    color: opts.color,
    order: opts.order,
    createdAt: new Date(),
  });
  return ref.id;
}

export async function commitSuggestion(opts: {
  userId: string;
  vaultId: string;
  payload: SuggestionPayload;
  /** opcjonalny slug presetu — zapisuje się na topic, służy do detekcji importu */
  presetSlug?: string;
}): Promise<{ topicId: string }> {
  const { db } = getFirebase();
  const now = new Date();
  const { userId, vaultId, payload, presetSlug } = opts;

  const topicData: Record<string, unknown> = {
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
  };
  if (presetSlug) topicData.presetSlug = presetSlug;
  if (payload.imageUrl) topicData.imageUrl = payload.imageUrl;
  if (payload.imageCaption) topicData.imageCaption = payload.imageCaption;
  const learningPoints = sanitizeLearningPoints(payload.learningPoints);
  if (learningPoints.length > 0) topicData.learningPoints = learningPoints;
  const topicRef = doc(collection(db, "topics"));

  // Wszystko w jednej paczce: przerwany import nie zostawi tematu bez pytań.
  const batch = writeBatch(db);
  batch.set(topicRef, topicData);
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
      ...(q.skill?.trim() ? { skill: q.skill.trim() } : {}),
    });
  });
  if (payload.salon && payload.salon.short.trim().length > 0) {
    batch.set(doc(collection(db, "salon_phrases")), {
      userId,
      topicId: topicRef.id,
      short: payload.salon.short,
      expand: payload.salon.expand,
      trap: payload.salon.trap,
    });
  }
  await batch.commit();

  return { topicId: topicRef.id };
}

// --- EDYCJA ZATWIERDZONYCH TEMATÓW ----------------------------------------

export interface EditableQuestionData {
  type: Question["type"];
  text: string;
  options: string[] | null;
  correctAnswer: string | number;
  explanation: string;
  skill?: string;
}

export async function updateTopic(
  topicId: string,
  patch: {
    title: string;
    summary: string;
    theory: string;
    learningPoints?: string[];
    imageUrl?: string;
    imageCaption?: string;
  }
): Promise<void> {
  const { db } = getFirebase();
  await updateDoc(doc(db, "topics", topicId), {
    title: patch.title,
    summary: patch.summary,
    theory: patch.theory,
    learningPoints: sanitizeLearningPoints(patch.learningPoints),
    // pusty string czyści obraz (render sprawdza `imageUrl &&`)
    imageUrl: patch.imageUrl?.trim() ?? "",
    imageCaption: patch.imageCaption?.trim() ?? "",
    updatedAt: new Date(),
  });
}

export async function updateQuestion(
  questionId: string,
  patch: EditableQuestionData
): Promise<void> {
  const { db } = getFirebase();
  await updateDoc(doc(db, "questions", questionId), {
    type: patch.type,
    text: patch.text,
    options: patch.options ?? null,
    correctAnswer: patch.correctAnswer,
    explanation: patch.explanation,
    skill: patch.skill?.trim() ?? "",
  });
}

export async function addQuestionToTopic(opts: {
  userId: string;
  topicId: string;
  question: EditableQuestionData;
}): Promise<string> {
  const { db } = getFirebase();
  // Nowe pytanie ląduje na końcu — kolejność = max(order) + 1.
  const existing = await getDocs(
    query(
      collection(db, "questions"),
      where("userId", "==", opts.userId),
      where("topicId", "==", opts.topicId)
    )
  );
  const maxOrder = existing.docs.reduce((m, d) => {
    const o = (d.data() as Question).order ?? 0;
    return o > m ? o : m;
  }, 0);
  const ref = await addDoc(collection(db, "questions"), {
    userId: opts.userId,
    topicId: opts.topicId,
    type: opts.question.type,
    text: opts.question.text,
    options: opts.question.options ?? null,
    correctAnswer: opts.question.correctAnswer,
    explanation: opts.question.explanation,
    skill: opts.question.skill?.trim() ?? "",
    order: maxOrder + 1,
    createdAt: new Date(),
  });
  return ref.id;
}

function sanitizeLearningPoints(points: string[] | undefined): string[] {
  return (points ?? [])
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 6);
}

export async function deleteQuestion(questionId: string): Promise<void> {
  const { db } = getFirebase();
  await deleteDoc(doc(db, "questions", questionId));
}

/** Tworzy / aktualizuje / usuwa frazę Salonu tematu. Pusty `short` = usuń. */
export async function upsertSalonPhrase(opts: {
  userId: string;
  topicId: string;
  short: string;
  expand: string;
  trap: string;
}): Promise<void> {
  const { db } = getFirebase();
  const existing = await getDocs(
    query(
      collection(db, "salon_phrases"),
      where("userId", "==", opts.userId),
      where("topicId", "==", opts.topicId)
    )
  );
  const empty = opts.short.trim().length === 0;

  if (existing.empty) {
    if (empty) return;
    await addDoc(collection(db, "salon_phrases"), {
      userId: opts.userId,
      topicId: opts.topicId,
      short: opts.short,
      expand: opts.expand,
      trap: opts.trap,
    });
    return;
  }

  const ref = existing.docs[0]!.ref;
  if (empty) {
    await deleteDoc(ref);
    return;
  }
  await updateDoc(ref, {
    short: opts.short,
    expand: opts.expand,
    trap: opts.trap,
  });
}

/** Usuwa temat kaskadowo: pytania, frazy Salonu i wpisy Erraty z tego
 *  tematu. Próby (attempts) zostają jako historia statystyk. */
export async function deleteTopic(opts: {
  userId: string;
  topicId: string;
}): Promise<void> {
  const { db } = getFirebase();
  const { userId, topicId } = opts;
  const batch = writeBatch(db);

  for (const coll of ["questions", "salon_phrases", "errors"]) {
    const snap = await getDocs(
      query(
        collection(db, coll),
        where("userId", "==", userId),
        where("topicId", "==", topicId)
      )
    );
    snap.forEach((d) => batch.delete(d.ref));
  }
  batch.delete(doc(db, "topics", topicId));
  await batch.commit();
}

/** Ręczne usunięcie wpisu z Erraty (np. fałszywie zalogowany błąd, gdy
 *  fallback string-match w ocenie uznał poprawną odpowiedź za błędną). */
export async function deleteError(errorId: string): Promise<void> {
  const { db } = getFirebase();
  await deleteDoc(doc(db, "errors", errorId));
}

/** Ręczne oznaczenie wpisu jako opanowanego — znika z aktywnej listy bez
 *  trzech poprawnych z rzędu (useErrors filtruje status == "active"). */
export async function markErrorRehabilitated(errorId: string): Promise<void> {
  const { db } = getFirebase();
  await updateDoc(doc(db, "errors", errorId), {
    status: "rehabilitated",
    correctStreak: REHAB_THRESHOLD,
  });
}

// --- EXPORT / BACKUP -------------------------------------------------------

/** Jednorazowy zrzut całego, ręcznie kurowanego zbioru użytkowniczki do
 *  backupu (JSON): sekcje, tematy, pytania, frazy Salonu i Errata. */
export async function exportAllData(
  uid: string
): Promise<Record<string, unknown>> {
  const { db } = getFirebase();
  const collections = [
    "vaults",
    "topics",
    "questions",
    "salon_phrases",
    "errors",
  ] as const;
  const out: Record<string, unknown[]> = {};
  for (const c of collections) {
    const snap = await getDocs(
      query(collection(db, c), where("userId", "==", uid))
    );
    out[c] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return { app: "the-learning-vault", uid, ...out };
}

/** Liczba sesji użytkowniczki — jednorazowy count zamiast 10-letniego realtime
 *  listenera, który służył tylko do ponumerowania lakowej pieczęci. Filtruje
 *  wyłącznie po userId, więc wystarcza indeks pojedynczego pola. */
export async function getSessionCount(uid: string): Promise<number> {
  const { db } = getFirebase();
  const snap = await getCountFromServer(
    query(collection(db, "sessions"), where("userId", "==", uid))
  );
  return snap.data().count;
}

// --- SESSIONS / ATTEMPTS QUERIES (stats) -----------------------------------

function startOfDayDaysAgo(daysBack: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysBack);
  return d;
}

export function useSessions(daysBack: number) {
  const user = useUser();
  const [data, setData] = useState<StudySession[] | null>(null);

  useEffect(() => {
    if (!user) return;
    const { db } = getFirebase();
    const cutoff = startOfDayDaysAgo(daysBack);
    const q = query(
      collection(db, "sessions"),
      where("userId", "==", user.uid),
      where("startedAt", ">=", cutoff)
    );
    const unsub = onSnapshot(q, (snap) =>
      setData(unwrap<StudySession>(snap))
    );
    return () => unsub();
  }, [user, daysBack]);

  return data;
}

export interface AttemptRow {
  id: string;
  userId: string;
  sessionId: string;
  questionId: string;
  topicId: string;
  skill?: string | null;
  answer: string;
  isCorrect: boolean;
  timeTaken: number;
  createdAt: Timestamp | Date;
}

export function useAttempts(daysBack: number) {
  const user = useUser();
  const [data, setData] = useState<AttemptRow[] | null>(null);

  useEffect(() => {
    if (!user) return;
    const { db } = getFirebase();
    const cutoff = startOfDayDaysAgo(daysBack);
    const q = query(
      collection(db, "attempts"),
      where("userId", "==", user.uid),
      where("createdAt", ">=", cutoff)
    );
    const unsub = onSnapshot(q, (snap) => setData(unwrap<AttemptRow>(snap)));
    return () => unsub();
  }, [user, daysBack]);

  return data;
}

export function effectiveStreak(userDoc: UserDoc | null): number {
  if (!userDoc) return 0;
  // lastStudyAt to podstawa passy; fallback na lastActiveAt dla kont sprzed migracji
  const src = userDoc.lastStudyAt ?? userDoc.lastActiveAt;
  const last = src instanceof Timestamp
    ? src.toDate()
    : src instanceof Date
    ? src
    : null;
  const lastGrace = userDoc.lastGraceAt ? toDate(userDoc.lastGraceAt) : null;
  return effectiveStreakWithGrace(
    last,
    userDoc.streak ?? 0,
    lastGrace,
    new Date()
  );
}
