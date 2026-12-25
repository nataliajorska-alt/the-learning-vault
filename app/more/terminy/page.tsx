"use client";

import "../more.css";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useUser } from "@/lib/auth-context";
import {
  applyReschedule,
  loadHistory,
  markCalendarChecked,
  undoReschedule,
} from "@/lib/calendar-store";
import { useTopics } from "@/lib/firestore-data";
import { reviewDateLabel } from "@/lib/learning-copy";
import { plPlural } from "@/lib/plural";
import { dateShift, PER_DAY, rescheduleTopics, type Reschedule } from "@/lib/reschedule";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";

type State =
  | { kind: "intro" | "loading" | "failed" | "clean" }
  | { kind: "preview" | "saving" | "refused" | "saved" | "undoing"; rows: Reschedule[] }
  | { kind: "undone" };

const SHOWN = 12;
const topicsCount = (n: number) => `${n} ${plPlural(n, "temat", "tematy", "tematów")}`;

export default function DatesPage() {
  usePageTitle("Terminy powtórek");
  const uid = useUser()?.uid;
  const topics = useTopics();
  const [state, setState] = useState<State>({ kind: "intro" });

  async function check() {
    if (!uid || !topics) return;
    setState({ kind: "loading" });
    try {
      const { answers, errataSessions } = await loadHistory(uid);
      const rows = rescheduleTopics(topics, answers, errataSessions).sort(
        (a, b) => dateShift(a) - dateShift(b)
      );
      if (rows.length > 0) {
        setState({ kind: "preview", rows });
        return;
      }
      setState({ kind: "clean" });
      await markCalendarChecked(uid, new Date());
    } catch (e) {
      console.warn("Historia się nie wczytała", e);
      setState({ kind: "failed" });
    }
  }

  async function save(rows: Reschedule[]) {
    if (!uid) return;
    setState({ kind: "saving", rows });
    try {
      await applyReschedule(uid, rows);
      setState({ kind: "saved", rows });
    } catch (e) {
      console.warn("Nowe terminy się nie zapisały", e);
      setState({ kind: "refused", rows });
    }
  }

  async function undo(rows: Reschedule[]) {
    if (!uid) return;
    setState({ kind: "undoing", rows });
    try {
      await undoReschedule(uid, rows);
      setState({ kind: "undone" });
    } catch (e) {
      console.warn("Cofnięcie się nie zapisało", e);
      setState({ kind: "saved", rows });
    }
  }

  return (
    <>
      <Link href="/more" className="text-link mb-5">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Więcej
      </Link>
      <header className="page-head">
        <h1 className="page-title">Terminy powtórek</h1>
        <p className="page-lead">
          Dawniej każda dobra odpowiedź wydłużała odstęp, jakby była osobną powtórką. Osiem
          trafień w jeden wieczór odsuwało temat o ponad rok. Teraz liczy się cała sesja, a tu
          możesz przeliczyć tak samo stare terminy.
        </p>
      </header>

      <div className="slip" aria-live="polite">
        {(state.kind === "intro" || state.kind === "loading" || state.kind === "undone") && (
          <>
            <p className="dates-sum">
              {state.kind === "undone"
                ? "Przywrócone. Obowiązują terminy sprzed przeliczenia."
                : "Aplikacja przejrzy historię odpowiedzi i pokaże, co się zmieni. Nic nie zapisze bez twojej zgody."}
            </p>
            <div className="actions dates-foot">
              <button
                type="button"
                className="btn-primary"
                onClick={check}
                disabled={!topics || state.kind === "loading"}
              >
                {state.kind === "loading" ? "Czytam historię…" : "Sprawdź terminy"}
              </button>
            </div>
          </>
        )}

        {state.kind === "failed" && (
          <>
            <p className="dates-sum">
              Historia się nie wczytała. Do przeliczenia potrzebna jest cała, prosto z serwera,
              więc sprawdź internet i spróbuj ponownie.
            </p>
            <div className="actions dates-foot">
              <button type="button" className="btn-primary" onClick={check}>
                Spróbuj ponownie
              </button>
            </div>
          </>
        )}

        {state.kind === "clean" && (
          <>
            <p className="dates-sum">
              Wszystko się zgadza. Żaden termin nie wymaga poprawki.
            </p>
            <div className="actions dates-foot">
              <Link href="/" className="btn-primary">
                Wróć do „Dziś”
              </Link>
            </div>
          </>
        )}

        {"rows" in state && (
          <Rows
            state={state}
            onSave={() => save(state.rows)}
            onUndo={() => undo(state.rows)}
          />
        )}
      </div>
    </>
  );
}

