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

// --- CLIENT-SIDE FIRST-RUN SEED -------------------------------------------

interface VaultSeed {
  slug: string;
  name: string;
  icon: string;
  level: string;
  color: VaultColor;
  order: number;
}

const STARTER_VAULTS: VaultSeed[] = [
  { slug: "es", name: "Hiszpański", icon: "Globe", level: "B1+", color: "rose", order: 1 },
  { slug: "phil", name: "Filozofia", icon: "Brain", level: "Obycie", color: "forest", order: 2 },
  { slug: "art", name: "Sztuka", icon: "Palette", level: "Obycie", color: "gold", order: 3 },
  { slug: "hist", name: "Historia", icon: "Landmark", level: "Obycie", color: "forest", order: 4 },
  { slug: "econ", name: "Ekonomia", icon: "TrendingUp", level: "Podstawy", color: "forest", order: 5 },
  { slug: "wine", name: "Wino", icon: "Wine", level: "WSET 1", color: "rose", order: 6 },
  { slug: "music", name: "Muzyka klasyczna", icon: "Music", level: "Obycie", color: "gold", order: 7 },
  { slug: "blackjack", name: "Blackjack", icon: "Spade", level: "Strategia", color: "forest", order: 8 },
  { slug: "savoir", name: "Savoir-vivre", icon: "Crown", level: "Old money", color: "gold", order: 9 },
  { slug: "avia", name: "Lotnictwo", icon: "Plane", level: "Powrót", color: "forest", order: 10 },
  { slug: "excel", name: "Excel", icon: "FileSpreadsheet", level: "Skróty", color: "forest", order: 11 },
  { slug: "en", name: "Angielski", icon: "Languages", level: "C1", color: "rose", order: 12 },
  { slug: "sport", name: "Sport", icon: "Trophy", level: "Obycie", color: "forest", order: 13 },
  { slug: "psy", name: "Psychologia", icon: "Compass", level: "Dla siebie", color: "gold", order: 14 },
];

const STARTER_ERRORS: Array<{
  vaultName: string;
  correctVersion: string;
  wrongVersion: string;
  context: string;
}> = [
  { vaultName: "Hiszpański", correctVersion: "cambiar de trabajo", wrongVersion: "cambiar trabajo", context: "Z 'cambiar' zawsze 'de'." },
  { vaultName: "Hiszpański", correctVersion: "otro café", wrongVersion: "un otro café", context: "'Otro' nie łączy się z 'un'." },
  { vaultName: "Hiszpański", correctVersion: "El suyo es azul", wrongVersion: "Su es azul", context: "Po opuszczeniu rzeczownika używaj 'suyo'." },
  { vaultName: "Hiszpański", correctVersion: "Regresé a casa", wrongVersion: "Regrese a casa", context: "Pretérito 1. os. — akcent na końcowe -é." },
  { vaultName: "Hiszpański", correctVersion: "treinta y un pesos", wrongVersion: "treinta y uno pesos", context: "'Uno' apokopuje się przed rzeczownikiem męskim." },
  { vaultName: "Hiszpański", correctVersion: "Ayer fui a una fiesta", wrongVersion: "Yo fui a fiesta ayer", context: "Pomiń 'yo', okolicznik czasu na początku." },
  { vaultName: "Filozofia", correctVersion: "Kant = zasada, obowiązek, rozum", wrongVersion: "Kant = konsekwencje", context: "Imperatyw kategoryczny ocenia zasadę, nie skutki." },
  { vaultName: "Filozofia", correctVersion: "Utylitaryzm = konsekwencje", wrongVersion: "Utylitaryzm = zasada", context: "Mill ocenia czyn po sumie szczęścia." },
  { vaultName: "Sztuka", correctVersion: "Water Lilies = pamięć po wojnie", wrongVersion: "Water Lilies = ładny ogród", context: "Cykl powstał po I WŚ jako monument w Orangerie." },
  { vaultName: "Historia", correctVersion: "Powstanie Warszawskie — przyczyny też polityczne", wrongVersion: "Powstanie — tylko militarne", context: "Operacja 'Burza' miała fakt dokonany wobec Sowietów." },
];

