"use client";

import { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Timestamp,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { useUser } from "./auth-context";
import { effectiveStreakWithGrace, REHAB_THRESHOLD } from "./streak";
import type {
  SalonPhrase,
  StudySession,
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

// --- ERRATA ------------------------------------------------------------------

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

/** Cofnięcie obu powyższych: wpis wraca dokładnie taki, jaki był. */
export async function restoreError({ id, ...entry }: VaultError): Promise<void> {
  const { db } = getFirebase();
  await setDoc(doc(db, "errors", id), entry);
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
