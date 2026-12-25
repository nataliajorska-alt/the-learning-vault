"use client";

import "./errors.css";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { ERRATA_QUIZ_SIZE, pickErrata } from "@/lib/errata";
import {
  deleteError,
  markErrorRehabilitated,
  restoreError,
  useErrors,
  useRehabilitatedErrors,
  useTopics,
} from "@/lib/firestore-data";
import { reviewDateLabel } from "@/lib/learning-copy";
import { plPlural } from "@/lib/plural";
import { correctAnswerText, erratumWrongText } from "@/lib/question-format";
import { toMillis } from "@/lib/queue";
import { REHAB_THRESHOLD } from "@/lib/streak";
import { estimateMinutes } from "@/lib/study-plan";
import { loadQuestionsById } from "@/lib/study-store";
import { clip, tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";
import type { Question, Topic, VaultError } from "@/lib/types";

/** Od tylu pomyłek pytanie stoi na górze, w osobnej części. */
const STUBBORN = 3;
/** Tyle wierszy na start; reszta na życzenie. */
const PAGE = 15;

/** Wpis zdjęty przed chwilą zostaje w swoim miejscu, żeby dało się to cofnąć. */
type Gone = { entry: VaultError; why: "known" | "unfair" };

const byMistakes = (a: VaultError, b: VaultError) =>
  (b.timesWrong ?? 0) - (a.timesWrong ?? 0) ||
  toMillis(b.lastWrongAt) - toMillis(a.lastWrongAt) ||
  a.id.localeCompare(b.id);

export default function ErrorsPage() {
  usePageTitle("Errata");
  const errors = useErrors();
  const topics = useTopics();
  const [section, setSection] = useState("");

  const sections = useMemo(() => {
    const count = new Map<string, number>();
    for (const e of errors ?? []) {
      count.set(e.vaultName, (count.get(e.vaultName) ?? 0) + 1);
    }
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pl"));
  }, [errors]);

  // Ostatni wpis sekcji zszedł z listy: filtr nie ma już czego pokazywać.
  const active = sections.some(([name]) => name === section) ? section : "";
  const inSection = useMemo(
    () => (errors ?? []).filter((e) => !active || e.vaultName === active),
    [errors, active]
  );

  if (!errors) {
    return (
      <>
        <header className="page-head">
          <h1 className="page-title">Errata</h1>
        </header>
        <PageSkeleton rows={5} label="Wczytuję Erratę" />
      </>
    );
  }

  const n = errors.length;
  const ready = pickErrata(inSection).length;

  return (
    <>
      <header className="page-head page-head-row">
        <div>
          <h1 className="page-title">Errata</h1>
          <p className="page-lead">
            {n === 0
              ? "Tu trafia każde pytanie, na które padnie zła odpowiedź."
              : tidy(
                  `${n} ${plPlural(n, "pytanie", "pytania", "pytań")} do poprawki. ${
                    n === 1 ? "Zejdzie" : "Każde zejdzie"
                  } z listy po trzech dobrych odpowiedziach z rzędu, najwyżej jednej dziennie.`
                )}
          </p>
        </div>
        {ready > 0 && (
          <div className="errata-start">
            <Link
              href={active ? `/errors/quiz?sekcja=${encodeURIComponent(active)}` : "/errors/quiz"}
              className="btn-primary"
            >
              {active ? "Powtórz tę sekcję" : "Powtórz Erratę"}
            </Link>
            <p className="meta">
              {ready} {plPlural(ready, "pytanie", "pytania", "pytań")}, około{" "}
              {estimateMinutes(ready)} min
            </p>
          </div>
        )}
      </header>

      {n === 0 ? (
        <Empty hasTopics={(topics?.length ?? 0) > 0} />
      ) : (
        <Sheet
          key={active}
          entries={inSection}
          topics={topics ?? []}
          restingOnly={ready === 0}
          filter={
            sections.length > 1 && (
              <label className="pick">
                <span>Sekcja</span>
                <select
                  className="input"
                  value={active}
                  onChange={(e) => setSection(e.target.value)}
                >
                  <option value="">Wszystkie ({n})</option>
                  {sections.map(([name, count]) => (
                    <option key={name} value={name}>
                      {name} ({count})
                    </option>
                  ))}
                </select>
              </label>
            )
          }
        />
      )}
      <Left />
    </>
  );
}

function Empty({ hasTopics }: { hasTopics: boolean }) {
  return (
    <div className="empty">
      <b>Nie ma czego poprawiać</b>
      <p>
        {hasTopics
          ? "Wszystko, co się nie udało, jest już poprawione. Następne potknięcie samo się tu wpisze."
          : "Najpierw dodaj temat i odpowiedz na kilka pytań. Potknięcia zapiszą się same."}
      </p>
      <div className="actions mt-6">
        <Link href={hasTopics ? "/study" : "/admin/preset"} className="btn-primary">
          {hasTopics ? "Wybierz sesję" : "Wybierz gotową lekcję"}
        </Link>
      </div>
    </div>
  );
}

/* --- Arkusz: „jest" i „powinno być" ------------------------------------------ */

function Sheet({
  entries,
  topics,
  restingOnly,
  filter,
}: {
  entries: VaultError[];
  topics: Topic[];
  restingOnly: boolean;
  filter: React.ReactNode;
}) {
  const [gone, setGone] = useState<ReadonlyMap<string, Gone>>(new Map());
  const [whole, setWhole] = useState(false);
  const [covered, setCovered] = useState(false);
  const [peeked, setPeeked] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);

  const all = useMemo(
    () =>
      [
        ...entries.filter((e) => !gone.has(e.id)),
        ...[...gone.values()].map((g) => g.entry),
      ].sort(byMistakes),
    [entries, gone]
  );
  // Dwa czy trzy wiersze pod przyciskiem „pokaż resztę" to żadna oszczędność.
  const shown = whole || all.length <= PAGE + 3 ? all : all.slice(0, PAGE);
  const questions = useQuestions(shown);
  const topicIds = useMemo(() => new Set(topics.map((t) => t.id)), [topics]);

  function take(entry: VaultError, why: Gone["why"]) {
    setFailed(false);
    setGone((m) => new Map(m).set(entry.id, { entry, why }));
    (why === "known" ? markErrorRehabilitated : deleteError)(entry.id).catch((e) => {
      console.error("Errata nie przyjęła zmiany", e);
      putBack(entry.id);
      setFailed(true);
    });
  }
  function putBack(id: string) {
    setGone((m) => {
      const next = new Map(m);
      next.delete(id);
      return next;
    });
  }
  function undo({ entry }: Gone) {
    setFailed(false);
    putBack(entry.id);
    restoreError(entry).catch((e) => {
      console.error("Nie udało się przywrócić wpisu", e);
      setFailed(true);
    });
  }

  const groups = [
    { title: "Uciążliwe", rows: shown.filter((e) => e.timesWrong >= STUBBORN) },
    { title: "Pozostałe", rows: shown.filter((e) => e.timesWrong < STUBBORN) },
  ].filter((g) => g.rows.length > 0);

  return (
    <>
      <div className="errata-tools">
        {filter}
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setCovered((c) => !c);
            setPeeked(new Set());
          }}
        >
          {covered ? "Odkryj wszystkie poprawki" : "Zakryj poprawki i sprawdź się"}
        </button>
        {restingOnly && (
          <p className="meta">Na dziś powtórzone. Dobre odpowiedzi liczą się raz dziennie.</p>
        )}
      </div>
      {failed && (
        <p className="alert mb-4" role="alert">
          Serwer nie przyjął zmiany, więc wpis został bez zmian. Spróbuj jeszcze raz.
        </p>
      )}

      <div className="slip errata-sheet">
        <div className="errata-cols" aria-hidden>
          <span>Pytanie</span>
          <span>Jest</span>
          <span>Powinno być</span>
        </div>
        {groups.map((g) => (
          <section key={g.title} className="errata-group">
            {groups.length > 1 && <h2 className="section-title">{g.title}</h2>}
            <ol>
              {g.rows.map((e) => {
                const left = gone.get(e.id);
                return left ? (
                  <GoneRow key={e.id} gone={left} onUndo={() => undo(left)} />
                ) : (
                  <Row
                    key={e.id}
                    entry={e}
                    question={questions.get(e.questionId ?? "")}
                    theory={e.topicId && topicIds.has(e.topicId) ? e.topicId : null}
                    covered={covered && !peeked.has(e.id)}
                    onPeek={() => setPeeked((s) => new Set(s).add(e.id))}
                    onTake={(why) => take(e, why)}
                  />
                );
              })}
            </ol>
          </section>
        ))}
        {shown.length < all.length && (
          <button type="button" className="btn-paper errata-rest" onClick={() => setWhole(true)}>
            Pokaż pozostałe {all.length - shown.length}
          </button>
        )}
      </div>
    </>
  );
}

