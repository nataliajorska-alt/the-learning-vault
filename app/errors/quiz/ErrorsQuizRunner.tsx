"use client";

import "@/components/session/session.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useErrors,
  useLibraryStatus,
  useTopics,
  useUserDoc,
  useVaults,
} from "@/lib/firestore-data";
import { useUser } from "@/lib/auth-context";
import {
  errataAfterAnswer,
  errataEffectText,
  pickErrata,
  questionFromErratum,
  restsToday,
} from "@/lib/errata";
import { plPlural } from "@/lib/plural";
import { plateSequence, preloadPlate } from "@/lib/prints";
import { correctAnswerText, givenAnswerText } from "@/lib/question-format";
import { shuffled } from "@/lib/study-plan";
import type { SessionAnswer } from "@/lib/session-outcome";
import {
  commitErratumAnswer,
  commitSessionEnd,
  loadQuestionsById,
  newSessionId,
} from "@/lib/study-store";
import { clip, tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";
import { langForVaultSlug } from "@/components/ui/SpeakButton";
import {
  QuestionCard,
  VerdictIcon,
  type Resolution,
} from "@/components/session/QuestionCard";
import { SessionClock, SessionFrame } from "@/components/session/SessionFrame";
import { TheoryInline } from "@/components/session/TheoryReader";
import type { Question, VaultError } from "@/lib/types";

interface Item {
  entry: VaultError;
  question: Question;
}

interface Answered {
  item: Item;
  result: Resolution;
  leftErrata: boolean;
}

export function ErrorsQuizRunner() {
  const [round, setRound] = useState(0);
  const [force, setForce] = useState(false);
  return (
    <Quiz
      key={round}
      includeResting={force}
      onAgain={(everything) => {
        setForce(everything);
        setRound((n) => n + 1);
      }}
    />
  );
}

function Quiz({
  includeResting,
  onAgain,
}: {
  includeResting: boolean;
  onAgain: (everything: boolean) => void;
}) {
  usePageTitle("Powtórka Erraty");
  const user = useUser();
  const section = useSearchParams().get("sekcja");
  const everything = useErrors();
  const errors = useMemo(
    () =>
      section && everything
        ? everything.filter((e) => e.vaultName === section)
        : everything,
    [everything, section]
  );
  const topics = useTopics();
  const vaults = useVaults();
  const userDoc = useUserDoc();
  const library = useLibraryStatus();

  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [current, setCurrent] = useState<Resolution | null>(null);
  const [done, setDone] = useState<Answered[]>([]);
  const [failedWrites, setFailedWrites] = useState(0);
  const [over, setOver] = useState(false);
  const activeSec = useRef(0);
  const preparing = useRef(false);
  const sessionId = useRef("");

  useEffect(() => {
    if (!errors || preparing.current) return;
    preparing.current = true;
    const picked = pickErrata(errors, { includeResting });
    sessionId.current = newSessionId();
    loadQuestionsById(picked.flatMap((e) => (e.questionId ? [e.questionId] : [])))
      .then((byId) => {
        const list = picked.flatMap((entry): Item[] => {
          const question =
            (entry.questionId && byId.get(entry.questionId)) || questionFromErratum(entry);
          return question ? [{ entry, question }] : [];
        });
        setItems(shuffled(list, sessionId.current));
      })
      .catch((e) => {
        console.error("Nie udało się wczytać Erraty", e);
        setFailed(true);
      });
  }, [errors, includeResting]);

  const guard = useCallback((write: Promise<void>) => {
    write.catch((e) => {
      console.error("Zapis powtórki odrzucony", e);
      setFailedWrites((n) => n + 1);
    });
  }, []);

  const resting = useMemo(
    () => (errors ?? []).filter((e) => restsToday(e)).length,
    [errors]
  );

  const plates = useMemo(() => {
    const slugOf = ({ entry }: Item) => {
      const topic = entry.topicId ? topics?.find((t) => t.id === entry.topicId) : undefined;
      return vaults?.find((v) => (topic ? v.id === topic.vaultId : v.name === entry.vaultName))
        ?.slug;
    };
    return plateSequence((items ?? []).map(slugOf));
  }, [items, topics, vaults]);
  useEffect(() => {
    preloadPlate(plates[index]);
    preloadPlate(plates[index + 1]);
  }, [plates, index]);

  function next() {
    if (!items || !current || !user) return;
    const item = items[index]!;
    const { effect, saved } = commitErratumAnswer(
      item.entry,
      current.verdict,
      givenAnswerText(item.question, current.answer)
    );
    guard(saved);
    const all = [
      ...done,
      { item, result: current, leftErrata: effect.kind === "rehabilitated" },
    ];
    setDone(all);
    setCurrent(null);
    if (index + 1 < items.length) {
      setIndex(index + 1);
      return;
    }
    // Powtórka Erraty to też dzień nauki: liczy się do passy i statystyk.
    const now = new Date();
    guard(
      commitSessionEnd({
        session: {
          id: sessionId.current,
          userId: user.uid,
          mode: "errors",
          vaultId: null,
          topicIds: [],
          startedAt: new Date(now.getTime() - activeSec.current * 1000),
        },
        answers: all.map(
          (a): SessionAnswer => ({
            questionId: a.item.question.id,
            topicId: a.item.entry.topicId ?? "",
            answer: a.result.answer,
            verdict: a.result.verdict,
            timeTaken: a.result.timeTaken,
          })
        ),
        outcomes: [],
        userDoc,
        activeSec: activeSec.current,
        now,
      })
    );
    setOver(true);
    window.scrollTo({ top: 0 });
  }

  const message = (title: string, text: string, actions: React.ReactNode) => (
    <SessionFrame title="Errata" closeHref="/errors" closeLabel="Wróć do Erraty" narrow>
      <div className="ses-spread is-single">
        <section className="ses-page">
          <h1 className="ses-title">{title}</h1>
          <p className="ses-lead">{text}</p>
          <div className="ses-choice">{actions}</div>
        </section>
      </div>
    </SessionFrame>
  );

  const noLibrary = (library.failed || library.offlineEmpty) && errors === null;
  if (failed || noLibrary) {
    return message(
      "Nie udało się wczytać Erraty",
      "Sprawdź połączenie z internetem i spróbuj ponownie.",
      <button
        type="button"
        className="btn-primary"
        onClick={() => {
          library.retry();
          onAgain(includeResting);
        }}
      >
        Spróbuj ponownie
      </button>
    );
  }

  if (!items) {
    return (
      <SessionFrame title="Errata" closeHref="/errors" closeLabel="Wróć do Erraty">
        <div className="ses-spread">
          <div className="ses-page">
            <p className="ses-waiting ses-title" role="status">
              Szukam potknięć…
            </p>
          </div>
          <div className="ses-page" />
        </div>
      </SessionFrame>
    );
  }

  if (items.length === 0) {
    return resting > 0
      ? message(
          "Na dziś wystarczy",
          `${resting} ${plPlural(resting, "wpis dostał", "wpisy dostały", "wpisów dostało")} już dziś dobrą odpowiedź. Jutro sprawdzisz, czy zostało w głowie.`,
          <>
            <Link href="/errors" className="btn-primary">
              Wróć do Erraty
            </Link>
            <button type="button" className="btn-paper" onClick={() => onAgain(true)}>
              Powtórz mimo to
            </button>
          </>
        )
      : message(
          section ? `${section}: czysto` : "Errata jest pusta",
          "Nie ma żadnego pytania do poprawki. Błędy z sesji trafią tu same.",
          <Link href="/" className="btn-primary">
            Wróć na Dziś
          </Link>
        );
  }

  if (over) {
    const correct = done.filter((d) => d.result.verdict === "correct").length;
    const left = done.filter((d) => d.leftErrata).length;
    const waiting = pickErrata(errors ?? []).length;
    return (
      <SessionFrame title="Errata" subtitle="Wynik powtórki" closeHref="/errors" closeLabel="Wróć do Erraty">
        <div className="ses-spread has-pinned">
          <section className="ses-page">
            <h1 className="ses-title">
              {correct} z {done.length} dobrze
            </h1>
            <p className="ses-lead">
              {left > 0
                ? `${left} ${plPlural(left, "pytanie schodzi", "pytania schodzą", "pytań schodzi")} z Erraty.`
                : "Pytanie schodzi z Erraty po trzech dobrych odpowiedziach z rzędu, najwyżej jednej dziennie."}
            </p>
            {failedWrites > 0 && (
              <p className="ses-alert" role="alert">
                Serwer odrzucił część zapisów z tej powtórki, więc niektóre wpisy mogą
                wrócić ze starym licznikiem.
              </p>
            )}
            {navigator.onLine === false && (
              <p className="ses-prose">
                Nie ma internetu. Wynik czeka na tym urządzeniu i wyśle się sam.
              </p>
            )}
            <div className="ses-actions is-pinned">
              {waiting > 0 && (
                <button type="button" className="btn-primary" onClick={() => onAgain(false)}>
                  {waiting === 1
                    ? "Następne pytanie"
                    : `Następne ${waiting} ${plPlural(waiting, "pytanie", "pytania", "pytań")}`}
                </button>
              )}
              <Link href="/errors" className={waiting > 0 ? "btn-paper" : "btn-primary"}>
                Zakończ
              </Link>
            </div>
          </section>
          <section className="ses-page">
            <h2 className="ses-h2 mb-4">Odpowiedzi</h2>
            <ul className="ses-list">
              {done.map(({ item, result, leftErrata }) => {
                const given = givenAnswerText(item.question, result.answer);
                return (
                  <li key={item.entry.id}>
                    <VerdictIcon verdict={result.verdict} />
                    <div className="min-w-0">
                      <div className="ses-list-title">{tidy(item.question.text)}</div>
                      <div className="ses-list-sub">
                        <b>{clip(tidy(correctAnswerText(item.question)), 170)}</b>
                        {result.verdict !== "correct" && given && (
                          <>
                            <br />
                            Twoja odpowiedź: {clip(tidy(given), 120)}
                          </>
                        )}
                        {leftErrata && (
                          <>
                            <br />
                            Schodzi z Erraty.
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </SessionFrame>
    );
  }

  const { entry, question } = items[index]!;
  const topic = entry.topicId ? topics?.find((t) => t.id === entry.topicId) : undefined;
  const vault = topic
    ? vaults?.find((v) => v.id === topic.vaultId)
    : vaults?.find((v) => v.name === entry.vaultName);

  return (
    <SessionFrame
      title={topic?.title ?? "Errata"}
      subtitle={`Powtórka Erraty, ${vault?.name ?? entry.vaultName}`}
      closeHref="/errors"
      closeLabel="Przerwij powtórkę"
      count={`${index + 1} z ${items.length}`}
      clock={<SessionClock activeSec={activeSec} />}
      segments={items.map((_, i) =>
        done[i]
          ? done[i]!.result.verdict
          : i === index
          ? current?.verdict ?? "current"
          : "pending"
      )}
    >
      <div className="ses-spread">
        <QuestionCard
          key={question.id}
          question={question}
          seed={sessionId.current}
          vaultName={vault?.name ?? entry.vaultName}
          vaultIcon={vault?.icon ?? "BookOpen"}
          plate={plates[index]!}
          speakLang={langForVaultSlug(vault?.slug)}
          initial={null}
          nextLabel={index + 1 >= items.length ? "Zobacz wynik" : "Następne pytanie"}
          onResolve={setCurrent}
          onNext={next}
          hint={`Pomylone ${entry.timesWrong} ${plPlural(entry.timesWrong, "raz", "razy", "razy")}.`}
          aside={(r) => {
            const { effect } = errataAfterAnswer(entry, r.verdict, "");
            const text = errataEffectText(effect);
            return text ? <p className="ses-prose">{text}</p> : null;
          }}
          theory={topic ? <TheoryInline topic={topic} /> : undefined}
        />
      </div>
    </SessionFrame>
  );
}
