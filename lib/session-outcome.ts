/** Wynik sesji: co wyszło w każdym temacie i kiedy do niego wrócić. */

import {
  applySrs,
  isEarlyReview,
  nextCorrectMasters,
  sessionVerdict,
  type SrsUpdate,
  type Verdict,
} from "./spaced-repetition";
import type { Topic } from "./types";

export interface SessionAnswer {
  questionId: string;
  topicId: string;
  /** odpowiedź: treść, a w pytaniach zamkniętych oryginalny numer opcji */
  answer: string;
  verdict: Verdict;
  /** sekundy */
  timeTaken: number;
}

export interface TopicOutcome {
  topic: Topic;
  verdict: Verdict;
  attempted: number;
  /** częściowe liczą się jako trafione, tak jak w statystykach */
  correct: number;
  after: SrsUpdate;
  /** powtórka przed terminem: termin liczony od dziś, bez wydłużania odstępu */
  early: boolean;
  justMastered: boolean;
  /** jedna udana powtórka w terminie dzieli temat od opanowania */
  oneAway: boolean;
}

export const countsAsCorrect = (v: Verdict): boolean => v !== "wrong";

export function sessionOutcomes(
  /** stan tematów sprzed sesji */
  topics: readonly Topic[],
  answers: readonly SessionAnswer[],
  now: Date = new Date()
): TopicOutcome[] {
  const out: TopicOutcome[] = [];
  for (const topic of topics) {
    const mine = answers.filter((a) => a.topicId === topic.id);
    if (mine.length === 0) continue;
    const verdict = sessionVerdict(mine.map((a) => a.verdict));
    const correct = mine.filter((a) => countsAsCorrect(a.verdict)).length;
    const state = {
      ...topic,
      totalAttempts: (topic.totalAttempts ?? 0) + mine.length,
      totalCorrect: (topic.totalCorrect ?? 0) + correct,
    };
    const after = applySrs(state, verdict, now);
    const justMastered = topic.status !== "mastered" && after.status === "mastered";
    out.push({
      topic,
      verdict,
      attempted: mine.length,
      correct,
      after,
      early: isEarlyReview(topic, now),
      justMastered,
      oneAway: !justMastered && nextCorrectMasters({ ...state, ...after }),
    });
  }
  return out;
}

/** Punkty dla Projektu 30: podstawa za domkniętą sesję i po jednym za trafienie. */
export function sessionXp(answers: readonly SessionAnswer[]): number {
  const correct = answers.filter((a) => countsAsCorrect(a.verdict)).length;
  const base = answers.length <= 3 ? 10 : 25;
  return base + Math.min(correct, 8);
}

/** Cofa sumy tematu o odpowiedzi już zapisane w tej sesji. Po odświeżeniu strony
 *  baza je zna, a `sessionOutcomes` doliczyłoby je drugi raz. */
export function rewindTotals(
  topic: Topic,
  committed: readonly SessionAnswer[]
): Topic {
  const mine = committed.filter((a) => a.topicId === topic.id);
  if (mine.length === 0) return topic;
  return {
    ...topic,
    totalAttempts: Math.max(0, (topic.totalAttempts ?? 0) - mine.length),
    totalCorrect: Math.max(
      0,
      (topic.totalCorrect ?? 0) -
        mine.filter((a) => countsAsCorrect(a.verdict)).length
    ),
  };
}
