/**
 * Tryb demo: zasiewa lokalny emulator Firebase przykładowym kontem i odpala
 * aplikację podpiętą do niego. Prawdziwych danych nie dotyka, bo łączy się
 * wyłącznie z 127.0.0.1.
 *
 *   npm run demo              emulator + dane + aplikacja na http://localhost:3000
 *   tsx scripts/demo.ts seed  tylko dane (emulator musi już działać)
 */

process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8085";

import { spawn } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { PRESETS } from "../app/admin/preset/presets";

const PROJECT = "demo-learning-vault";
const AUTH = "http://127.0.0.1:9099";
const FIRESTORE = "http://127.0.0.1:8085";
const DAY = 86_400_000;

const VAULTS = [
  ["es", "Hiszpański", "Globe", "B1+", "rose"],
  ["phil", "Filozofia", "Brain", "Obycie", "forest"],
  ["art", "Sztuka", "Palette", "Obycie", "gold"],
  ["hist", "Historia", "Landmark", "Obycie", "forest"],
  ["econ", "Ekonomia", "TrendingUp", "Podstawy", "forest"],
  ["wine", "Wino", "Wine", "WSET 1", "rose"],
  ["music", "Muzyka klasyczna", "Music", "Obycie", "gold"],
  ["blackjack", "Blackjack", "Spade", "Strategia", "forest"],
  ["savoir", "Savoir-vivre", "Crown", "Old money", "gold"],
  ["avia", "Lotnictwo", "Plane", "Powrót", "forest"],
  ["excel", "Excel", "FileSpreadsheet", "Skróty", "forest"],
  ["en", "Angielski", "Languages", "C1", "rose"],
  ["sport", "Sport", "Trophy", "Obycie", "forest"],
  ["psy", "Psychologia", "Compass", "Dla siebie", "gold"],
  ["lit", "Literatura", "BookOpen", "Obycie", "gold"],
] as const;

/** ile gotowych lekcji z każdej sekcji trafia do demo */
const TOPICS_PER_VAULT: Record<string, number> = {
  es: 9, phil: 7, art: 8, econ: 5, savoir: 4, en: 6,
  music: 3, blackjack: 2, psy: 2, lit: 2, excel: 1, sport: 1,
};

const STATES = [
  "due", "fresh", "later", "mastered", "struggling",
  "due", "later", "mastered", "later",
] as const;
type State = (typeof STATES)[number];

const STARTER_ERRORS = [
  ["Hiszpański", "cambiar de trabajo", "cambiar trabajo", "Z 'cambiar' zawsze 'de'."],
  ["Hiszpański", "otro café", "un otro café", "'Otro' nie łączy się z 'un'."],
  ["Hiszpański", "treinta y un pesos", "treinta y uno pesos", "'Uno' apokopuje się przed rzeczownikiem męskim."],
  ["Filozofia", "Kant = zasada, obowiązek, rozum", "Kant = konsekwencje", "Imperatyw kategoryczny ocenia zasadę, nie skutki."],
  ["Sztuka", "Water Lilies = pamięć po wojnie", "Water Lilies = ładny ogród", "Cykl powstał po I wojnie jako monument w Orangerie."],
] as const;

// Losowość ze stałego ziarna: demo za każdym razem wygląda tak samo.
let state = 42;
function random(): number {
  state = (state * 1_103_515_245 + 12_345) & 0x7fffffff;
  return state / 0x7fffffff;
}

function daysAgo(days: number, hour = 20, minute = 0): Date {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return new Date(d.getTime() - days * DAY);
}

