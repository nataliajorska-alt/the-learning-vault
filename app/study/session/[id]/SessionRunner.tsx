"use client";

import "@/components/session/session.css";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  getSessionCount,
  useLibraryStatus,
  useTopics,
  useUserDoc,
  useVaults,
} from "@/lib/firestore-data";
import {
  awardP30Xp,
  dominantPillar,
  P30_PILLAR_LABELS,
} from "@/lib/projekt30-xp";
import { useUser } from "@/lib/auth-context";
import { reviewDateLabel, topicQueueReason } from "@/lib/learning-copy";
import { plPlural } from "@/lib/plural";
import { turnPage } from "@/lib/page-turn";
import {
  plateSequence,
  preloadPlate,
  printFor,
  PRINTS,
  wholePlate,
  type Print,
} from "@/lib/prints";
import { buildQueue, isNew, toMillis } from "@/lib/queue";
import {
  rewindTotals,
  sessionOutcomes,
  sessionXp,
  type SessionAnswer,
  type TopicOutcome,
} from "@/lib/session-outcome";
import {
  clearSavedSession,
  isResumable,
  loadSavedSession,
  resumeIndex,
  saveSession,
  sessionRoute,
  type SavedAnswer,
  type SavedSession,
  type SessionParams,
  type SessionPhase,
} from "@/lib/session-persistence";
import {
  choosePlan,
  estimateMinutes,
  interleave,
  pickQuestions,
  questionsPerTopic,
  type PlanChoice,
} from "@/lib/study-plan";
import {
  commitAnswer,
  commitSessionEnd,
  loadTopicMaterial,
  newSessionId,
  type SessionHeader,
  type TopicMaterial,
} from "@/lib/study-store";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";
import { Tailpiece } from "@/components/ui/Print";
import { langForVaultSlug } from "@/components/ui/SpeakButton";
import { spineFor } from "@/components/ui/spine";
import { QuestionCard, type Resolution } from "@/components/session/QuestionCard";
import { SectionPicker } from "@/components/session/SectionPicker";
import {
  SessionClock,
  SessionFrame,
  type Segment,
} from "@/components/session/SessionFrame";
import {
  SessionResult,
  type ErrataTally,
  type PracticeTally,
  type XpState,
} from "@/components/session/SessionResult";
import { TheoryInline, TheoryReader } from "@/components/session/TheoryReader";
import type { Question, Topic, VaultError } from "@/lib/types";

export function SessionRunner({ params }: { params: SessionParams }) {
  const [round, setRound] = useState(0);
  const route = sessionRoute(params);
  const needsSection = params.mode === "vault" && !params.vaultSlug && !params.topicId;

  if (needsSection) return <SectionPicker />;
  return (
    <Session
      key={`${route}#${round}`}
      params={params}
      route={route}
      onAgain={() => setRound((n) => n + 1)}
    />
  );
}

interface Plan {
  header: SessionHeader;
  kind: "topic" | "mix";
  title: string;
  /** stan tematów sprzed sesji */
  topics: Topic[];
  questions: Question[];
  history: TopicMaterial["history"];
  last: TopicMaterial["last"];
}

type Problem =
  | { kind: "done"; next: Topic | null }
  | { kind: "empty"; section: string | null }
  | { kind: "missing" }
  | { kind: "no-questions"; topic: Topic }
  | { kind: "offline" }
  | { kind: "load" };

interface Finished {
  outcomes: TopicOutcome[];
  offline: boolean;
}

