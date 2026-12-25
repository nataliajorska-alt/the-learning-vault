/** Szkic tematu w edytorze: zamiana między bazą, propozycją AI i formularzem,
 *  oraz sprawdzenie, czego brakuje, zanim pytanie trafi do sesji. Bez Firestore. */

import { isClosed, OPTION_LETTERS } from "./question-format";
import type { Question, QuestionType, SalonPhrase, Topic } from "./types";

export interface QuestionPayload {
  type: QuestionType;
  text: string;
  options: string[] | null;
  correctAnswer: string | number;
  explanation: string;
  skill?: string;
}

/** Temat gotowy do zapisania: z szablonu, od AI albo z formularza. */
export interface TopicPayload {
  title: string;
  summary: string;
  theory: string;
  learningPoints?: string[];
  questions: QuestionPayload[];
  salon: { short: string; expand: string; trap: string } | null;
  /** adres https albo plik z public/, np. /art/mona-lisa.jpg */
  imageUrl?: string;
  imageCaption?: string;
}

export interface QuestionDraft {
  /** stały klucz na ekranie */
  key: string;
  /** null = pytania nie ma jeszcze w bazie */
  id: string | null;
  type: QuestionType;
  text: string;
  /** opcje zostają też po zmianie typu, żeby można było wrócić bez strat */
  options: string[];
  right: number;
  answer: string;
  explanation: string;
  skill: string;
  /** do usunięcia przy zapisie; do tego czasu można przywrócić */
  removed: boolean;
}

export interface TopicDraft {
  title: string;
  summary: string;
  theory: string;
  /** surowy tekst, po jednym pojęciu w linii */
  concepts: string;
  imageUrl: string;
  imageCaption: string;
  questions: QuestionDraft[];
  salon: { short: string; expand: string; trap: string };
}

export const MAX_CONCEPTS = 6;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

let counter = 0;
const newKey = () => `q${++counter}`;

export function newQuestion(type: QuestionType = "abc"): QuestionDraft {
  return {
    key: newKey(),
    id: null,
    type,
    text: "",
    options: ["", "", ""],
    right: 0,
    answer: "",
    explanation: "",
    skill: "",
    removed: false,
  };
}

export function emptyDraft(): TopicDraft {
  return {
    title: "",
    summary: "",
    theory: "",
    concepts: "",
    imageUrl: "",
    imageCaption: "",
    questions: [],
    salon: { short: "", expand: "", trap: "" },
  };
}

function toQuestionDraft(q: QuestionPayload, id: string | null): QuestionDraft {
  const closed = isClosed(q);
  return {
    ...newQuestion(q.type),
    id,
    text: q.text ?? "",
    options: q.options && q.options.length > 0 ? [...q.options] : ["", "", ""],
    right: closed ? Number(q.correctAnswer) || 0 : 0,
    answer: closed ? "" : String(q.correctAnswer ?? ""),
    explanation: q.explanation ?? "",
    skill: q.skill ?? "",
  };
}

export function draftFromPayload(p: TopicPayload): TopicDraft {
  return {
    title: p.title,
    summary: p.summary,
    theory: p.theory,
    concepts: (p.learningPoints ?? []).join("\n"),
    imageUrl: p.imageUrl ?? "",
    imageCaption: p.imageCaption ?? "",
    questions: p.questions.map((q) => toQuestionDraft(q, null)),
    salon: p.salon ? { ...p.salon } : { short: "", expand: "", trap: "" },
  };
}

export function draftFromTopic(
  topic: Topic,
  questions: readonly Question[],
  phrase: SalonPhrase | null
): TopicDraft {
  return {
    title: topic.title ?? "",
    summary: topic.summary ?? "",
    theory: topic.theory ?? "",
    concepts: (topic.learningPoints ?? []).join("\n"),
    imageUrl: topic.imageUrl ?? "",
    imageCaption: topic.imageCaption ?? "",
    questions: questions.map((q) => toQuestionDraft(q, q.id)),
    salon: {
      short: phrase?.short ?? "",
      expand: phrase?.expand ?? "",
      trap: phrase?.trap ?? "",
    },
  };
}

export function parseConcepts(raw: string): string[] {
  const all = raw
    .split(/\n|,/)
    .map((p) => p.trim())
    .filter(Boolean);
  return [...new Set(all)].slice(0, MAX_CONCEPTS);
}

/** Czego brakuje pytaniu, żeby dało się na nie odpowiedzieć. null = komplet. */
export function questionProblem(q: QuestionDraft): string | null {
  if (q.removed) return null;
  if (!q.text.trim()) return "Wpisz treść pytania.";
  if (!isClosed(q)) {
    return q.answer.trim() ? null : "Wpisz wzorcową odpowiedź.";
  }
  const filled = q.options.map((o) => o.trim()).filter(Boolean);
  if (filled.length < MIN_OPTIONS) return "Dodaj co najmniej dwie odpowiedzi.";
  if (new Set(filled.map((o) => o.toLowerCase())).size < filled.length) {
    return "Dwie odpowiedzi są takie same.";
  }
  if (!q.options[q.right]?.trim()) return "Zaznacz, która odpowiedź jest dobra.";
  return null;
}