/** Treści pytań do widocznych wierszy. Raz wczytane nie wczytują się drugi raz. */
function useQuestions(entries: VaultError[]): ReadonlyMap<string, Question | null> {
  const [questions, setQuestions] = useState<ReadonlyMap<string, Question | null>>(new Map());
  const asked = useRef(new Set<string>());
  const ids = entries.map((e) => e.questionId ?? "").join("|");

  useEffect(() => {
    const missing = ids.split("|").filter((id) => id && !asked.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => asked.current.add(id));
    const put = (found: Map<string, Question>) =>
      setQuestions((m) => {
        const next = new Map(m);
        for (const id of missing) next.set(id, found.get(id) ?? null);
        return next;
      });
    loadQuestionsById(missing).then(put, () => put(new Map()));
  }, [ids]);

  return questions;
}

function Row({
  entry,
  question,
  theory,
  covered,
  onPeek,
  onTake,
}: {
  entry: VaultError;
  /** undefined: jeszcze się wczytuje; null: nie ma go w bazie */
  question: Question | null | undefined;
  theory: string | null;
  covered: boolean;
  onPeek: () => void;
  onTake: (why: Gone["why"]) => void;
}) {
  const [open, setOpen] = useState(false);
  const details = useId();
  const loading = Boolean(entry.questionId) && question === undefined;
  const text = question ? tidy(question.text) : "Popraw błąd";
  const right = tidy(question ? correctAnswerText(question) : entry.correctVersion);
  const wrong = erratumWrongText(entry, question);
  const why = tidy(question?.explanation || entry.context || "");
  const streak = Math.min(entry.correctStreak ?? 0, REHAB_THRESHOLD);
  const times = entry.timesWrong ?? 1;
  const long = right.length > 180;

  return (
    <li className="erratum">
      <div className="erratum-ask">
        <p className={`erratum-q ${loading ? "is-loading" : ""}`}>
          {loading ? "Wczytuję pytanie…" : text}
        </p>
        <p className="meta">
          {entry.vaultName}, {times} {plPlural(times, "pomyłka", "pomyłki", "pomyłek")}
        </p>
        {streak > 0 && (
          <p className="meta erratum-streak">
            <span className="pips" aria-hidden>
              {Array.from({ length: REHAB_THRESHOLD }, (_, i) => (
                <i key={i} className={i < streak ? "is-on" : ""} />
              ))}
            </span>
            {streak} z {REHAB_THRESHOLD} dobrych z rzędu
          </p>
        )}
      </div>
      <dl className="erratum-fix">
        <div>
          <dt>Jest</dt>
          <dd className="erratum-wrong">
            {wrong ? <s>{clip(tidy(wrong), 140)}</s> : "brak odpowiedzi"}
          </dd>
        </div>
        <div>
          <dt>Powinno być</dt>
          <dd className="erratum-right">
            {covered ? (
              <button type="button" className="cover" onClick={onPeek}>
                Odkryj
                <span className="sr-only"> poprawkę: {text}</span>
              </button>
            ) : (
              clip(right, 180)
            )}
          </dd>
        </div>
      </dl>
      <button
        type="button"
        className="erratum-more"
        aria-expanded={open}
        aria-controls={details}
        aria-label={`Wyjaśnienie: ${text}`}
        onClick={() => {
          setOpen((o) => !o);
          if (!open) onPeek();
        }}
      >
        <ChevronDown size={20} aria-hidden />
      </button>
      <div id={details} className="erratum-details" hidden={!open}>
        {long && <p>{right}</p>}
        {why && why !== right && <p>{why}</p>}
        <p className="meta">
          Ostatnia pomyłka: {reviewDateLabel(entry.lastWrongAt)}.
        </p>
        <div className="erratum-actions">
          {theory && (
            <Link href={`/czytelnia/${theory}`} className="text-link">
              Czytaj teorię
            </Link>
          )}
          <button type="button" className="text-link" onClick={() => onTake("known")}>
            Już to umiem
          </button>
          <button type="button" className="text-link" onClick={() => onTake("unfair")}>
            To nie był błąd, usuń
          </button>
        </div>
      </div>
    </li>
  );
}