function Session({
  params,
  route,
  onAgain,
}: {
  params: SessionParams;
  route: string;
  onAgain: () => void;
}) {
  const user = useUser();
  const vaults = useVaults();
  const topics = useTopics();
  const userDoc = useUserDoc();
  const library = useLibraryStatus();

  const [plan, setPlan] = useState<Plan | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<SessionPhase>("test");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<SavedAnswer[]>([]);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [errataTally, setErrataTally] = useState<ErrataTally>({
    created: 0,
    reinforced: 0,
    rehabilitated: 0,
  });
  const [failedWrites, setFailedWrites] = useState(0);
  const [xp, setXp] = useState<XpState>(null);
  const [sessionNumber, setSessionNumber] = useState<number | null>(null);
  const [practice, setPractice] = useState<Question[] | null>(null);
  const [practiceTally, setPracticeTally] = useState<PracticeTally | null>(null);

  const preparing = useRef(false);
  const closing = useRef(false);
  const errata = useRef(new Map<string, VaultError>());
  const activeSec = useRef(0);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const compact = Boolean(params.limit && params.limit <= 3);

  // Układ sesji powstaje raz, ze stanu z chwili otwarcia. Późniejsze zmiany
  // w bazie (także te, które robi ta sesja) nie mogą go przetasować.
  useEffect(() => {
    if (!user || !vaults || !topics || preparing.current) return;
    preparing.current = true;
    let gone = false;

    (async () => {
      try {
        const saved = loadSavedSession(user.uid);
        const resume = isResumable(saved, route) ? saved : null;
        const choice: PlanChoice = resume
          ? resumedChoice(resume, topics)
          : choosePlan(params, topics, vaults);
        if (choice.kind === "empty") {
          const section = vaults.find((v) => v.slug === params.vaultSlug);
          setProblem({ kind: "empty", section: section?.name ?? null });
          return;
        }
        if (choice.kind !== "topic" && choice.kind !== "mix") {
          setProblem(choice);
          return;
        }

        const chosen = choice.kind === "mix" ? choice.topics : [choice.topic];
        const material = await Promise.all(
          chosen.map((t) => loadTopicMaterial(user.uid, t.id))
        );
        if (gone) return;

        const built = resume
          ? resumePlan(resume, chosen, material)
          : freshPlan(params, choice.kind, chosen, material, user.uid);
        if (!built) {
          setProblem(
            material.some((m) => m.partial)
              ? { kind: "offline" }
              : { kind: "no-questions", topic: chosen[0]! }
          );
          return;
        }

        errata.current = new Map(material.flatMap((m) => [...m.errata]));
        setPlan(built);
        if (resume) {
          activeSec.current = resume.activeSec;
          setAnswers(resume.answers);
          setIndex(Math.min(resumeIndex(resume), built.questions.length));
          setPhase("test");
        } else {
          setPhase(openingPhase(built, compact));
        }
      } catch (e) {
        console.error("Nie udało się otworzyć sesji", e);
        if (!gone) setProblem({ kind: "load" });
      }
    })();

    return () => {
      gone = true;
      preparing.current = false;
    };
    // topics celowo poza listą: liczy się stan z otwarcia sesji
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, vaults !== null, topics !== null, route, attempt]);

  // Postęp na urządzeniu: odświeżenie strony wraca do tego samego pytania.
  useEffect(() => {
    if (!user || !plan || phase !== "test" || answers.length === 0 || finished) return;
    saveSession({
      v: 2,
      uid: user.uid,
      sessionId: plan.header.id,
      route,
      mode: plan.header.mode,
      title: plan.title,
      topicIds: plan.topics.map((t) => t.id),
      questionIds: plan.questions.map((q) => q.id),
      phase,
      answers,
      startedAt: plan.header.startedAt.getTime(),
      activeSec: activeSec.current,
      savedAt: Date.now(),
    });
  }, [user, plan, phase, answers, finished, route]);

  const vaultById = useMemo(
    () => new Map((vaults ?? []).map((v) => [v.id, v])),
    [vaults]
  );
  const topicById = useMemo(
    () => new Map((plan?.topics ?? []).map((t) => [t.id, t])),
    [plan]
  );

  const plates = useMemo(
    () =>
      plateSequence(
        (plan?.questions ?? []).map(
          (q) => vaultById.get(topicById.get(q.topicId)?.vaultId ?? "")?.slug
        ),
        // cała plansza była już na stronie wstępnej
        plan && openingPhase(plan, compact) === "intro" ? 1 : 0
      ),
    [plan, vaultById, topicById, compact]
  );
  useEffect(() => {
    preloadPlate(plates[index]);
    preloadPlate(plates[index + 1]);
  }, [plates, index]);

  const guard = useCallback((write: Promise<void>) => {
    write.catch((e) => {
      console.error("Zapis sesji odrzucony", e);
      setFailedWrites((n) => n + 1);
    });
  }, []);

  const finish = useCallback(
    (all: SavedAnswer[]) => {
      if (!plan || !user || closing.current) return;
      closing.current = true;
      const now = new Date();
      const outcomes = sessionOutcomes(plan.topics, all, now);
      guard(
        commitSessionEnd({
          session: plan.header,
          answers: all,
          outcomes,
          userDoc,
          activeSec: activeSec.current,
          now,
        })
      );
      clearSavedSession(user.uid);
      setFinished({ outcomes, offline: navigator.onLine === false });
      setPhase("result");

      const pillar = dominantPillar(
        plan.topics.map((t) => vaultById.get(t.vaultId)?.slug)
      );
      const amount = sessionXp(all);
      void awardP30Xp({ xp: amount, source: "vault:finish-session", pillar }).then(
        (status) => {
          if (status !== "off") {
            setXp({ xp: amount, pillar: P30_PILLAR_LABELS[pillar], status });
          }
        }
      );
      void getSessionCount(user.uid)
        .then(setSessionNumber)
        .catch(() => {});
    },
    [plan, user, userDoc, vaultById, guard]
  );

  // Wszystkie odpowiedzi były już zapisane przed odświeżeniem: został tylko wynik.
  useEffect(() => {
    if (plan && phase === "test" && index >= plan.questions.length && answers.length > 0) {
      finish(answers);
    }
  }, [plan, phase, index, answers, finish]);

  const resolve = useCallback(
    (question: Question, r: Resolution) => {
      setAnswers((prev) => {
        const rest = prev.filter((a) => a.questionId !== question.id);
        return [
          ...rest,
          { ...r, questionId: question.id, topicId: question.topicId, committed: false },
        ];
      });
    },
    []
  );

  const advance = useCallback(() => {
    if (!plan || !user) return;
    const question = plan.questions[index];
    const current = answers.find((a) => a.questionId === question?.id);
    if (!question || !current) return;

    let all = answers;
    if (!current.committed) {
      const topic = topicById.get(question.topicId);
      const { effect, entry, saved } = commitAnswer({
        session: plan.header,
        answers,
        answer: current,
        question,
        vaultName: (topic && vaultById.get(topic.vaultId)?.name) || "",
        entry: errata.current.get(question.id) ?? null,
        activeSec: activeSec.current,
      });
      guard(saved);
      if (entry) errata.current.set(question.id, entry);
      setErrataTally((t) => ({
        created: t.created + (effect.kind === "created" ? 1 : 0),
        reinforced: t.reinforced + (effect.kind === "reinforced" ? 1 : 0),
        rehabilitated: t.rehabilitated + (effect.kind === "rehabilitated" ? 1 : 0),
      }));
      all = answers.map((a) =>
        a.questionId === question.id ? { ...a, committed: true } : a
      );
      setAnswers(all);
    }

    if (index + 1 >= plan.questions.length) finish(all);
    else setIndex(index + 1);
  }, [plan, user, index, answers, topicById, vaultById, guard, finish]);

  function openTest() {
    turnPage(() => setPhase("test"));
  }
  function openTheory() {
    setPhase("theory");
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      titleRef.current?.focus({ preventScroll: true });
    });
  }

  const pageTitle = plan?.title ?? "Sesja";
  usePageTitle(phase === "result" ? `Wynik: ${pageTitle}` : pageTitle);

  const noLibrary =
    (library.failed || library.offlineEmpty) && (vaults === null || topics === null);
  if (problem || (!plan && noLibrary)) {
    return (
      <ProblemCard
        problem={problem ?? { kind: "load" }}
        onRetry={() => {
          setProblem(null);
          setAttempt((n) => n + 1);
          library.retry();
        }}
      />
    );
  }
  if (!plan) {
    return (
      <SessionFrame title="Sesja">
        <div className="ses-spread">
          <div className="ses-page">
            <p className="ses-waiting ses-title" role="status">
              Szukam kart…
            </p>
          </div>
          <div className="ses-page" />
        </div>
      </SessionFrame>
    );
  }

  const count = plan.questions.length;
  const minutes = estimateMinutes(count);
  const countText = `${count} ${plPlural(count, "pytanie", "pytania", "pytań")}, około ${minutes} min`;
  const only = plan.kind === "topic" ? plan.topics[0]! : null;
  const onlyVault = only ? vaultById.get(only.vaultId) : undefined;
  const oneVault = plan.header.vaultId ? vaultById.get(plan.header.vaultId) : undefined;
  const cover = oneVault && spineFor(oneVault.slug);

  if (practice) {
    return (
      <PracticeRound
        questions={practice}
        seed={`${plan.header.id}:practice`}
        title={plan.title}
        cover={cover}
        topicById={topicById}
        vaultOf={(t) => (t ? vaultById.get(t.vaultId) : undefined)}
        onDone={(tally) => {
          setPracticeTally(tally);
          setPractice(null);
        }}
      />
    );
  }

  if (phase === "result" && finished) {
    const queue = buildQueue(topics ?? []);
    const following = queue.reviews.length > 1
      ? ({ kind: "mix", count: queue.reviews.length } as const)
      : queue.reviews[0] ?? queue.fresh[0]
      ? ({ kind: "topic", topic: (queue.reviews[0] ?? queue.fresh[0])! } as const)
      : null;
    // „Następny miks" powtarza ten sam adres, więc ma sens tylko po miksie dnia
    const canRepeat = route === sessionRoute({ topicId: null, mode: "mix", vaultSlug: null, limit: null });
    return (
      <SessionFrame title={plan.title} subtitle="Wynik sesji" cover={cover}>
        <SessionResult
          print={printFor(oneVault?.slug)}
          outcomes={finished.outcomes}
          questions={plan.questions}
          answers={answers}
          errata={errataTally}
          xp={xp}
          failedWrites={failedWrites}
          offline={finished.offline}
          practice={practiceTally}
          sessionNumber={sessionNumber}
          nextUp={
            following?.kind === "mix" && !canRepeat
              ? { kind: "topic", topic: queue.reviews[0]! }
              : following
          }
          onPractice={() =>
            setPractice(
              plan.questions.filter((q) =>
                answers.some((a) => a.questionId === q.id && a.verdict !== "correct")
              )
            )
          }
          onAgain={onAgain}
        />
      </SessionFrame>
    );
  }

  if (phase === "intro" && only) {
    return (
      <SessionFrame title={onlyVault?.name ?? "Powtórka"} cover={cover}>
        <div className="ses-spread">
          <section className="ses-page">
            <h1 className="ses-title">{tidy(only.title)}</h1>
            <p className="ses-lead">{topicQueueReason(only)}</p>
            {plan.last && (
              <p className="ses-prose">
                Ostatni wynik: {plan.last.correct} z {plan.last.attempted}
                {plan.last.at > 0 && `, ${reviewDateLabel(new Date(plan.last.at))}`}.
              </p>
            )}
            <p className="ses-prose">
              Zacznij od pytań. Próba przypomnienia sobie uczy mocniej niż ponowne
              czytanie, nawet gdy się nie uda.
            </p>
            <div className="ses-choice">
              <button type="button" className="btn-primary" onClick={openTest}>
                Odpowiadam z pamięci
              </button>
              <button type="button" className="btn-paper" onClick={openTheory}>
                Najpierw przeczytam teorię
              </button>
            </div>
            <p className="ses-actions-note mt-4">{countText}</p>
          </section>
          <div className="ses-page">
            <Tailpiece plate={wholePlate(printFor(onlyVault?.slug))} />
          </div>
        </div>
      </SessionFrame>
    );
  }

  if (phase === "theory" && only) {
    return (
      <SessionFrame
        title={onlyVault?.name ?? "Teoria"}
        subtitle={isNew(only) ? "Nowy temat, najpierw teoria" : "Teoria przed powtórką"}
        clock={<SessionClock activeSec={activeSec} />}
        cover={cover}
      >
        <TheoryReader
          topic={only}
          print={printFor(onlyVault?.slug)}
          titleRef={titleRef}
          footer={
            <div className="ses-actions">
              <button type="button" className="btn-primary" onClick={openTest}>
                Przejdź do pytań
              </button>
              <span className="ses-actions-note">{countText}</span>
            </div>
          }
        />
      </SessionFrame>
    );
  }

  const question = plan.questions[index];
  if (!question) return null;
  const topic = topicById.get(question.topicId);
  const vault = topic ? vaultById.get(topic.vaultId) : undefined;
  const given = answers.find((a) => a.questionId === question.id) ?? null;
  const segments: Segment[] = plan.questions.map((q, i) => {
    const a = answers.find((x) => x.questionId === q.id);
    if (a) return a.verdict;
    return i === index ? "current" : "pending";
  });

  return (
    <SessionFrame
      title={topic?.title ?? plan.title}
      subtitle={plan.kind === "mix" ? `${plan.title}, ${vault?.name ?? ""}` : vault?.name}
      count={`${index + 1} z ${count}`}
      clock={<SessionClock activeSec={activeSec} />}
      segments={segments}
      cover={cover}
    >
      <div className="ses-spread">
        <QuestionCard
          key={question.id}
          question={question}
          seed={plan.header.id}
          vaultName={vault?.name ?? ""}
          vaultIcon={vault?.icon ?? "BookOpen"}
          plate={plates[index]!}
          speakLang={langForVaultSlug(vault?.slug)}
          initial={given}
          locked={given?.committed}
          nextLabel={index + 1 >= count ? "Zobacz wynik" : "Następne pytanie"}
          onResolve={(r) => resolve(question, r)}
          onNext={advance}
          theory={topic ? <TheoryInline topic={topic} /> : undefined}
          hint={lastTimeText(plan.history.get(question.id))}
        />
      </div>
    </SessionFrame>
  );
}

