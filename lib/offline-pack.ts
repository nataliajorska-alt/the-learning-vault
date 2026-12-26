/** Zapas na brak zasięgu: pytania najbliższych powtórek trafiają do pamięci
 *  telefonu, zanim ktokolwiek ich potrzebuje. */

import { pickErrata } from "./errata";
import { printFor, printSrc } from "./prints";
import { buildQueue, daysFromToday, isTopicDue } from "./queue";
import { loadQuestionsById, loadTopicMaterial } from "./study-store";
import type { Topic, Vault, VaultError } from "./types";

const TODAY_MAX = 20;
const TOMORROW_MAX = 4;
const FRESH_MAX = 2;

/** To, co najpewniej otworzy się dziś albo jutro rano. */
export function topicsToPack(topics: readonly Topic[], now = Date.now()): Topic[] {
  const { reviews, fresh } = buildQueue(topics, now);
  const tomorrow = topics.filter(
    (t) => !isTopicDue(t, now) && daysFromToday(t.nextReview, now) === 1
  );
  return [
    ...reviews.slice(0, TODAY_MAX),
    ...tomorrow.slice(0, TOMORROW_MAX),
    ...fresh.slice(0, FRESH_MAX),
  ];
}

interface Packed {
  day: string;
  ids: string[];
}

function readPacked(key: string, day: string): Set<string> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "null") as Packed | null;
    return new Set(saved?.day === day ? saved.ids : []);
  } catch {
    return new Set();
  }
}

/** Pobiera zapas, każdą rzecz najwyżej raz dziennie, żeby nie mnożyć odczytów. */
export async function packForOffline(
  uid: string,
  topics: readonly Topic[],
  vaults: readonly Vault[],
  errors: readonly VaultError[],
  signal: AbortSignal
): Promise<void> {
  const key = `lv:offline-pack:${uid}`;
  const day = new Date().toDateString();
  const packed = readPacked(key, day);
  const remember = (id: string) => {
    packed.add(id);
    try {
      window.localStorage.setItem(key, JSON.stringify({ day, ids: [...packed] }));
    } catch {
      // bez pamięci przeglądarki pobierze się drugi raz, trudno
    }
  };

  for (const t of topicsToPack(topics)) {
    if (signal.aborted) return;
    // Obraz do lektury i jedna plansza na sekcję: bez zasięgu zastępuje też zbliżenia.
    // Trzyma je service worker, więc gdy go jeszcze nie ma, czekają do następnego razu.
    const plate = printFor(vaults.find((v) => v.id === t.vaultId)?.slug).frames[0]!;
    for (const src of [t.imageUrl, printSrc(plate)]) {
      if (!src?.startsWith("/") || packed.has(src)) continue;
      if (!navigator.serviceWorker?.controller) continue;
      if (await fetch(src).then((r) => r.ok, () => false)) remember(src);
    }
    if (packed.has(t.id)) continue;
    await loadTopicMaterial(uid, t.id);
    remember(t.id);
  }

  const questions = pickErrata(errors).flatMap((e) =>
    e.questionId && !packed.has(e.questionId) ? [e.questionId] : []
  );
  if (signal.aborted || questions.length === 0) return;
  await loadQuestionsById(questions);
  questions.forEach(remember);
}
