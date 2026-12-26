"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { TopicForm } from "@/components/editor/TopicForm";
import { PageMessage } from "@/components/ui/PageMessage";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { useUser } from "@/lib/auth-context";
import { clearBackup, loadBackup, useBackup } from "@/lib/draft-backup";
import {
  useErrors,
  useSalonPhrases,
  useTopics,
  useVaultBySlug,
} from "@/lib/firestore-data";
import { plPlural } from "@/lib/plural";
import { PRINTS } from "@/lib/prints";
import { loadQuestions } from "@/lib/study-store";
import { topicRoute } from "@/lib/today";
import {
  draftFromTopic,
  draftProblem,
  sameDraft,
  withKeys,
  type TopicDraft,
} from "@/lib/topic-draft";
import { removeTopic, saveTopic, settle } from "@/lib/topic-store";
import { useHashScroll } from "@/lib/use-hash-scroll";
import { usePageTitle } from "@/lib/use-page-title";
import type { Question, SalonPhrase, Topic, VaultError } from "@/lib/types";

export function TopicEditor({ slug, topicId }: { slug: string; topicId: string }) {
  const uid = useUser()?.uid;
  const router = useRouter();
  const vault = useVaultBySlug(slug);
  const topics = useTopics();
  const phrases = useSalonPhrases();
  const errata = useErrors();
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const [removing, setRemoving] = useState(false);

  const topic = topics && (topics.find((t) => t.id === topicId) ?? null);
  usePageTitle(topic ? `Edycja: ${topic.title}` : "Edycja tematu");

  useEffect(() => {
    if (!uid) return;
    let gone = false;
    setFailed(false);
    loadQuestions(uid, topicId).then(
      (qs) => !gone && setQuestions(qs),
      (e) => {
        console.error("Pytania się nie wczytały", e);
        if (!gone) setFailed(true);
      }
    );
    return () => {
      gone = true;
    };
  }, [uid, topicId, round]);

  const back = (
    <Link href={`/vaults/${slug}`} className="text-link mb-5">
      <ArrowLeft className="w-4 h-4" aria-hidden /> {vault?.name ?? "Sekcja"}
    </Link>
  );

  if (topics && !topic && !removing) {
    return (
      <PageMessage
        title="Nie ma takiego tematu"
        print={PRINTS.avia}
        actions={
          <Link href={`/vaults/${slug}`} className="btn-primary">
            Wróć do sekcji
          </Link>
        }
      >
        Mógł zostać usunięty albo adres jest nieaktualny.
      </PageMessage>
    );
  }
  if (failed) {
    return (
      <PageMessage
        title="Pytania się nie wczytały"
        print={PRINTS.psy}
        actions={
          <button type="button" className="btn-primary" onClick={() => setRound((n) => n + 1)}>
            Spróbuj ponownie
          </button>
        }
      >
        Temat jest bezpieczny w bazie. Zwykle pomaga ponowna próba.
      </PageMessage>
    );
  }
  if (removing || !uid || !topic || !questions || !phrases || !errata) {
    return (
      <>
        {back}
        <PageSkeleton rows={2} height={260} label={removing ? "Usuwam temat" : "Wczytuję temat"} />
      </>
    );
  }

  return (
    <>
      {back}
      <Editor
        uid={uid}
        topic={topic}
        questions={questions}
        phrase={phrases.find((p) => p.topicId === topicId) ?? null}
        errata={errata}
        onRemove={async () => {
          setRemoving(true);
          try {
            await removeTopic(uid, topicId);
            clearBackup(backupKey(topicId));
            router.push(`/vaults/${slug}`);
          } catch (e) {
            setRemoving(false);
            throw e;
          }
        }}
      />
    </>
  );
}

const backupKey = (topicId: string) => `lv:edit-topic:${topicId}`;

interface Backup {
  base: TopicDraft;
  draft: TopicDraft;
}

/** Klucze pytań są ważne tylko do odświeżenia, więc przy porównaniu się nie liczą. */
const withoutKeys = (d: TopicDraft): TopicDraft => ({
  ...d,
  questions: d.questions.map((q) => ({ ...q, key: "" })),
});

/** Niezapisane zmiany z poprzedniej wizyty, o ile temat się od tamtej pory nie zmienił. */
function restore(topicId: string, base: TopicDraft): TopicDraft | null {
  const saved = loadBackup<Backup>(backupKey(topicId));
  if (!saved || !sameDraft(withoutKeys(saved.base), withoutKeys(base))) return null;
  const keyOf = new Map(base.questions.map((q) => [q.id, q.key]));
  return withKeys(saved.draft, (q) => (q.id ? keyOf.get(q.id) : undefined));
}

type Status =
  | { kind: "idle" | "saving" | "restored" }
  | { kind: "saved"; queued: boolean }
  | { kind: "error"; text: string };

