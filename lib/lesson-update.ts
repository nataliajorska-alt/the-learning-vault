/** Poprawki z biblioteki dla lekcji zapisanych na koncie. Dodana lekcja to kopia,
 *  więc poprawiona wersja sama do niej nie trafi. Podmieniamy tylko pytania, które
 *  co do słowa zgadzają się ze starą wersją. Zmienione ręcznie nie pasują do żadnej
 *  i zostają, jakie są. */

import { correctAnswerText, erratumWrongText } from "./question-format";
import type { Question, QuestionVersion, Topic, VaultError } from "./types";

type Versioned = QuestionVersion & Pick<Question, "text">;

export interface LessonChange {
  topic: Topic;
  /** pytanie, jakie jest teraz */
  question: Question;
  /** wersja do zapisania */
  next: QuestionVersion;
  /** Errata ma własną kopię odpowiedzi i wyjaśnienia */
  errata: { id: string; change: Partial<VaultError> }[];
}

export function versionOf(q: QuestionVersion): QuestionVersion {
  return {
    type: q.type,
    options: q.options ?? null,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation ?? "",
  };
}

/** Skrót pytania. Bez `skill`, bo edytor dopisuje pustą etykietę. */
export function fingerprint(q: Versioned): string {
  const parts = [q.type, q.text, String(q.correctAnswer), q.explanation ?? "", ...(q.options ?? [])];
  return hash53(parts.map((p) => p.replace(/\s+/g, " ").trim()).join("\n"));
}

/** cyrb53: krótki skrót, przy kilku tysiącach pytań bez realnej szansy na pomyłkę. */
function hash53(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export function planUpdate(opts: {
  /** wszystkie pytania z biblioteki, w obecnej wersji */
  library: readonly Versioned[];
  /** skrót starej wersji pytania i skrót tej, która ją zastąpiła */
  replaced: Readonly<Record<string, string>>;
  topics: readonly Topic[];
  questions: readonly Question[];
  errata: readonly VaultError[];
}): {
  /** pytania, na które czeka poprawka */
  fixes: LessonChange[];
  /** już poprawione, które da się cofnąć do poprzedniej wersji */
  undoable: LessonChange[];
} {
  const { library, replaced, topics, questions, errata } = opts;
  const current = new Map(library.map((q) => [fingerprint(q), q]));
  const byId = new Map(topics.map((t) => [t.id, t]));
  const fixes: LessonChange[] = [];
  const undoable: LessonChange[] = [];

  for (const question of questions) {
    const topic = byId.get(question.topicId);
    if (!topic) continue;
    const now = fingerprint(question);
    const fixed = current.get(replaced[now] ?? "");
    const entries = errata.filter((e) => e.questionId === question.id);
    if (fixed) {
      fixes.push(change(topic, question, fixed, entries));
    } else if (question.previous && current.has(now)) {
      undoable.push(change(topic, question, question.previous, entries));
    }
  }
  return { fixes, undoable };
}

function change(
  topic: Topic,
  question: Question,
  to: QuestionVersion,
  entries: readonly VaultError[]
): LessonChange {
  const next = versionOf(to);
  return {
    topic,
    question,
    next,
    errata: entries.map((e) => {
      // Najstarsze wpisy trzymają numer opcji. Pod tym numerem stanie zaraz inny
      // tekst, więc zapisujemy słowami to, co wtedy zostało wybrane.
      const wrong = erratumWrongText(e, question);
      const numbered = wrong !== null && wrong !== e.wrongVersion.trim();
      return {
        id: e.id,
        change: { ...copyIn(question, next), ...(numbered ? { wrongVersion: wrong } : {}) },
      };
    }),
  };
}

const copyIn = (question: Question, version: QuestionVersion) => ({
  correctVersion: correctAnswerText({ ...question, ...version }),
  context: version.explanation,
});

/** Ta sama zmiana w drugą stronę: do cofnięcia zaraz po zapisie. */
export function reversed({ topic, question, next, errata }: LessonChange): LessonChange {
  const before = versionOf(question);
  return {
    topic,
    question: { ...question, ...next, previous: before },
    next: before,
    errata: errata.map(({ id }) => ({ id, change: copyIn(question, before) })),
  };
}

export interface ChangedLesson {
  topic: Topic;
  changes: LessonChange[];
}

/** Zmiany ułożone lekcjami, alfabetycznie, a w lekcji w kolejności pytań. */
export function byLesson(changes: readonly LessonChange[]): ChangedLesson[] {
  const lessons = new Map<string, ChangedLesson>();
  for (const c of changes) {
    const lesson = lessons.get(c.topic.id) ?? { topic: c.topic, changes: [] };
    lesson.changes.push(c);
    lessons.set(c.topic.id, lesson);
  }
  const out = [...lessons.values()];
  out.forEach((l) => l.changes.sort((a, b) => (a.question.order ?? 0) - (b.question.order ?? 0)));
  return out.sort((a, b) => a.topic.title.localeCompare(b.topic.title, "pl"));
}

/** Spis zastąpionych wersji po kolejnej poprawce w bibliotece. Starsze wersje
 *  przeskakują od razu na najnowszą, a przywrócona znika ze spisu. */
export function recordReplaced(
  replaced: Readonly<Record<string, string>>,
  pairs: readonly (readonly [from: string, to: string])[]
): Record<string, string> {
  const latest = new Map(pairs.filter(([from, to]) => from !== to));
  return Object.fromEntries(
    Object.entries({ ...replaced, ...Object.fromEntries(latest) })
      .map(([from, to]) => [from, latest.get(to) ?? to] as const)
      .filter(([from, to]) => from !== to)
      .sort(([a], [b]) => (a < b ? -1 : 1))
  );
}