// --- układanie sesji ---------------------------------------------------------

function openingPhase(plan: Plan, compact: boolean): SessionPhase {
  if (plan.kind === "mix") return "test";
  if (isNew(plan.topics[0]!)) return "theory";
  // Dzień minimum ma się zacząć od razu, bez ekranu wstępnego.
  return compact ? "test" : "intro";
}

function freshPlan(
  params: SessionParams,
  kind: "topic" | "mix",
  chosen: Topic[],
  material: TopicMaterial[],
  uid: string
): Plan | null {
  const id = newSessionId();
  const usable = chosen
    .map((topic, i) => ({ topic, m: material[i]! }))
    .filter(({ m }) => m.questions.length > 0 && !m.partial);
  if (usable.length === 0) return null;

  const mixed = kind === "mix" && usable.length > 1;
  const limit = mixed ? questionsPerTopic(usable.length) : params.limit;
  const groups = usable.map(({ topic, m }) =>
    pickQuestions(m.questions, {
      seed: `${id}:${topic.id}`,
      fresh: isNew(topic),
      limit,
      history: m.history,
      errata: new Set(
        [...m.errata.values()].flatMap((e) =>
          e.status === "active" && e.questionId ? [e.questionId] : []
        )
      ),
    })
  );
  const topics = usable.map((u) => u.topic);
  return {
    header: {
      id,
      userId: uid,
      mode: params.topicId ? "topic" : params.mode,
      vaultId: new Set(topics.map((t) => t.vaultId)).size === 1 ? topics[0]!.vaultId : null,
      topicIds: topics.map((t) => t.id),
      startedAt: new Date(),
    },
    kind: mixed ? "mix" : "topic",
    title: mixed
      ? params.mode === "vault"
        ? "Powtórki z sekcji"
        : "Miks dnia"
      : topics[0]!.title,
    topics,
    questions: interleave(groups),
    history: new Map(usable.flatMap(({ m }) => [...m.history])),
    last: mixed ? null : usable[0]!.m.last,
  };
}

