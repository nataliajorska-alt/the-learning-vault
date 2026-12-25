/** Zestaw startowy nowego konta: sekcje, pierwsze tematy i wpisy do Erraty. */

import {
  collection,
  doc,
  getDocsFromServer,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import type { Question, Vault, VaultColor } from "./types";

interface VaultSeed {
  slug: string;
  name: string;
  icon: string;
  level: string;
  color: VaultColor;
  order: number;
}

export const STARTER_VAULTS: VaultSeed[] = [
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

export const STARTER_ERRORS: Array<{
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

export const STARTER_TOPICS: StarterTopic[] = [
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
