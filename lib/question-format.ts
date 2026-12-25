/** Jak pokazać pytanie i odpowiedzi po ludzku. Wspólne dla sesji, Erraty
 *  i pytania dnia, żeby każde miejsce mówiło to samo tymi samymi słowami. */

import type { Question, QuestionType } from "./types";

export const OPTION_LETTERS = "ABCDEFGHI";

/** Pytanie z gotowymi opcjami do kliknięcia. */
export function isClosed(q: Pick<Question, "type">): boolean {
  return q.type === "abc" || q.type === "spot_error";
}

/** Pytanie na krótką odpowiedź z klawiatury, sprawdzaną bez AI. */
export function isTyped(q: Pick<Question, "type">): boolean {
  return q.type === "fill" || q.type === "translate";
}

export function correctAnswerText(q: Question): string {
  if (isClosed(q)) {
    return (
      (q.options ?? [])[Number(q.correctAnswer)] ??
      // opcje wybrakowane (zepsute pytanie z AI): wyjaśnienie mówi więcej niż goły indeks
      (q.explanation || String(q.correctAnswer))
    );
  }
  return String(q.correctAnswer).trim() || "nic, luka zostaje pusta";
}

/** Odpowiedź użytkowniczki słowami. W zamkniętych zapisujemy indeks opcji. */
export function givenAnswerText(q: Question, answer: string): string {
  if (!answer.trim()) return "";
  if (isClosed(q)) return (q.options ?? [])[Number(answer)] ?? answer;
  return answer;
}

/** Nagłówek „wskaż błąd". Opcje bywają fragmentem zdania, jego poprawną wersją
 *  albo diagnozą, więc pytanie musi pasować do każdej z nich. */
export const SPOT_ERROR_HEADING = "Co tu nie gra?";

/** Polecenie: co właściwie trzeba zrobić. */
export function questionTask(q: Pick<Question, "type" | "text">): string {
  switch (q.type) {
    case "abc":
      return "Wybierz odpowiedź";
    case "spot_error":
      return "Znajdź błąd";
    case "fill":
      return /_{2,}|…{2,}|\.{4,}/.test(q.text) ? "Uzupełnij lukę" : "Wpisz odpowiedź";
    case "translate":
      return "Przetłumacz";
    case "open":
      return "Odpowiedz własnymi słowami";
  }
}

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  abc: "Wybór",
  spot_error: "Wskaż błąd",
  fill: "Uzupełnij",
  translate: "Przetłumacz",
  open: "Własnymi słowami",
};

/** Starsze wpisy Erraty mają w `wrongVersion` numer opcji zamiast jej treści. */
export function erratumWrongText(
  e: { wrongVersion: string; correctVersion: string },
  question?: Pick<Question, "options"> | null
): string | null {
  const raw = (e.wrongVersion ?? "").trim();
  if (!raw || raw === "(brak)") return null;
  if (/^\d$/.test(raw) && !/^[\d\s.,%]+$/.test(e.correctVersion.trim())) {
    return (
      question?.options?.[Number(raw)] ?? `odpowiedź ${OPTION_LETTERS[Number(raw)] ?? raw}`
    );
  }
  return raw;
}