function resumedChoice(saved: SavedSession, topics: readonly Topic[]): PlanChoice {
  const found = saved.topicIds.flatMap((id) => topics.find((t) => t.id === id) ?? []);
  if (found.length === 0) return { kind: "missing" };
  return found.length === 1
    ? { kind: "topic", topic: found[0]! }
    : { kind: "mix", topics: found };
}

function resumePlan(
  saved: SavedSession,
  chosen: Topic[],
  material: TopicMaterial[]
): Plan | null {
  const all = new Map(material.flatMap((m) => m.questions.map((q) => [q.id, q])));
  const questions = saved.questionIds.flatMap((id) => all.get(id) ?? []);
  const incomplete = questions.length < saved.questionIds.length;
  if (questions.length === 0 || (incomplete && material.some((m) => m.partial))) {
    return null;
  }
  const committed = saved.answers.filter((a) => a.committed);
  return {
    header: {
      id: saved.sessionId,
      userId: saved.uid,
      mode: saved.mode,
      vaultId:
        new Set(chosen.map((t) => t.vaultId)).size === 1 ? chosen[0]!.vaultId : null,
      topicIds: saved.topicIds,
      startedAt: new Date(saved.startedAt),
    },
    kind: chosen.length > 1 ? "mix" : "topic",
    title: saved.title,
    topics: chosen.map((t) => rewindTotals(t, committed)),
    questions,
    history: new Map(material.flatMap((m) => [...m.history])),
    last: null,
  };
}

