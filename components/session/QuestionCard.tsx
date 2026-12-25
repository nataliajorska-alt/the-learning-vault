"use client";

/** Jedno pytanie od zadania do werdyktu. Używają go sesja nauki i powtórka
 *  Erraty, więc sprawdzanie odpowiedzi wygląda i działa wszędzie tak samo. */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Check, ChevronRight, CircleSlash2, X } from "lucide-react";
import { SpeakButton } from "@/components/ui/SpeakButton";
import { Tailpiece } from "@/components/ui/Print";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { checkClosed, checkTyped, type Closeness } from "@/lib/answer-check";
import {
  aiFailureText,
  explainWrongAnswer,
  gradeOpenAnswer,
  type AiFailure,
} from "@/lib/ai-client";
import {
  correctAnswerText,
  givenAnswerText,
  isClosed,
  isTyped,
  OPTION_LETTERS,
  questionTask,
  SPOT_ERROR_HEADING,
} from "@/lib/question-format";
import { isTurning, turnPage } from "@/lib/page-turn";
import type { Plate } from "@/lib/prints";
import { optionOrder } from "@/lib/study-plan";
import { tidy } from "@/lib/typography";
import type { Verdict } from "@/lib/spaced-repetition";
import type { Question } from "@/lib/types";

export interface Resolution {
  /** treść odpowiedzi, a w pytaniach zamkniętych oryginalny numer opcji */
  answer: string;
  verdict: Verdict;
  /** uwaga z oceny AI do odpowiedzi otwartej */
  feedback: string | null;
  timeTaken: number;
}

interface Props {
  question: Question;
  /** ziarno sesji: ustala kolejność opcji */
  seed: string;
  vaultName: string;
  vaultIcon: string;
  /** rycina na stronie obok, dopóki nie ma na niej notatki */
  plate: Plate;
  /** kod języka wymowy w sekcjach językowych */
  speakLang: string | null;
  /** odpowiedź przywrócona po odświeżeniu strony */
  initial: Resolution | null;
  /** odpowiedź zapisana na dobre: nie da się już zmienić werdyktu */
  locked?: boolean;
  nextLabel: string;
  onResolve: (r: Resolution) => void;
  onNext: () => void;
  /** dodatkowe zdanie pod werdyktem, np. postęp w Erracie */
  aside?: (r: Resolution) => ReactNode;
  /** treść pod „Pokaż teorię" po błędzie */
  theory?: ReactNode;
  /** zdanie na pustej stronie przed odpowiedzią */
  hint?: string | null;
}

type Stage = "asking" | "grading" | "self" | "answered";

/** Po dwukropku zawsze stoi poprawna odpowiedź albo jej uzasadnienie. */
const VERDICT_TITLE: Record<Verdict, string> = {
  correct: "Tak. To samo.",
  partial: "Częściowo. Tu jest sedno:",
  wrong: "Nie. Tu jest sedno:",
};

export function VerdictIcon({
  verdict,
  className = "w-5 h-5",
}: {
  verdict: Verdict;
  className?: string;
}) {
  const cls = `${className} is-${verdict}`;
  if (verdict === "correct") return <Check className={cls} strokeWidth={2.5} aria-hidden />;
  if (verdict === "partial") return <CircleSlash2 className={cls} strokeWidth={2} aria-hidden />;
  return <X className={cls} strokeWidth={2.5} aria-hidden />;
}