function schedule(kind: State, k: number) {
  const base = {
    interval: 0, ease: 2.5, correctStreak: 0,
    totalAttempts: 0, totalCorrect: 0,
    status: "fresh", nextReview: daysAgo(10),
  };
  switch (kind) {
    case "due":
      return { ...base, interval: 3, correctStreak: 2, totalAttempts: 16, totalCorrect: 12, status: "due", nextReview: daysAgo(1 + (k % 4)) };
    case "later":
      return { ...base, interval: Math.max(7 + (k % 20), 2 + (k % 16)), ease: 2.7, correctStreak: 3, totalAttempts: 21, totalCorrect: 18, status: "due", nextReview: daysAgo(-(2 + (k % 16))) };
    case "mastered":
      return { ...base, interval: 58, ease: 2.9, correctStreak: 6, totalAttempts: 30, totalCorrect: 28, status: "mastered", nextReview: k % 2 ? daysAgo(-40) : daysAgo(2) };
    case "struggling":
      return { ...base, interval: 1, ease: 1.7, totalAttempts: 14, totalCorrect: 5, status: "struggling", nextReview: daysAgo(0, 6) };
    default:
      return base;
  }
}

async function demoUser(): Promise<string> {
  const idToken = JSON.stringify({
    sub: "demo-google",
    email: "czytelniczka@example.com",
    name: "Czytelniczka Demo",
    email_verified: true,
  });
  const res = await fetch(
    `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        postBody: `id_token=${encodeURIComponent(idToken)}&providerId=google.com`,
        requestUri: "http://localhost",
        returnSecureToken: true,
      }),
    }
  );
  const body = (await res.json()) as { localId?: string };
  if (!body.localId) throw new Error(`Emulator logowania odmówił: ${JSON.stringify(body)}`);
  return body.localId;
}

async function seed() {
  const db = getFirestore(initializeApp({ projectId: PROJECT }));
  await fetch(
    `${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: "DELETE" }
  );
  const uid = await demoUser();
  const w = db.bulkWriter();

  w.set(db.doc(`users/${uid}`), {
    uid, email: "czytelniczka@example.com", displayName: "Czytelniczka Demo", photoURL: null,
    createdAt: daysAgo(120), lastActiveAt: daysAgo(1), lastStudyAt: daysAgo(1),
    streak: 12, longestStreak: 23, lastGraceAt: null, timezone: "Europe/Warsaw",
  });

  VAULTS.forEach(([slug, name, icon, level, color], i) =>
    w.set(db.doc(`vaults/v_${slug}`), {
      userId: uid, slug, name, icon, level, color, order: i + 1, createdAt: daysAgo(120),
    })
  );

  const perVault = new Map<string, number>();
  const topics: { id: string; slug: string; kind: State; vaultId: string; questions: (typeof PRESETS)[number]["payload"]["questions"] }[] = [];
  let k = 0;
  for (const { slug, vaultSlug, payload } of PRESETS) {
    const n = (perVault.get(vaultSlug) ?? 0) + 1;
    perVault.set(vaultSlug, n);
    if (n > (TOPICS_PER_VAULT[vaultSlug] ?? 0)) continue;

    const kind = STATES[k++ % STATES.length]!;
    const id = `t_${slug}`.slice(0, 60);
    const createdAt = daysAgo(100 - k);
    w.set(db.doc(`topics/${id}`), {
      userId: uid, vaultId: `v_${vaultSlug}`, presetSlug: slug,
      title: payload.title, summary: payload.summary, theory: payload.theory,
      ...schedule(kind, k),
      lastShownInSalon: k % 3 ? daysAgo(k) : null, createdAt, updatedAt: daysAgo(1),
      ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
      ...(payload.imageCaption ? { imageCaption: payload.imageCaption } : {}),
      ...(payload.learningPoints ? { learningPoints: payload.learningPoints } : {}),
    });
    payload.questions.forEach((q, i) =>
      w.set(db.doc(`questions/${id}_q${i + 1}`), {
        userId: uid, topicId: id, type: q.type, text: q.text, options: q.options ?? null,
        correctAnswer: q.correctAnswer, explanation: q.explanation, order: i + 1, createdAt,
        ...(q.skill ? { skill: q.skill } : {}),
      })
    );
    if (payload.salon) {
      w.set(db.doc(`salon_phrases/${id}_s`), { userId: uid, topicId: id, ...payload.salon });
    }
    topics.push({ id, slug: vaultSlug, kind, vaultId: `v_${vaultSlug}`, questions: payload.questions });
  }

  STARTER_ERRORS.forEach(([vaultName, correctVersion, wrongVersion, context], i) =>
    w.set(db.doc(`errors/start_${i}`), {
      userId: uid, topicId: null, questionId: null, vaultName, correctVersion, wrongVersion,
      context, timesWrong: 1 + (i % 3), lastWrongAt: daysAgo(30 - i), status: "active", correctStreak: i % 3,
    })
  );
  let e = 0;
  for (const t of topics) {
    t.questions.forEach((q, i) => {
      if (t.kind === "fresh" || e > 17 || (e * 7 + i * 3 + t.id.length) % 9 !== 0) return;
      e++;
      const options = q.options ?? [];
      const closed = q.type === "abc" || q.type === "spot_error";
      const rehabilitated = e % 5 === 0;
      const questionId = `${t.id}_q${i + 1}`;
      w.set(db.doc(`errors/${uid}_${questionId}`), {
        userId: uid, topicId: t.id, questionId,
        vaultName: VAULTS.find((v) => v[0] === t.slug)![1],
        correctVersion: closed ? options[Number(q.correctAnswer)] : String(q.correctAnswer),
        wrongVersion: closed ? options[(Number(q.correctAnswer) + 1) % options.length] : "nie pamiętam",
        context: q.explanation, timesWrong: 1 + (e % 4), lastWrongAt: daysAgo(e),
        status: rehabilitated ? "rehabilitated" : "active", correctStreak: rehabilitated ? 3 : e % 3,
      });
    });
  }

  let sessions = 0;
  for (let day = 60; day >= 1; day--) {
    if (day > 13 && random() < 0.35) continue;
    const count = random() < 0.3 ? 2 : 1;
    for (let j = 0; j < count; j++) {
      // Połowa wieczorów to miks z kilku tematów, reszta jeden temat od deski do deski.
      const mix = random() < 0.5;
      const chosen = [...topics].sort(() => random() - 0.5).slice(0, mix ? 5 : 1);
      const asked = chosen.flatMap((t) =>
        t.questions.map((q, i) => ({ t, q, id: `${t.id}_q${i + 1}` })).slice(0, mix ? 5 : 99)
      );
      const startedAt = daysAgo(day, 19 + j, Math.floor(random() * 50));
      const sid = `s_${++sessions}`;
      let correct = 0;
      asked.forEach(({ t, q, id }, i) => {
        const good = random() < 0.68 + (60 - day) / 400;
        if (good) correct++;
        w.set(db.doc(`attempts/${sid}_a${i}`), {
          userId: uid, sessionId: sid, questionId: id, topicId: t.id,
          skill: q.skill ?? null, answer: "", isCorrect: good, verdict: good ? "correct" : "wrong",
          timeTaken: 10 + Math.floor(random() * 50), createdAt: new Date(startedAt.getTime() + i * 45_000),
        });
      });
      const duration = asked.length * (30 + Math.floor(random() * 20));
      w.set(db.doc(`sessions/${sid}`), {
        userId: uid, mode: mix ? "mix" : "topic", vaultId: mix ? null : chosen[0]!.vaultId,
        topicIds: chosen.map((t) => t.id),
        startedAt, endedAt: new Date(startedAt.getTime() + duration * 1000),
        questionsAttempted: asked.length, questionsCorrect: correct, duration,
      });
    }
  }

  await w.close();
  console.log(`Demo gotowe: ${topics.length} tematów, ${e + STARTER_ERRORS.length} wpisów Erraty, ${sessions} sesji.`);
}

async function main() {
  await seed();
  if (process.argv[2] === "seed") return;
  const app = spawn("npx", ["next", "dev"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    // Puste wartości wygrywają z .env.local: demo nie wyśle punktów do prawdziwego
    // Projektu 30 ani nie zapyta prawdziwego Firebase o przykładowe konto.
    env: {
      ...process.env,
      NEXT_PUBLIC_DEMO: "1",
      FIREBASE_PROJECT_ID: "",
      FIREBASE_CLIENT_EMAIL: "",
      FIREBASE_PRIVATE_KEY: "",
      ALLOWED_UIDS: "",
      PROJEKT30_API_URL: "",
      PROJEKT30_API_KEY: "",
    },
  });
  await new Promise<void>((resolve) => app.on("exit", () => resolve()));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