/** Pierwszy brak w całym szkicu, z miejscem, do którego trzeba przejść. */
export function draftProblem(
  d: TopicDraft
): { where: "title" | "questions" | string; text: string } | null {
  if (!d.title.trim()) return { where: "title", text: "Nadaj tematowi tytuł." };
  const active = d.questions.filter((q) => !q.removed);
  if (active.length === 0) {
    return {
      where: "questions",
      text: "Dodaj choć jedno pytanie. Bez pytań temat nie wejdzie do powtórek.",
    };
  }
  for (const [i, q] of active.entries()) {
    const text = questionProblem(q);
    if (text) return { where: q.key, text: `Pytanie ${i + 1}. ${text}` };
  }
  return null;
}

export function toQuestionPayload(q: QuestionDraft): QuestionPayload {
  const base = {
    type: q.type,
    text: q.text.trim(),
    explanation: q.explanation.trim(),
    skill: q.skill.trim(),
  };
  if (!isClosed(q)) return { ...base, options: null, correctAnswer: q.answer.trim() };
  // Puste opcje odpadają, więc numer dobrej trzeba policzyć od nowa.
  const kept = q.options
    .map((o, i) => ({ text: o.trim(), right: i === q.right }))
    .filter((o) => o.text);
  return {
    ...base,
    options: kept.map((o) => o.text),
    correctAnswer: Math.max(0, kept.findIndex((o) => o.right)),
  };
}

export function toPayload(d: TopicDraft): TopicPayload {
  return {
    title: d.title.trim(),
    summary: d.summary.trim(),
    theory: d.theory.trim(),
    learningPoints: parseConcepts(d.concepts),
    questions: d.questions.filter((q) => !q.removed).map(toQuestionPayload),
    salon: d.salon.short.trim()
      ? {
          short: d.salon.short.trim(),
          expand: d.salon.expand.trim(),
          trap: d.salon.trap.trim(),
        }
      : null,
    imageUrl: d.imageUrl.trim(),
    imageCaption: d.imageCaption.trim(),
  };
}

/** Szkic z kopii ma klucze z poprzedniej wizyty. Nadajemy nowe, żeby nie
 *  zderzyły się z pytaniami dodanymi już teraz. */
export function withKeys(
  d: TopicDraft,
  known: (q: QuestionDraft) => string | undefined = () => undefined
): TopicDraft {
  return {
    ...d,
    questions: d.questions.map((q) => ({ ...q, key: known(q) ?? newKey() })),
  };
}

export function isEmptyDraft(d: TopicDraft): boolean {
  return sameDraft({ ...d, questions: [] }, emptyDraft()) && d.questions.length === 0;
}

export function sameDraft(a: TopicDraft, b: TopicDraft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// --- propozycja od AI --------------------------------------------------------

const TYPE_ALIASES: Record<string, QuestionType> = {
  abc: "abc",
  multiple_choice: "abc",
  choice: "abc",
  fill: "fill",
  fill_in: "fill",
  fill_blank: "fill",
  fill_in_the_blank: "fill",
  open: "open",
  open_ended: "open",
  essay: "open",
  short_answer: "open",
  spot_error: "spot_error",
  find_error: "spot_error",
  error: "spot_error",
  spot: "spot_error",
  translate: "translate",
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Numer dobrej opcji. Model bywa dosłowny i zamiast numeru podaje treść opcji
 *  albo literę, a wtedy goły `Number()` po cichu wskazałby pierwszą. */
function rightOption(raw: unknown, options: readonly string[]): number {
  if (typeof raw === "number") return raw;
  const text = str(raw).trim();
  if (/^\d+$/.test(text)) return Number(text);
  const same = options.findIndex((o) => o.trim().toLowerCase() === text.toLowerCase());
  if (same >= 0) return same;
  const letter = /^[a-i]$/i.test(text) ? OPTION_LETTERS.indexOf(text.toUpperCase()) : -1;
  return letter; // -1 zostawia pytanie bez zaznaczonej odpowiedzi i edytor o nią poprosi
}

/** Odpowiedź modelu zamieniona w szkic. null, gdy brakuje podstaw. */
export function draftFromSuggestion(raw: unknown): TopicDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!str(r.title) || !str(r.theory)) return null;

  const questions = (Array.isArray(r.questions) ? r.questions : []).flatMap(
    (item: unknown): QuestionDraft[] => {
      if (!item || typeof item !== "object") return [];
      const q = item as Record<string, unknown>;
      const type = TYPE_ALIASES[str(q.type).toLowerCase().replace(/[-\s]/g, "_")];
      if (!type) return [];
      const options = Array.isArray(q.options) ? q.options.map(str) : [];
      const closed = isClosed({ type });
      return [
        {
          ...newQuestion(type),
          text: str(q.text),
          options: options.length > 0 ? options : ["", "", ""],
          right: closed ? rightOption(q.correctAnswer, options) : 0,
          answer: closed ? "" : String(q.correctAnswer ?? ""),
          explanation: str(q.explanation),
          skill: str(q.skill),
        },
      ];
    }
  );

  const salon = (r.salon ?? {}) as Record<string, unknown>;
  return {
    ...emptyDraft(),
    title: str(r.title),
    summary: str(r.summary),
    theory: str(r.theory),
    concepts: (Array.isArray(r.learningPoints) ? r.learningPoints.map(str) : [])
      .filter(Boolean)
      .slice(0, MAX_CONCEPTS)
      .join("\n"),
    questions,
    salon: { short: str(salon.short), expand: str(salon.expand), trap: str(salon.trap) },
  };
}

/** Nazwa sekcji jako część adresu: „Historia sztuki" → „historia-sztuki". */
export function slugify(name: string, taken: readonly string[] = []): string {
  const base =
    name
      .toLowerCase()
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "sekcja";
  let slug = base;
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`;
  return slug;
}