function GoneRow({ gone, onUndo }: { gone: Gone; onUndo: () => void }) {
  const undo = useRef<HTMLButtonElement>(null);
  useEffect(() => undo.current?.focus({ preventScroll: true }), []);
  return (
    <li className="erratum is-gone">
      <p role="status">
        {gone.why === "known" ? "Zdjęte z Erraty: " : "Usunięte: "}
        <b>{clip(tidy(gone.entry.correctVersion), 90)}</b>
      </p>
      <button ref={undo} type="button" className="text-link" onClick={onUndo}>
        Cofnij
      </button>
    </li>
  );
}

/* --- Wpisy, które zeszły z listy ----------------------------------------------- */

function Left() {
  const left = useRehabilitatedErrors();
  const sorted = useMemo(
    () =>
      [...(left ?? [])].sort((a, b) => toMillis(b.lastWrongAt) - toMillis(a.lastWrongAt)),
    [left]
  );
  if (sorted.length === 0) return null;

  return (
    <details className="fold section">
      <summary>
        <h2 className="section-title">
          Zeszły z Erraty <span className="count">{sorted.length}</span>
        </h2>
        <ChevronDown size={20} aria-hidden />
      </summary>
      <ul className="rows cols">
        {sorted.map((e) => (
          <li key={e.id} className="errata-left">
            <p>{clip(tidy(e.correctVersion), 120)}</p>
            <p className="meta">
              {e.vaultName}, po {e.timesWrong}{" "}
              {plPlural(e.timesWrong, "pomyłce", "pomyłkach", "pomyłkach")}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