function lastTimeText(
  h: { lastAt: number; lastWrong: boolean } | undefined
): string | null {
  if (!h || !toMillis(new Date(h.lastAt))) return null;
  const when = reviewDateLabel(new Date(h.lastAt));
  return h.lastWrong
    ? `Ostatnia odpowiedź na to pytanie (${when}) była błędna.`
    : `Ostatnia odpowiedź na to pytanie (${when}) była dobra.`;
}

// --- powtórka chybionych -------------------------------------------------------

/** Druga runda pytań, które się nie udały. Niczego nie zapisuje: dwie próby
 *  w pięć minut to utrwalenie, nie dowód, że pamięć wytrzyma do jutra. */
function PracticeRound({
  questions,
  seed,
  title,
  cover,
  topicById,
  vaultOf,
  onDone,
}: {
  questions: Question[];
  seed: string;
  title: string;
  cover: string | undefined;
  topicById: Map<string, Topic>;
  vaultOf: (t: Topic | undefined) => { name: string; icon: string; slug: string } | undefined;
  onDone: (tally: PracticeTally) => void;
}) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<SessionAnswer[]>([]);
  const question = questions[index]!;
  const topic = topicById.get(question.topicId);
  const vault = vaultOf(topic);
  const plates = plateSequence(questions.map((q) => vaultOf(topicById.get(q.topicId))?.slug));

  return (
    <SessionFrame
      title="Powtórka chybionych"
      subtitle={title}
      cover={cover}
      count={`${index + 1} z ${questions.length}`}
      segments={questions.map((q, i) => {
        const r = results.find((x) => x.questionId === q.id);
        return r ? r.verdict : i === index ? "current" : "pending";
      })}
    >
      <div className="ses-spread">
        <QuestionCard
          key={question.id}
          question={question}
          seed={seed}
          vaultName={vault?.name ?? ""}
          vaultIcon={vault?.icon ?? "BookOpen"}
          plate={plates[index]!}
          speakLang={langForVaultSlug(vault?.slug)}
          initial={null}
          nextLabel={index + 1 >= questions.length ? "Wróć do wyniku" : "Następne pytanie"}
          onResolve={(r) =>
            setResults((prev) => [
              ...prev.filter((x) => x.questionId !== question.id),
              { ...r, questionId: question.id, topicId: question.topicId },
            ])
          }
          onNext={() => {
            if (index + 1 < questions.length) setIndex(index + 1);
            else {
              onDone({
                attempted: results.length,
                correct: results.filter((r) => r.verdict === "correct").length,
              });
            }
          }}
          theory={topic ? <TheoryInline topic={topic} /> : undefined}
        />
      </div>
    </SessionFrame>
  );
}