interface StarterTopic {
  vaultSlug: string;
  title: string;
  summary: string;
  theory: string;
  questions: Array<Omit<Question, "id" | "topicId" | "userId" | "createdAt">>;
  salon?: { short: string; expand: string; trap: string };
}

const STARTER_TOPICS: StarterTopic[] = [
  {
    vaultSlug: "es",
    title: "Ser vs estar",
    summary:
      "Dwa czasowniki 'być'. Ser dotyczy tożsamości i cech. Estar — stanu, lokalizacji, chwili.",
    theory:
      "Ser opisuje to, kim albo czym coś jest w sposób trwały: zawód, narodowość, cechy. Estar opisuje gdzie coś jest, w jakim stanie, jak się czuje. 'Soy aburrida' = jestem nudna (cecha). 'Estoy aburrida' = nudzę się teraz (stan).",
    questions: [
      {
        type: "abc",
        text: "Maria jest nauczycielką. Po hiszpańsku:",
        options: ["María está profesora", "María es profesora", "María está de profesora"],
        correctAnswer: 1,
        explanation: "Zawód to cecha tożsamości — ser, nie estar.",
        order: 1,
      },
      {
        type: "fill",
        text: "_____ cansada (Jestem zmęczona — teraz).",
        options: null,
        correctAnswer: "Estoy",
        explanation: "Zmęczenie to stan, nie cecha. Estar.",
        order: 2,
      },
      {
        type: "spot_error",
        text: "La fiesta está en mi casa el sábado.",
        options: ["está", "en mi casa", "el sábado", "wszystko OK"],
        correctAnswer: 0,
        explanation: "Wydarzenie 'odbywa się' — ser. 'La fiesta es en mi casa'.",
        order: 3,
      },
      {
        type: "open",
        text: "Wyjaśnij krótko różnicę między 'Soy aburrida' a 'Estoy aburrida'.",
        options: null,
        correctAnswer:
          "Soy = jestem nudna (cecha), Estoy = nudzę się teraz (stan).",
        explanation: "Ten sam przymiotnik, ale ser podaje cechę, estar — stan chwilowy.",
        order: 4,
      },
    ],
  },
  {
    vaultSlug: "phil",
    title: "Kant vs utylitaryzm",
    summary:
      "Kant: liczy się zasada i obowiązek. Utylitaryzm: liczy się tylko wynik — najwięcej dobra dla największej liczby.",
    theory:
      "Imperatyw kategoryczny Kanta każe pytać: czy mogłabym chcieć, żeby moja zasada stała się prawem powszechnym. Utylitaryzm Milla pyta: który wybór daje więcej szczęścia. Pułapka: nie podawaj utylitaryzmu jako 'liczy się intencja' — to dokładnie odwrotnie.",
    questions: [
      {
        type: "abc",
        text: "Według Kanta czyn jest moralnie dobry, gdy:",
        options: [
          "jego skutki są dobre",
          "wynika z zasady, którą da się uogólnić",
          "kierowała nim sympatia",
        ],
        correctAnswer: 1,
        explanation: "Imperatyw kategoryczny: zasada, nie skutek.",
        order: 1,
      },
      {
        type: "abc",
        text: "Utylitaryzm ocenia czyn po:",
        options: ["intencji", "zasadzie", "sumie szczęścia/cierpienia"],
        correctAnswer: 2,
        explanation: "Mill: wynik liczony netto.",
        order: 2,
      },
      {
        type: "open",
        text: "Sformułuj w jednym zdaniu różnicę między Kantem a utylitaryzmem.",
        options: null,
        correctAnswer:
          "Kant: zasada i obowiązek (deontologia). Utylitaryzm: skutek i suma szczęścia (konsekwencjalizm).",
        explanation: "Deontologia kontra konsekwencjalizm.",
        order: 3,
      },
    ],
  },
  {
    vaultSlug: "art",
    title: "Monet — Water Lilies",
    summary:
      "Późny Monet, malowany po I wojnie. To nie ogrodowa pocztówka, tylko malarski pomnik.",
    theory:
      "Cykl powstawał z myślą o paryskiej Orangerie — płótna mają widza otoczyć. Pogarszający się wzrok Moneta wpłynął na fakturę koloru, ale układ kompozycji to świadoma decyzja, nie skutek wady.",
    questions: [
      {
        type: "abc",
        text: "Water Lilies powstały:",
        options: ["w młodości Moneta", "po I wojnie światowej", "w czasie II wojny"],
        correctAnswer: 1,
        explanation: "Cykl późny, lata 1914–1926.",
        order: 1,
      },
      {
        type: "abc",
        text: "Dla jakiej przestrzeni Monet planował cykl?",
        options: ["Luwr", "Musée d'Orsay", "Orangerie"],
        correctAnswer: 2,
        explanation: "Dwie owalne sale Orangerie w Tuileries.",
        order: 2,
      },
      {
        type: "open",
        text: "Czego nie mówić o Water Lilies przy stole?",
        options: null,
        correctAnswer:
          "Że to ładny ogród albo że Monet malował tak, bo gorzej widział.",
        explanation:
          "Cykl to monument, nie pocztówka. Wzrok wpłynął na fakturę, ale kompozycja jest świadoma.",
        order: 3,
      },
    ],
    salon: {
      short:
        "Late Monet, malowane po I WŚ. To nie ogrodowa pocztówka, tylko malarski pomnik. Stąd brak horyzontu i monumentalna skala.",
      expand:
        "Stworzone z myślą o Orangerie w Paryżu — mają widza otoczyć. Pogarszający się wzrok Moneta zmienił sposób kładzenia koloru, ale to nadal świadoma decyzja artystyczna.",
      trap:
        "Nie redukuj tego do 'malował tak, bo gorzej widział'. I nie nazywaj tego 'ogrodem'.",
    },
  },
];