export function QuestionCard({
  question,
  seed,
  vaultName,
  vaultIcon,
  plate,
  speakLang,
  initial,
  locked = false,
  nextLabel,
  onResolve,
  onNext,
  aside,
  theory,
  hint,
}: Props) {
  const [stage, setStage] = useState<Stage>(initial ? "answered" : "asking");
  const [result, setResult] = useState<Resolution | null>(initial);
  const [draft, setDraft] = useState(
    initial && !isClosed(question) ? initial.answer : ""
  );
  const [closeness, setCloseness] = useState<Closeness | null>(null);
  const [aiDown, setAiDown] = useState<AiFailure | null>(null);
  const [slow, setSlow] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [noteLoading, setNoteLoading] = useState(false);
  /** werdykt sprzed „Zalicz mimo to", żeby dało się to cofnąć */
  const [overruled, setOverruled] = useState<Resolution | null>(null);

  const [cameWithPage] = useState(isTurning);
  const shownAt = useRef(Date.now());
  const answeredAt = useRef(0);
  const leaving = useRef(false);
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const verdictBox = useRef<HTMLElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const headingId = useId();

  const order = useMemo(() => optionOrder(question, seed), [question, seed]);
  const options = question.options ?? [];

  // Nowe pytanie: od góry strony, z fokusem tam, gdzie zaczyna się praca.
  // Na dotyku nie otwieramy klawiatury, bo zasłoniłaby treść pytania.
  useEffect(() => {
    window.scrollTo({ top: 0 });
    const precise = window.matchMedia("(pointer: fine)").matches;
    if (!initial && precise && field.current) {
      field.current.focus({ preventScroll: true });
    } else {
      heading.current?.focus({ preventScroll: true });
    }
    return () => request.current?.abort();
    // karta żyje tyle, co jedno pytanie (key={question.id})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Werdykt ma być widoczny od razu, także na telefonie, gdzie ląduje pod
  // odpowiedziami. Przewijamy tylko tyle, ile trzeba.
  useLayoutEffect(() => {
    if (stage !== "answered" && stage !== "self") return;
    const box = verdictBox.current;
    if (!box) return;
    if (stage === "answered") nextButton.current?.focus({ preventScroll: true });
    const r = box.getBoundingClientRect();
    const bottom = window.innerHeight - 104;
    if (r.bottom > bottom) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({
        top: Math.min(r.bottom - bottom, r.top - 84),
        behavior: calm ? "auto" : "smooth",
      });
    }
  }, [stage]);

  const settle = useCallback(
    (answer: string, verdict: Verdict, feedback: string | null = null) => {
      const r: Resolution = {
        answer,
        verdict,
        feedback,
        timeTaken: Math.max(1, Math.round((Date.now() - shownAt.current) / 1000)),
      };
      answeredAt.current = Date.now();
      setResult(r);
      setStage("answered");
      onResolve(r);
      return r;
    },
    [onResolve]
  );

  /** Uwaga do konkretnego błędu dochodzi w tle. Wyjaśnienie z bazy jest na
   *  ekranie od razu, więc nikt na nią nie czeka. */
  const askForNote = useCallback(
    async (answer: string) => {
      const ctrl = new AbortController();
      request.current = ctrl;
      setNoteLoading(true);
      const text = await explainWrongAnswer(
        {
          question: question.text,
          questionType: question.type,
          modelAnswer: correctAnswerText(question),
          userAnswer: givenAnswerText(question, answer),
          explanation: question.explanation || correctAnswerText(question),
          skill: question.skill,
        },
        ctrl.signal
      );
      if (ctrl.signal.aborted) return;
      setNoteLoading(false);
      setNote(text);
    },
    [question]
  );

  const pick = useCallback(
    (index: number) => {
      if (stage !== "asking") return;
      const verdict = checkClosed(question, index);
      settle(String(index), verdict);
      if (verdict === "wrong") void askForNote(String(index));
    },
    [stage, question, settle, askForNote]
  );

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const answer = draft.trim();
    if (stage !== "asking" || !answer) return;

    if (isTyped(question)) {
      const checked = checkTyped(answer, String(question.correctAnswer));
      setCloseness(checked.closeness);
      settle(answer, checked.verdict);
      // przy literówce wyjaśnienie AI nic nie wnosi
      if (checked.verdict === "wrong" && checked.closeness === "off") {
        void askForNote(answer);
      }
      return;
    }

    setStage("grading");
    const ctrl = new AbortController();
    request.current = ctrl;
    const timer = setTimeout(() => setSlow(true), 4000);
    const graded = await gradeOpenAnswer(
      {
        question: question.text,
        modelAnswer: String(question.correctAnswer),
        userAnswer: answer,
      },
      ctrl.signal
    );
    clearTimeout(timer);
    setSlow(false);
    if (graded.ok) {
      settle(answer, graded.data.verdict, graded.data.feedback);
      return;
    }
    if (graded.reason === "aborted") return;
    setAiDown(graded.reason);
    setStage("self");
  }

  function gradeMyself() {
    request.current?.abort();
    setSlow(false);
    setAiDown(null);
    setStage("self");
  }

  function giveUp() {
    if (stage !== "asking") return;
    settle("", "wrong");
  }

  function overrule() {
    if (!result) return;
    request.current?.abort();
    setNoteLoading(false);
    setOverruled(result);
    const next = { ...result, verdict: "correct" as Verdict };
    setResult(next);
    onResolve(next);
  }

  function undoOverrule() {
    if (!overruled) return;
    setResult(overruled);
    onResolve(overruled);
    setOverruled(null);
  }

  const next = useCallback(() => {
    // przytrzymany Enter z pola odpowiedzi nie może przeskoczyć werdyktu
    if (leaving.current || Date.now() - answeredAt.current < 350) return;
    leaving.current = true;
    turnPage(() => {
      leaving.current = false;
      onNext();
    });
  }, [onNext]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      // Pod powiększoną ryciną pytanie czeka: klawisze należą do okna na wierzchu.
      if (document.querySelector("dialog[open]")) return;
      const el = e.target as HTMLElement | null;
      const onControl = !!el?.closest("input, textarea, button, a, summary, select");
      if (stage === "answered") {
        if (e.key === "Enter" && !onControl) {
          e.preventDefault();
          next();
        }
        return;
      }
      if (stage !== "asking" || !isClosed(question)) return;
      if (el?.closest("input, textarea")) return;
      const n = /^[1-9]$/.test(e.key)
        ? Number(e.key) - 1
        : /^[a-i]$/i.test(e.key)
        ? e.key.toLowerCase().charCodeAt(0) - 97
        : -1;
      if (n >= 0 && n < order.length) {
        e.preventDefault();
        pick(order[n]!);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, question, order, pick, next]);

  const spotError = question.type === "spot_error";
  const headingText = spotError ? SPOT_ERROR_HEADING : tidy(question.text);
  const long = headingText.length > 110;
  const gaveUp = result !== null && result.answer === "" && !overruled;
  const correctText = tidy(correctAnswerText(question));
  const explanation = tidy(question.explanation ?? "");
  // W pytaniu zamkniętym poprawna odpowiedź jest zaznaczona na liście tuż obok.
  // Powtarzamy ją tam, gdzie warto ją usłyszeć, i tam, gdzie nie ma uzasadnienia.
  const showAnswer =
    question.type === "open" ||
    overruled !== null ||
    (result !== null &&
      result.verdict !== "correct" &&
      (!isClosed(question) || speakLang !== null || !explanation));
  const title = !result ? "" : gaveUp ? "Tu jest sedno:" : VERDICT_TITLE[result.verdict];

  const announcement = !result
    ? stage === "grading"
      ? "Odpowiedź jest oceniana."
      : ""
    : `${title} ${result.verdict === "correct" ? "" : `${correctText}.`} ${explanation}`;

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <section className="ses-page" aria-labelledby={headingId}>
        <div className={cameWithPage ? undefined : "ses-enter"}>
          <h1
            id={headingId}
            ref={heading}
            tabIndex={-1}
            className={`ses-question ${long ? "is-long" : ""}`}
          >
            {headingText}
          </h1>
          {spotError && <blockquote className="ses-quote">{tidy(question.text)}</blockquote>}

          {isClosed(question) ? (
            <div role="group" aria-labelledby={headingId}>
              {!spotError && <span className="ses-task">{questionTask(question)}</span>}
              <div className={`ses-options ${spotError ? "mt-4" : ""}`}>
                {order.map((original, position) => {
                  const right = original === Number(question.correctAnswer);
                  const picked =
                    result !== null &&
                    result.answer !== "" &&
                    Number(result.answer) === original;
                  const state =
                    stage !== "answered"
                      ? ""
                      : right
                      ? "is-right"
                      : picked
                      ? "is-picked-wrong"
                      : "is-idle";
                  return (
                    <button
                      key={original}
                      type="button"
                      disabled={stage !== "asking"}
                      onClick={() => pick(original)}
                      className={`ses-option ${state}`}
                    >
                      <span className="ses-letter" aria-hidden>
                        {OPTION_LETTERS[position]}
                      </span>
                      <span>{tidy(options[original] ?? "")}</span>
                      {state === "is-right" && (
                        <Check
                          className="w-5 h-5 is-right-icon"
                          strokeWidth={2.5}
                          aria-label="poprawna odpowiedź"
                        />
                      )}
                      {state === "is-picked-wrong" && (
                        <X
                          className="w-5 h-5 is-wrong-icon"
                          strokeWidth={2.5}
                          aria-label="twoja odpowiedź, błędna"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={submit}>
              <label className="ses-task" htmlFor={`${headingId}-field`}>
                {questionTask(question)}
              </label>
              {question.type === "open" ? (
                <textarea
                  ref={field}
                  id={`${headingId}-field`}
                  className="ses-input"
                  value={draft}
                  readOnly={stage !== "asking"}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
                  }}
                  placeholder="Jedno lub dwa zdania wystarczą"
                />
              ) : (
                <input
                  ref={field}
                  id={`${headingId}-field`}
                  className="ses-input"
                  value={draft}
                  readOnly={stage !== "asking"}
                  onChange={(e) => setDraft(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                />
              )}
              {stage === "asking" && (
                <div className="ses-row">
                  <button type="submit" className="btn-primary" disabled={!draft.trim()}>
                    Sprawdź odpowiedź
                  </button>
                  <button type="button" className="ses-quiet" onClick={giveUp}>
                    Nie wiem, pokaż odpowiedź
                  </button>
                </div>
              )}
              {stage === "grading" && (
                <div className="ses-row">
                  <p className="ses-waiting ses-actions-note">
                    Bibliotekarz czyta odpowiedź…
                  </p>
                  {slow && (
                    <button type="button" className="ses-quiet" onClick={gradeMyself}>
                      Nie czekam, ocenię samodzielnie
                    </button>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
      </section>

      <section className="ses-page" aria-label="Notatka do pytania">
        {(stage === "asking" || stage === "grading") && (
          <div className="ses-idle">
            <Tailpiece
              plate={plate}
              fallback={
                <div className="ses-plate">
                  <VaultIcon name={vaultIcon} className="w-16 h-16" />
                  <span className="ses-plate-name">{vaultName}</span>
                </div>
              }
            />
            <div className="ses-idle-foot">
              {hint && <p className="ses-idle-hint">{hint}</p>}
              <p className="ses-idle-hint">
                {isClosed(question) ? (
                  <>
                    Klawisze <kbd>1</kbd> do <kbd>{order.length}</kbd> wybierają
                    odpowiedź, <kbd>Enter</kbd> przechodzi dalej.
                  </>
                ) : question.type === "open" ? (
                  <>
                    <kbd>Ctrl</kbd> + <kbd>Enter</kbd> oddaje odpowiedź.
                  </>
                ) : (
                  <>
                    <kbd>Enter</kbd> sprawdza odpowiedź.
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {stage === "self" && (
          <section ref={verdictBox} className="ses-verdict is-partial ses-enter">
            <h2 className="ses-verdict-title">Porównaj ze wzorem</h2>
            {aiDown && <p className="ses-prose">{aiFailureText(aiDown)}</p>}
            <dl className="ses-answer">
              <dt>Odpowiedź wzorcowa</dt>
              <dd className="is-model">{correctText}</dd>
            </dl>
            <div className="ses-row" role="group" aria-label="Jak poszło?">
              <button
                type="button"
                className="btn-paper"
                onClick={() => settle(draft.trim(), "correct")}
              >
                Zgadza się
              </button>
              <button
                type="button"
                className="btn-paper"
                onClick={() => settle(draft.trim(), "partial")}
              >
                Częściowo
              </button>
              <button
                type="button"
                className="btn-paper"
                onClick={() => settle(draft.trim(), "wrong")}
              >
                Nie to
              </button>
            </div>
          </section>
        )}

        {stage === "answered" && result && (
          <>
            <section
              ref={verdictBox}
              className={`ses-verdict is-${result.verdict} ses-enter`}
            >
              <h2 className="ses-verdict-title">
                {!gaveUp && <VerdictIcon verdict={result.verdict} className="w-7 h-7" />}
                {title}
              </h2>

              {closeness === "accent" && (
                <p className="ses-prose">
                  Zwróć tylko uwagę na pisownię: <strong>{correctText}</strong>.
                </p>
              )}
              {overruled && (
                <p className="ses-prose">
                  Zaliczone na twoje słowo.{" "}
                  {!locked && (
                    <button type="button" className="ses-quiet" onClick={undoOverrule}>
                      Cofnij
                    </button>
                  )}
                </p>
              )}

              {showAnswer && (
                <dl className="ses-answer">
                  <dt>
                    {question.type === "open" ? "Odpowiedź wzorcowa" : "Poprawna odpowiedź"}
                  </dt>
                  <dd className={question.type === "open" ? "is-model" : ""}>
                    {correctText}
                    {speakLang && question.type !== "open" && (
                      <SpeakButton text={correctText} lang={speakLang} />
                    )}
                  </dd>
                </dl>
              )}

              {closeness === "near" && result.verdict === "wrong" && (
                <p className="ses-prose">Bardzo blisko, różni się tylko pisownia.</p>
              )}

              {result.feedback && !overruled && (
                <p className="ses-note">
                  <strong>Bibliotekarz:</strong> {result.feedback}
                </p>
              )}

              {explanation && explanation !== correctText && (
                <p className="ses-prose">{explanation}</p>
              )}

              {noteLoading && (
                <p className="ses-note is-waiting ses-waiting">
                  Bibliotekarz dopisuje uwagę do tej odpowiedzi…
                </p>
              )}
              {note && !overruled && (
                <p className="ses-note ses-enter">
                  <strong>Bibliotekarz:</strong> {note}
                </p>
              )}

              {aside?.(result)}

              {!locked && !overruled && !gaveUp && !isClosed(question) &&
                result.verdict !== "correct" && (
                  <button type="button" className="ses-quiet mt-2" onClick={overrule}>
                    {closeness === "near" ? "To literówka, zalicz" : "Zalicz mimo to"}
                  </button>
                )}

              {theory && result.verdict !== "correct" && (
                <details className="ses-disclosure">
                  <summary>
                    <ChevronRight className="w-4 h-4" aria-hidden />
                    Pokaż teorię
                  </summary>
                  <div className="pb-4">{theory}</div>
                </details>
              )}
            </section>

            <div className="ses-actions">
              <button ref={nextButton} type="button" className="btn-primary" onClick={next}>
                {nextLabel}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
