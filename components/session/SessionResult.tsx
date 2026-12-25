"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  CalendarClock,
  ChevronRight,
  CloudOff,
  Coins,
  Hourglass,
} from "lucide-react";
import { VerdictIcon } from "./QuestionCard";
import { TheoryInline } from "./TheoryReader";
import { Tailpiece } from "@/components/ui/Print";
import { WaxSeal } from "@/components/ui/WaxSeal";
import { reviewDateLabel } from "@/lib/learning-copy";
import { plPlural } from "@/lib/plural";
import { wholePlate, type Print } from "@/lib/prints";
import { correctAnswerText, givenAnswerText } from "@/lib/question-format";
import { sessionVerdict, type Verdict } from "@/lib/spaced-repetition";
import type { SessionAnswer, TopicOutcome } from "@/lib/session-outcome";
import { clip, tidy } from "@/lib/typography";
import type { Question, Topic } from "@/lib/types";

export interface ErrataTally {
  created: number;
  reinforced: number;
  rehabilitated: number;
}

export type XpState = { xp: number; pillar: string; status: "sent" | "failed" } | null;

export interface PracticeTally {
  attempted: number;
  correct: number;
}

/** „3 z 8, 1 częściowo": odpowiedź połowiczna nie udaje dobrej ani złej. */
function tally(verdicts: readonly Verdict[]): string {
  const good = verdicts.filter((v) => v === "correct").length;
  const half = verdicts.filter((v) => v === "partial").length;
  return `${good} z ${verdicts.length}${half > 0 ? `, ${half} częściowo` : ""}`;
}

/** „jutro", „za 3 dni", „za 58 dni (22 lut)" */
function comesBack(o: TopicOutcome): string {
  const n = o.after.interval;
  if (n === 1) return "jutro";
  const days = `za ${n} dni`;
  return n < 14 ? days : `${days} (${reviewDateLabel(o.after.nextReview)})`;
}

const HEADLINE: Record<Verdict, string> = {
  correct: "Zaliczone",
  partial: "Częściowo",
  wrong: "Do powtórki",
};

function scheduleText(o: TopicOutcome): string {
  const when = comesBack(o);
  if (o.justMastered) return `Temat opanowany. Wraca dopiero ${when}.`;
  if (o.early && o.verdict === "correct") {
    return `To była powtórka przed terminem, więc odstęp się nie wydłuża. Następna ${when}.`;
  }
  if (o.verdict === "correct") {
    return `Następna powtórka ${when}.${
      o.oneAway ? " Jeszcze jedna udana w terminie i temat będzie opanowany." : ""
    }`;
  }
  if (o.verdict === "partial") return `Wraca ${when}, żeby domknąć luki.`;
  return `Wraca ${when}. Teoria i chybione pytania są pod ręką.`;
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li>
      {icon}
      <span>{children}</span>
    </li>
  );
}