/** Zestaw startowy dla nowego konta. Idempotentny: uzupełnia tylko te kolekcje,
 *  które na serwerze są puste. Pytamy serwer, nie pamięć urządzenia, bo bez
 *  internetu „pusto" znaczy tylko „nie wiem" i zestaw wszedłby drugi raz. */
export async function seedFirstRun(userId: string): Promise<void> {
  const { db } = getFirebase();
  const now = new Date();
  const mine = (name: string) =>
    getDocsFromServer(query(collection(db, name), where("userId", "==", userId)));
  const [vaults, errors, topics] = await Promise.all([
    mine("vaults"),
    mine("errors"),
    mine("topics"),
  ]);

  const batch = writeBatch(db);
  const add = (name: string, data: Record<string, unknown>): string => {
    const ref = doc(collection(db, name));
    batch.set(ref, { userId, ...data });
    return ref.id;
  };

  const vaultIdBySlug: Record<string, string> = {};
  if (vaults.empty) {
    for (const v of STARTER_VAULTS) {
      vaultIdBySlug[v.slug] = add("vaults", { ...v, createdAt: now });
    }
  } else {
    vaults.docs.forEach((d) => {
      vaultIdBySlug[(d.data() as Vault).slug] = d.id;
    });
  }

  if (errors.empty) {
    for (const e of STARTER_ERRORS) {
      add("errors", {
        topicId: null,
        questionId: null,
        ...e,
        timesWrong: 1,
        lastWrongAt: now,
        status: "active",
        correctStreak: 0,
      });
    }
  }

  if (topics.empty) {
    for (const t of STARTER_TOPICS) {
      const vaultId = vaultIdBySlug[t.vaultSlug];
      if (!vaultId) continue;
      const topicId = add("topics", {
        vaultId,
        title: t.title,
        summary: t.summary,
        theory: t.theory,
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
      });
      for (const q of t.questions) add("questions", { topicId, ...q, createdAt: now });
      if (t.salon) add("salon_phrases", { topicId, ...t.salon });
    }
  }

  await batch.commit();
}

/** Ile sekcji dostaje nowe konto. */
export const STARTER_VAULT_COUNT = STARTER_VAULTS.length;