function Rows({
  state,
  onSave,
  onUndo,
}: {
  state: Extract<State, { rows: Reschedule[] }>;
  onSave: () => void;
  onUndo: () => void;
}) {
  const { kind, rows } = state;
  const [all, setAll] = useState(false);
  const moved = rows.filter((r) => dateShift(r) !== 0);
  const done = kind === "saved" || kind === "undoing";

  return (
    <>
      <p className="dates-sum">
        {done
          ? "Zapisane. Nowe terminy już obowiązują, a najbliższe powtórki zobaczysz w „Dziś”."
          : summary(rows)}
      </p>
      {kind === "refused" && (
        <p className="alert mt-5" role="alert">
          Nie wszystko się zapisało, bo zabrakło połączenia. Spróbuj ponownie: to, co już się
          zapisało, zapisze się tak samo.
        </p>
      )}
      {moved.length > 0 && (
        <table className="dates">
          <thead>
            <tr>
              <th scope="col">Temat</th>
              <th scope="col">{done ? "Było" : "Jest"}</th>
              <th scope="col">{done ? "Jest" : "Będzie"}</th>
            </tr>
          </thead>
          <tbody>
            {moved.slice(0, all ? undefined : SHOWN).map((r) => (
              <tr key={r.topic.id}>
                <th scope="row">
                  {tidy(r.topic.title)}
                  <span>
                    {r.sessions} {plPlural(r.sessions, "sesja", "sesje", "sesji")}
                    <i>, ostatnia {reviewDateLabel(r.after.lastStudiedAt)}</i>
                  </span>
                </th>
                <td>
                  <s>{reviewDateLabel(r.topic.nextReview)}</s>
                </td>
                <td>{reviewDateLabel(r.after.nextReview)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!all && moved.length > SHOWN && (
        <button type="button" className="text-link mt-4" onClick={() => setAll(true)}>
          Pokaż wszystkie ({moved.length})
        </button>
      )}
      <div className="actions dates-foot">
        {done ? (
          <>
            <Link href="/" className="btn-primary">
              Przejdź do „Dziś”
            </Link>
            <button
              type="button"
              className="btn-paper"
              onClick={onUndo}
              disabled={kind === "undoing"}
            >
              {kind === "undoing" ? "Przywracam…" : "Przywróć stare terminy"}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn-primary"
              onClick={onSave}
              disabled={kind === "saving"}
            >
              {kind === "saving" ? "Zapisuję…" : "Zapisz nowe terminy"}
            </button>
            <Link href="/more" className="btn-paper">
              Zostaw stare
            </Link>
          </>
        )}
      </div>
    </>
  );
}

function summary(rows: readonly Reschedule[]) {
  const earlier = rows.filter((r) => dateShift(r) < 0).length;
  const later = rows.filter((r) => dateShift(r) > 0).length;
  const waiting = rows.length - earlier - later;
  const demoted = rows.filter(
    (r) => r.topic.status === "mastered" && r.after.status !== "mastered"
  ).length;
  const back = (n: number, when: string) =>
    n > 0 ? [`${topicsCount(n)} ${plPlural(n, "wróci", "wrócą", "wróci")} ${when}`] : [];
  const moves = [...back(earlier, "wcześniej"), ...back(later, "później")];

  return (
    <>
      <b>{moves.length > 0 ? moves.join(", ") : "Żaden termin się nie przesunie"}.</b>{" "}
      {demoted > 0 &&
        `${topicsCount(demoted)} ${plPlural(demoted, "przestanie", "przestaną", "przestanie")} uchodzić za ${plPlural(demoted, "opanowany", "opanowane", "opanowane")}, bo ${plPlural(demoted, "miał", "miały", "miało")} za mało prawdziwych powtórek. `}
      {waiting > 0 &&
        `W ${waiting} ${plPlural(waiting, "temacie", "tematach", "tematach")} zmieni się tylko długość odstępu. `}
      {earlier > 0 &&
        `Zaległe rozkładają się od jutra, najwyżej ${PER_DAY} powtórek na dzień.`}
    </>
  );
}