function Editor({
  uid,
  topic,
  questions,
  phrase,
  errata,
  onRemove,
}: {
  uid: string;
  topic: Topic;
  questions: Question[];
  phrase: SalonPhrase | null;
  errata: readonly VaultError[];
  onRemove: () => Promise<void>;
}) {
  // Stan startowy liczymy raz: żywe dane nie mogą nadpisywać pisanego tekstu.
  const [initial] = useState(() => {
    const base = draftFromTopic(topic, questions, phrase);
    return { base, draft: restore(topic.id, base) };
  });
  const [base, setBase] = useState(initial.base);
  const [draft, setDraft] = useState(initial.draft ?? initial.base);
  const [status, setStatus] = useState<Status>({ kind: initial.draft ? "restored" : "idle" });
  const [showProblems, setShowProblems] = useState(false);
  const [focusOn, setFocusOn] = useState<{ where: string; n: number } | null>(null);
  const dirty = useMemo(() => !sameDraft(base, draft), [base, draft]);

  const backup = useMemo<Backup | null>(
    () => (dirty ? { base, draft } : null),
    [dirty, base, draft]
  );
  useBackup(backupKey(topic.id), backup);
  useHashScroll(true);

  function change(next: TopicDraft) {
    setDraft(next);
    setStatus((s) => (s.kind === "idle" ? s : { kind: "idle" }));
  }

  async function save() {
    const problem = draftProblem(draft);
    if (problem) {
      setShowProblems(true);
      setFocusOn({ where: problem.where, n: Date.now() });
      setStatus({ kind: "error", text: problem.text });
      return;
    }
    setShowProblems(false);
    setStatus({ kind: "saving" });
    const before = base;
    const { newIds, saved } = saveTopic({ userId: uid, topicId: topic.id, draft, phrase, errata });
    const next: TopicDraft = {
      ...draft,
      questions: draft.questions
        .filter((q) => !q.removed)
        .map((q) => ({ ...q, id: newIds.get(q.key) ?? q.id })),
    };
    setDraft(next);
    setBase(next);
    try {
      const result = await settle(saved);
      setStatus((s) => (s.kind === "saving" ? { kind: "saved", queued: result === "queued" } : s));
    } catch {
      // Paczka przepadła w całości, więc nowych pytań nadal nie ma w bazie.
      setBase(before);
      setDraft((d) => ({
        ...d,
        questions: d.questions.map((q) => (newIds.has(q.key) ? { ...q, id: null } : q)),
      }));
      setStatus({
        kind: "error",
        text: "Serwer odrzucił zapis. Tekst zostaje tutaj, spróbuj jeszcze raz.",
      });
    }
  }

  const active = draft.questions.filter((q) => !q.removed).length;
  return (
    <>
      <header className="page-head">
        <h1 className="page-title">{draft.title.trim() || "Temat bez tytułu"}</h1>
        <p className="page-lead">
          Zmiany zadziałają od następnej sesji. Terminy powtórek i wyniki zostają bez zmian.
        </p>
      </header>

      <div className="editor">
        <div className="min-w-0">
          <TopicForm
            draft={draft}
            onChange={change}
            showProblems={showProblems}
            focusOn={focusOn}
          />
          <RemoveTopic title={topic.title} questions={active} onRemove={onRemove} />
        </div>

        <aside className="editor-side" aria-label="Zapis zmian">
          <p
            className={`editor-status ${status.kind === "error" ? "is-error" : ""}`}
            role="status"
          >
            {status.kind === "error"
              ? status.text
              : status.kind === "saving"
              ? "Zapisuję…"
              : status.kind === "restored"
              ? "Wczytane niezapisane zmiany z ostatniej wizyty."
              : dirty
              ? "Są niezapisane zmiany."
              : status.kind === "saved"
              ? status.queued
                ? "Zapisane na tym urządzeniu. Wyśle się, gdy wróci internet."
                : "Zapisane."
              : "Wszystko zapisane."}
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={save}
            disabled={!dirty || status.kind === "saving"}
          >
            Zapisz zmiany
          </button>
          <nav className="editor-nav" aria-label="Części tematu">
            {status.kind === "restored" && (
              <button
                type="button"
                className="text-link justify-self-start"
                onClick={() => change(base)}
              >
                Porzuć zmiany
              </button>
            )}
            <a href="#tresc" className="text-link">
              Treść
            </a>
            <a href="#pytania" className="text-link">
              Pytania ({active})
            </a>
            <a href="#salon" className="text-link">
              Zdania do Salonu
            </a>
            <Link href={topicRoute(topic.id)} className="text-link">
              Zacznij sesję
            </Link>
          </nav>
        </aside>
      </div>
    </>
  );
}

function RemoveTopic({
  title,
  questions,
  onRemove,
}: {
  title: string;
  questions: number;
  onRemove: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) cancelRef.current?.focus();
  }, [asking]);

  return (
    <section className="danger-zone" aria-label="Usuwanie tematu">
      {!asking ? (
        <button type="button" className="text-link" onClick={() => setAsking(true)}>
          <Trash2 className="w-4 h-4" aria-hidden /> Usuń temat
        </button>
      ) : (
        <>
          <p>
            Usunąć „{title}”? Razem z tematem znikną {questions}{" "}
            {plPlural(questions, "pytanie", "pytania", "pytań")}, zdania do Salonu i wpisy
            w Erracie. Tego nie da się cofnąć.
          </p>
          <div className="actions">
            <button
              type="button"
              className="btn-danger"
              onClick={() => onRemove().catch(() => setFailed(true))}
            >
              Usuń temat na zawsze
            </button>
            <button
              type="button"
              ref={cancelRef}
              className="btn-ghost"
              onClick={() => setAsking(false)}
            >
              Zostaw temat
            </button>
          </div>
        </>
      )}
      {failed && (
        <p className="alert mt-4" role="alert">
          Usuwanie się nie powiodło, temat zostaje. Sprawdź połączenie i spróbuj ponownie.
        </p>
      )}
    </section>
  );
}