// --- gdy nie ma czego otworzyć ---------------------------------------------------

function ProblemCard({ problem, onRetry }: { problem: Problem; onRetry: () => void }) {
  const card = (title: string, text: string, actions: ReactNode, print?: Print) => (
    <SessionFrame title="Sesja" narrow={!print}>
      <div className={`ses-spread ${print ? "" : "is-single"}`}>
        <section className="ses-page">
          <h1 className="ses-title">{title}</h1>
          <p className="ses-lead">{text}</p>
          <div className="ses-choice">{actions}</div>
        </section>
        {print && (
          <div className="ses-page">
            <Tailpiece plate={wholePlate(print)} />
          </div>
        )}
      </div>
    </SessionFrame>
  );

  switch (problem.kind) {
    case "done":
      return card(
        "Na dziś wszystko",
        problem.next
          ? `Najbliższa powtórka: ${problem.next.title}, ${reviewDateLabel(problem.next.nextReview)}. Można ją zrobić wcześniej, tylko odstęp się wtedy nie wydłuży.`
          : "Wszystkie powtórki są zrobione.",
        <>
          <Link href="/" className="btn-primary">
            Wróć na Dziś
          </Link>
          {problem.next && (
            <Link href={`/study/session/new?topic=${problem.next.id}`} className="btn-paper">
              Powtórz mimo to
            </Link>
          )}
        </>,
        PRINTS.lamp
      );
    case "empty":
      return card(
        problem.section ? `${problem.section}: jeszcze pusto` : "Nie ma jeszcze tematów",
        "Dodaj pierwszy temat z gotowych lekcji albo wklej własne notatki, a pytania ułoży AI.",
        <>
          <Link href="/admin/preset" className="btn-primary">
            Zobacz gotowe lekcje
          </Link>
          <Link href="/admin" className="btn-paper">
            Wklej notatki
          </Link>
        </>,
        PRINTS.studio
      );
    case "missing":
      return card(
        "Tego tematu już nie ma",
        "Mógł zostać usunięty albo adres jest nieaktualny.",
        <Link href="/vaults" className="btn-primary">
          Przejdź do sekcji
        </Link>
      );
    case "offline":
      return card(
        "Tych pytań nie ma jeszcze na tym urządzeniu",
        "Bez internetu działają tematy, które wczytały się wcześniej: zwykle dzisiejsza kolejka i Errata.",
        <>
          <button type="button" className="btn-primary" onClick={onRetry}>
            Spróbuj ponownie
          </button>
          <Link href="/errors/quiz" className="btn-paper">
            Powtórz Erratę
          </Link>
        </>
      );
    case "no-questions":
      return card(
        "Ten temat nie ma pytań",
        `Temat „${problem.topic.title}” ma samą teorię. Dodaj do niego pytania w edytorze, a sesja ruszy.`,
        <>
          <Link href="/vaults" className="btn-primary">
            Przejdź do sekcji
          </Link>
          <Link href={`/czytelnia/${problem.topic.id}`} className="btn-paper">
            Przeczytaj teorię
          </Link>
        </>
      );
    default:
      return card(
        "Nie udało się wczytać pytań",
        "Sprawdź połączenie z internetem i spróbuj ponownie. Zapisany postęp jest bezpieczny.",
        <>
          <button type="button" className="btn-primary" onClick={onRetry}>
            Spróbuj ponownie
          </button>
          <Link href="/" className="btn-paper">
            Wróć na Dziś
          </Link>
        </>
      );
  }
}