export function SessionResult({
  print,
  outcomes,
  questions,
  answers,
  errata,
  xp,
  failedWrites,
  offline,
  practice,
  sessionNumber,
  nextUp,
  onPractice,
  onAgain,
}: {
  print: Print;
  outcomes: TopicOutcome[];
  questions: Question[];
  answers: SessionAnswer[];
  errata: ErrataTally;
  xp: XpState;
  failedWrites: number;
  offline: boolean;
  practice: PracticeTally | null;
  sessionNumber: number | null;
  nextUp: { kind: "mix"; count: number } | { kind: "topic"; topic: Topic } | null;
  onPractice: () => void;
  onAgain: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    title.current?.focus({ preventScroll: true });
  }, []);

  const mixed = outcomes.length > 1;
  const correct = answers.filter((a) => a.verdict === "correct").length;
  const partial = answers.filter((a) => a.verdict === "partial").length;
  const verdict = mixed
    ? sessionVerdict(answers.map((a) => a.verdict))
    : outcomes[0]?.verdict ?? "wrong";
  const mastered = outcomes.filter((o) => o.justMastered);
  const missed = answers.length - correct;
  // Najpierw to, do czego warto wrócić, potem reszta.
  const listed = [...answers].sort(
    (a, b) => Number(a.verdict === "correct") - Number(b.verdict === "correct")
  );
  const byId = new Map(questions.map((q) => [q.id, q]));
  const passed = verdict === "correct";

  const primary =
    missed > 0 && !practice ? (
      <button type="button" className="btn-primary" onClick={onPractice}>
        Powtórz chybione ({missed})
      </button>
    ) : nextUp?.kind === "mix" ? (
      <button type="button" className="btn-primary" onClick={onAgain}>
        Następny miks
      </button>
    ) : nextUp?.kind === "topic" ? (
      <Link className="btn-primary" href={`/study/session/new?topic=${nextUp.topic.id}`}>
        Następny temat
      </Link>
    ) : null;

  return (
    <div className="ses-spread has-pinned">
      <section className="ses-page">
        <div className="ses-score">
          {passed && (
            <div className="ses-seal">
              <WaxSeal size={84} tone={mastered.length > 0 ? "gold" : "oxblood"} />
            </div>
          )}
          <div>
            <h1 ref={title} tabIndex={-1} className="ses-title">
              {mastered.length === 1 && !mixed ? "Opanowane" : HEADLINE[verdict]}
            </h1>
            <p
              className="ses-score-num mt-2"
              aria-label={`Dobrze: ${tally(answers.map((a) => a.verdict))}`}
            >
              {correct}
              <span>
                {" "}
                z {answers.length}
                {partial > 0 && `, ${partial} częściowo`}
              </span>
            </p>
          </div>
        </div>

        <ul className="ses-facts">
          {!mixed && outcomes[0] && (
            <Fact icon={<CalendarClock className="w-5 h-5" aria-hidden />}>
              {scheduleText(outcomes[0])}
            </Fact>
          )}
          {mixed && mastered.length > 0 && (
            <Fact icon={<CalendarClock className="w-5 h-5" aria-hidden />}>
              {mastered.length === 1 ? "Opanowany temat" : "Opanowane tematy"}:{" "}
              {mastered.map((o) => o.topic.title).join(", ")}.
            </Fact>
          )}
          {(errata.created > 0 || errata.reinforced > 0 || errata.rehabilitated > 0) && (
            <Fact icon={<BookMarked className="w-5 h-5" aria-hidden />}>
              {errataText(errata)}
            </Fact>
          )}
          {xp?.status === "sent" && (
            <Fact icon={<Coins className="w-5 h-5" aria-hidden />}>
              +{xp.xp} XP w Projekcie 30 ({xp.pillar}).
            </Fact>
          )}
          {xp?.status === "failed" && (
            <Fact icon={<Coins className="w-5 h-5" aria-hidden />}>
              Projekt 30 nie odpowiedział, więc XP za tę sesję nie doszło.
            </Fact>
          )}
          {practice && (
            <Fact icon={<Hourglass className="w-5 h-5" aria-hidden />}>
              Powtórka chybionych: {practice.correct} z {practice.attempted}. Nie zmienia
              terminów, tylko utrwala.
            </Fact>
          )}
          {(missed === 0 || practice) && nextUp?.kind === "topic" && (
            <Fact icon={<ArrowRight className="w-5 h-5" aria-hidden />}>
              Następny w kolejce: {tidy(nextUp.topic.title)}.
            </Fact>
          )}
          {offline && (
            <Fact icon={<CloudOff className="w-5 h-5" aria-hidden />}>
              Nie ma internetu. Wynik czeka na tym urządzeniu i wyśle się sam, gdy wróci
              połączenie.
            </Fact>
          )}
        </ul>

        {failedWrites > 0 && (
          <p className="ses-alert" role="alert">
            Serwer odrzucił{" "}
            {plPlural(failedWrites, "jeden zapis", `${failedWrites} zapisy`, `${failedWrites} zapisów`)}{" "}
            z tej sesji. Część wyniku mogła się nie zachować, więc temat może wrócić
            wcześniej, niż tu widać.
          </p>
        )}

        {mixed && (
          <div className="mt-8">
            <h2 className="ses-h2 mb-4">Tematy z miksu</h2>
            <ul className="ses-list">
              {outcomes.map((o) => (
                <li key={o.topic.id}>
                  <VerdictIcon verdict={o.verdict} />
                  <div>
                    <div className="ses-list-title">{tidy(o.topic.title)}</div>
                    <div className="ses-list-sub">
                      {tally(
                        answers.filter((a) => a.topicId === o.topic.id).map((a) => a.verdict)
                      )}
                      . Wraca {comesBack(o)}.
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="ses-actions is-pinned">
          {primary}
          <Link href="/" className={primary ? "btn-paper" : "btn-primary"}>
            Zakończ
          </Link>
        </div>
        <Tailpiece plate={wholePlate(print)} />
      </section>

      <section className="ses-page">
        <h2 className="ses-h2 mb-4">Odpowiedzi</h2>
        <ul className="ses-list">
          {listed.map((a) => {
            const q = byId.get(a.questionId);
            if (!q) return null;
            const given = givenAnswerText(q, a.answer);
            return (
              <li key={a.questionId}>
                <VerdictIcon verdict={a.verdict} />
                <div className="min-w-0">
                  <div className="ses-list-title">{tidy(q.text)}</div>
                  <div className="ses-list-sub">
                    <b>{clip(tidy(correctAnswerText(q)), 170)}</b>
                    {a.verdict !== "correct" && given && (
                      <>
                        <br />
                        Twoja odpowiedź: {clip(tidy(given), 120)}
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {!mixed && outcomes[0] && verdict !== "correct" && (
          <details className="ses-disclosure">
            <summary>
              <ChevronRight className="w-4 h-4" aria-hidden />
              Przeczytaj teorię jeszcze raz
            </summary>
            <div className="pb-4">
              <TheoryInline topic={outcomes[0].topic} />
            </div>
          </details>
        )}

        {sessionNumber !== null && (
          <p className="ses-actions-note mt-8">To była sesja numer {sessionNumber}.</p>
        )}
      </section>
    </div>
  );
}

function errataText(e: ErrataTally): string {
  const parts: string[] = [];
  if (e.created > 0) {
    parts.push(
      `${e.created} ${plPlural(e.created, "nowe pytanie trafiło", "nowe pytania trafiły", "nowych pytań trafiło")} do Erraty`
    );
  }
  if (e.reinforced > 0) {
    parts.push(
      `${e.reinforced} ${plPlural(e.reinforced, "znane potknięcie się powtórzyło", "znane potknięcia się powtórzyły", "znanych potknięć się powtórzyło")}`
    );
  }
  if (e.rehabilitated > 0) {
    parts.push(
      `${e.rehabilitated} ${plPlural(e.rehabilitated, "pytanie schodzi", "pytania schodzą", "pytań schodzi")} z Erraty po trzech dobrych odpowiedziach z rzędu`
    );
  }
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1) + ".";
}
