"use client";

import "../more.css";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ChevronDown } from "lucide-react";
import { useUser } from "@/lib/auth-context";
import { useTopics } from "@/lib/firestore-data";
import { REPLACED } from "@/lib/lesson-history";
import {
  byLesson,
  planUpdate,
  reversed,
  type ChangedLesson,
  type LessonChange,
} from "@/lib/lesson-update";
import { applyChanges, loadLessonCopies, undoChanges } from "@/lib/lesson-update-store";
import { plPlural } from "@/lib/plural";
import { correctAnswerText } from "@/lib/question-format";
import type { SaveResult } from "@/lib/topic-store";
import type { Question, QuestionVersion } from "@/lib/types";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";

type State =
  | { kind: "intro" | "loading" | "failed" | "refused" }
  | { kind: "ready" | "saving"; fixes: LessonChange[]; undoable: LessonChange[] }
  | { kind: "saved"; result: SaveResult; undoable: LessonChange[] }
  | { kind: "undoing"; undoable: LessonChange[] }
  | { kind: "undone"; result: SaveResult };

const SHOWN = 12;
const questionsCount = (n: number) => `${n} ${plPlural(n, "pytanie", "pytania", "pytań")}`;

export default function LessonsPage() {
  usePageTitle("Aktualizacja lekcji");
  const uid = useUser()?.uid;
  const topics = useTopics();
  const [state, setState] = useState<State>({ kind: "intro" });
  const { kind } = state;

  // Po każdym kroku przycisk znika, więc fokus przechodzi na zdanie o wyniku.
  const outcome = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (kind !== "intro" && !BUSY.has(kind)) outcome.current?.focus({ preventScroll: true });
  }, [kind]);

  async function check() {
    if (!uid || !topics) return;
    setState({ kind: "loading" });
    try {
      const [{ PRESETS }, copies] = await Promise.all([
        import("@/app/admin/preset/presets"),
        loadLessonCopies(uid),
      ]);
      const library = PRESETS.flatMap((p) => p.payload.questions);
      setState({ kind: "ready", ...planUpdate({ library, replaced: REPLACED, topics, ...copies }) });
    } catch (e) {
      console.warn("Lekcje się nie wczytały", e);
      setState({ kind: "failed" });
    }
  }

  async function save(fixes: LessonChange[], undoable: LessonChange[]) {
    setState({ kind: "saving", fixes, undoable });
    try {
      const result = await applyChanges(fixes);
      setState({ kind: "saved", result, undoable: fixes.map(reversed) });
    } catch (e) {
      console.warn("Nowe wersje się nie zapisały", e);
      setState({ kind: "refused" });
    }
  }

  async function undo(undoable: LessonChange[]) {
    setState({ kind: "undoing", undoable });
    try {
      setState({ kind: "undone", result: await undoChanges(undoable) });
    } catch (e) {
      console.warn("Stare wersje się nie zapisały", e);
      setState({ kind: "refused" });
    }
  }

  return (
    <>
      <Link href="/more" className="text-link mb-5">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Więcej
      </Link>
      <header className="page-head">
        <h1 className="page-title">Aktualizacja lekcji</h1>
        <p className="page-lead">
          {tidy(
            "Gotowe lekcje dostają poprawki, ale temat na twoim koncie to kopia z dnia dodania. Tu porównasz ją z biblioteką i przeniesiesz poprawki do siebie. Terminy i wyniki zostają, a pytań zmienionych ręcznie aktualizacja nie rusza."
          )}
        </p>
      </header>

      <div className="slip">
        <p ref={outcome} tabIndex={-1} className="dates-sum">
          {message(state)}
        </p>
        {"fixes" in state && state.fixes.length > 0 && (
          <Lessons lessons={byLesson(state.fixes)} />
        )}
        <div className="actions dates-foot">
          {"fixes" in state && state.fixes.length > 0 ? (
            <>
              <button
                type="button"
                className="btn-primary"
                onClick={() => save(state.fixes, state.undoable)}
                disabled={kind === "saving"}
              >
                {kind === "saving"
                  ? "Zapisuję…"
                  : `Zaktualizuj ${questionsCount(state.fixes.length)}`}
              </button>
              <Link href="/more" className="btn-paper">
                Zostaw stare
              </Link>
            </>
          ) : "undoable" in state ? (
            <>
              <Link href="/" className="btn-primary">
                Przejdź do „Dziś”
              </Link>
              {state.undoable.length > 0 && (
                <button
                  type="button"
                  className="btn-paper"
                  onClick={() => undo(state.undoable)}
                  disabled={kind === "undoing"}
                >
                  {kind === "undoing" ? "Przywracam…" : "Przywróć stare wersje"}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={check}
              disabled={!topics || kind === "loading"}
            >
              {kind === "loading"
                ? "Porównuję lekcje…"
                : kind === "failed" || kind === "refused"
                  ? "Spróbuj ponownie"
                  : "Sprawdź lekcje"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

const BUSY: ReadonlySet<State["kind"]> = new Set(["loading", "saving", "undoing"]);

function message(state: State) {
  if ("result" in state && state.result === "queued") {
    return "Zapisane na tym urządzeniu. Wyśle się, gdy wróci internet.";
  }
  switch (state.kind) {
    case "intro":
    case "loading":
      return "Aplikacja porówna pytania na twoim koncie z biblioteką i pokaże, co się zmieni. Nic nie zapisze bez twojej zgody.";
    case "failed":
      return "Lekcje się nie wczytały. Sprawdź internet i spróbuj ponownie.";
    case "refused":
      return "Nie wszystko się zapisało. Sprawdź internet i spróbuj ponownie: na liście będzie już tylko to, co zostało.";
    case "saved":
      return "Zapisane. Nowe wersje zobaczysz przy najbliższej powtórce. Stare też zostają, więc można do nich wrócić.";
    case "undoing":
      return "Przywracam stare wersje pytań.";
    case "undone":
      return "Przywrócone. Na koncie są znowu stare wersje pytań.";
    default:
      return state.fixes.length > 0 ? found(state.fixes) : upToDate(state.undoable.length);
  }
}

function found(fixes: readonly LessonChange[]) {
  const lessons = new Set(fixes.map((f) => f.topic.id)).size;
  return (
    <>
      <b>
        {questionsCount(fixes.length)} w {lessons} {lessons === 1 ? "lekcji" : "lekcjach"}{" "}
        {plPlural(fixes.length, "ma", "mają", "ma")} nowszą wersję.
      </b>{" "}
      Rozwiń lekcję, żeby porównać. W środku widać dobre odpowiedzi, więc zaglądaj z umiarem.
    </>
  );
}

function upToDate(updated: number) {
  return (
    <>
      <b>Nie ma nic do zaktualizowania.</b> Pytania niezmienione ręcznie są już takie jak w
      bibliotece.
      {updated > 0 &&
        ` Przy ${updated} ${plPlural(updated, "pytaniu", "pytaniach", "pytaniach")} została też stara wersja, więc można do niej wrócić.`}
    </>
  );
}

function Lessons({ lessons }: { lessons: readonly ChangedLesson[] }) {
  const [all, setAll] = useState(false);
  // Dwa czy trzy wiersze pod „Pokaż wszystkie" to żadna oszczędność.
  const shown = all || lessons.length <= SHOWN + 3 ? lessons : lessons.slice(0, SHOWN);
  return (
    <>
      <div className="fixes">
        {shown.map(({ topic, changes }) => (
          <details key={topic.id} className="fix">
            <summary>
              <h2>{tidy(topic.title)}</h2>
              <span className="meta">{questionsCount(changes.length)}</span>
              <ChevronDown size={20} aria-hidden />
            </summary>
            {changes.map((c) => (
              <Compared key={c.question.id} {...c} />
            ))}
          </details>
        ))}
      </div>
      {shown.length < lessons.length && (
        <button type="button" className="text-link mt-4" onClick={() => setAll(true)}>
          Pokaż wszystkie lekcje ({lessons.length})
        </button>
      )}
    </>
  );
}

function Compared({ question, next }: LessonChange) {
  const was = question.explanation ?? "";
  // Poprawka zwykle tylko dopisuje zdanie, więc nie powtarzamy całości dwa razy.
  const added = next.explanation.startsWith(was) ? next.explanation.slice(was.length) : null;
  return (
    <section className="fix-q">
      <h3>{tidy(question.text)}</h3>
      <div className="fix-sides">
        <Side
          label="Jest"
          question={question}
          version={question}
          note={added === null ? `Wyjaśnienie: ${was}` : ""}
        />
        <Side
          label="Będzie"
          question={question}
          version={next}
          note={
            added === null
              ? `Wyjaśnienie: ${next.explanation}`
              : added && `Nowe w wyjaśnieniu: ${added}`
          }
        />
      </div>
    </section>
  );
}

function Side({
  label,
  question,
  version,
  note,
}: {
  label: string;
  question: Question;
  version: QuestionVersion;
  note: string;
}) {
  const right = correctAnswerText({ ...question, ...version });
  return (
    <div>
      <h4>{label}</h4>
      <ul>
        {(version.options ?? [right]).map((option) => (
          <li key={option} className={option === right ? "is-right" : ""}>
            {option === right && <Check className="w-4 h-4" aria-label="dobra odpowiedź:" />}
            <span>{tidy(option)}</span>
          </li>
        ))}
      </ul>
      {note && <p>{tidy(note)}</p>}
    </div>
  );
}
