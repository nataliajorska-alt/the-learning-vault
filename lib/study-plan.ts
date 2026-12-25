/** Plan sesji: które tematy, które pytania i w jakiej kolejności. Czysta logika,
 *  w pełni powtarzalna dla tego samego ziarna, żeby odświeżenie strony
 *  w trakcie testu nie przetasowało kart. */

import type { Question, Topic } from "./types";
import { isClosed } from "./question-format";
import { buildQueue, toMillis } from "./queue";

/** Miks dnia: tyle tematów… */
export const MIX_TOPICS = 5;
/** …i tyle pytań z całej sesji. */
export const MIX_QUESTIONS = 10;
/** Dzień minimum: trzy pytania z jednego tematu. */
export const MINIMUM_QUESTIONS = 3;

// --- losowość z ziarnem ----------------------------------------------------

function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: mały generator, ta sama sekwencja dla tego samego ziarna. */
export function seededRandom(seed: string): () => number {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], seed: string): T[] {
  const rnd = seededRandom(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// --- kolejność opcji --------------------------------------------------------

/** „Wszystko OK" i podobne: nie wersja odpowiedzi, tylko brak błędu. */
const NO_ERROR =
  /^((nic,? )?((wszystko|zdanie|całość) (jest )?|jest )(ok|dobrze|w porządku|poprawne|się zgadza|gra)|ok|(brak|nie ma) błęd(u|ów))\.?$/i;

/** Opcja, która ma sens tylko na swoim miejscu („wszystkie powyższe", „a i b"). */
const POSITIONAL =
  /(powyższ|poprzedni|wszystkie z\b|^wszystko\b.{0,6}$|żadn[ae] z|^żadn[ae]$|\b[a-d] i [a-d]\b|(odpowied[źz]|opcj[aę]) [a-d]\b)/i;

/** „Oba fragmenty", „wszystkie trzy": hasło o pozostałych opcjach, najwyżej trzy
 *  słowa dalej. „Oba kryzysy wzięły się z długów państw" to już zwykła odpowiedź. */
const COLLECTIVE =
  /^(oba|obie|obydwa|obydwie|oboje|wszystkie (trzy|cztery|odpowiedzi|opcje|wersje|formy|zdania|wymienione))( \S+){0,3}$/i;

/** Kolejność wyświetlania opcji jako lista oryginalnych indeksów. Tasujemy
 *  wszystko, co się da, żeby miejsce nie zdradzało odpowiedzi. „Wszystko OK"
 *  stoi zawsze na końcu, gdziekolwiek zapisał je autor. */
export function optionOrder(question: Question, seed: string): number[] {
  const options = question.options ?? [];
  const natural = options.map((_, i) => i);
  if (!isClosed(question)) return natural;
  const text = [...options, question.text, question.explanation ?? ""];
  if (text.some((t) => /(odpowied[źz]|opcj[aęi]) [A-D]\b/.test(t))) return natural;

  const fits = (i: number, pattern: RegExp) => pattern.test(options[i]!.trim());
  const last = natural.filter((i) => fits(i, NO_ERROR));
  const rest = natural.filter((i) => !last.includes(i));
  const fixed = rest.some((i) => fits(i, POSITIONAL) || fits(i, COLLECTIVE));
  return [...(fixed ? rest : shuffled(rest, `${seed}:${question.id}`)), ...last];
}

// --- wybór pytań -----------------------------------------------------------

export interface QuestionHistory {
  /** ile razy pytanie już padło */
  asked: number;
  /** czy ostatnia odpowiedź była błędna */
  lastWrong: boolean;
  /** kiedy padło ostatnio (ms) */
  lastAt: number;
}

export type HistoryMap = ReadonlyMap<string, QuestionHistory>;

/** Im wyżej, tym bardziej pytanie potrzebuje powtórki. */
function need(
  q: Question,
  history: HistoryMap,
  errata: ReadonlySet<string>,
  now: number
): number {
  if (errata.has(q.id)) return 4;
  const h = history.get(q.id);
  if (!h) return 2; // jeszcze niezadane
  if (h.lastWrong) return 3;
  const days = Math.max(0, (now - h.lastAt) / 86_400_000);
  return Math.min(1.9, days / 30);
}

/** Pytania jednego tematu na tę sesję.
 *  - pierwszy raz: w kolejności autora (od rozpoznawania do własnych słów)
 *  - kolejny raz: kolejność losowa, żeby nie uczyć się układu testu
 *  - z limitem: najpierw te, które ostatnio się nie udały albo dawno nie padły */
export function pickQuestions(
  questions: readonly Question[],
  opts: {
    seed: string;
    fresh: boolean;
    limit?: number | null;
    history?: HistoryMap;
    errata?: ReadonlySet<string>;
    now?: number;
  }
): Question[] {
  const { seed, fresh, limit, now = Date.now() } = opts;
  const history = opts.history ?? new Map();
  const errata = opts.errata ?? new Set<string>();
  const byOrder = [...questions].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if (!limit || limit >= byOrder.length) {
    return fresh ? byOrder : shuffled(byOrder, seed);
  }
  if (fresh) return byOrder.slice(0, limit);

  const tiebreak = seededRandom(`${seed}:pick`);
  const ranked = byOrder
    .map((q) => ({ q, score: need(q, history, errata, now) + tiebreak() * 0.05 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.q);
  return shuffled(ranked, seed);
}

// --- miks dnia -------------------------------------------------------------

/** Tematy do miksu: najpilniejsze powtórki, w miarę możliwości z różnych sekcji.
 *  Nowych tu nie ma, bo do nich najpierw trzeba przeczytać teorię. */
export function pickMixTopics(
  topics: readonly Topic[],
  now = Date.now(),
  max = MIX_TOPICS
): Topic[] {
  const { reviews } = buildQueue(topics, now);
  const picked: Topic[] = [];
  const vaults = new Set<string>();
  for (const t of reviews) {
    if (picked.length >= max) break;
    if (vaults.has(t.vaultId)) continue;
    picked.push(t);
    vaults.add(t.vaultId);
  }
  for (const t of reviews) {
    if (picked.length >= max) break;
    if (!picked.includes(t)) picked.push(t);
  }
  return picked;
}

/** Ile pytań przypada na temat, żeby miks miał około MIX_QUESTIONS kart. */
export function questionsPerTopic(topicCount: number): number {
  if (topicCount <= 0) return 0;
  return Math.min(4, Math.max(2, Math.floor(MIX_QUESTIONS / topicCount)));
}

/** Przeplata pytania różnych tematów: a1 b1 c1 a2 b2 c2. */
export function interleave<T>(groups: readonly (readonly T[])[]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...groups.map((g) => g.length));
  for (let i = 0; i < longest; i++) {
    for (const g of groups) if (g[i] !== undefined) out.push(g[i]!);
  }
  return out;
}

/** Ilu minut spodziewać się po teście (średnio około 45 s na pytanie). */
export function estimateMinutes(questionCount: number): number {
  return Math.max(1, Math.round((questionCount * 45) / 60));
}

// --- wybór tematów na sesję -------------------------------------------------

export interface PlanRequest {
  topicId: string | null;
  mode: "mix" | "errors" | "vault" | "topic";
  vaultSlug: string | null;
  limit: number | null;
}

export type PlanChoice =
  /** jeden temat: nowy z teorią albo powtórka */
  | { kind: "topic"; topic: Topic }
  /** kilka powtórek przeplecionych ze sobą */
  | { kind: "mix"; topics: Topic[] }
  /** nic nie czeka; `next` to najbliższa powtórka przed terminem */
  | { kind: "done"; next: Topic | null }
  /** w puli nie ma żadnego tematu */
  | { kind: "empty" }
  /** adres wskazuje temat albo sekcję, których już nie ma */
  | { kind: "missing" };

export function choosePlan(
  req: PlanRequest,
  topics: readonly Topic[],
  vaults: readonly { id: string; slug: string }[],
  now = Date.now()
): PlanChoice {
  if (req.topicId) {
    const topic = topics.find((t) => t.id === req.topicId);
    return topic ? { kind: "topic", topic } : { kind: "missing" };
  }

  let pool = topics;
  if (req.mode === "vault") {
    const vault = vaults.find((v) => v.slug === req.vaultSlug);
    if (!vault) return { kind: "missing" };
    pool = topics.filter((t) => t.vaultId === vault.id);
  }
  if (pool.length === 0) return { kind: "empty" };

  const { reviews, fresh } = buildQueue(pool, now);
  // Dzień minimum to jeden, najpilniejszy temat.
  if (reviews.length > 1 && !req.limit) {
    return { kind: "mix", topics: pickMixTopics(pool, now) };
  }
  const single = reviews[0] ?? fresh[0];
  if (single) return { kind: "topic", topic: single };

  const next = [...pool].sort(
    (a, b) => toMillis(a.nextReview) - toMillis(b.nextReview)
  )[0];
  return { kind: "done", next: next ?? null };
}
