"use client";

import "@/components/stats/stats.css";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Register } from "@/components/stats/Register";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import {
  useAttempts,
  useSessions,
  useTopics,
  useUserDoc,
  useVaults,
  type AttemptRow,
  type UserDoc,
} from "@/lib/firestore-data";
import { plPlural } from "@/lib/plural";
import { toMillis } from "@/lib/queue";
import {
  accuracy,
  accuracyByVault,
  countedSessions,
  durationText,
  HISTORY_DAYS,
  sessionLabel,
  sessionTime,
  studyWeeks,
  sum,
  totalsOfDays,
  totalsText,
  weakSpots,
  WEEKS,
  type Week,
} from "@/lib/stats";
import { GRACE_COOLDOWN_DAYS, graceAvailable } from "@/lib/streak";
import { currentStreak, MIX_ROUTE, topicRoute } from "@/lib/today";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";
import type { StudySession, Topic, Vault } from "@/lib/types";

export default function StatsPage() {
  usePageTitle("Statystyki");
  const topics = useTopics();
  const vaults = useVaults();
  const user = useUserDoc();
  const allSessions = useSessions(HISTORY_DAYS);
  const attempts = useAttempts(30);

  const sessions = useMemo(() => allSessions && countedSessions(allSessions), [allSessions]);
  const weeks = useMemo(() => sessions && studyWeeks(sessions), [sessions]);
  const ready = topics && vaults && sessions && weeks && attempts;

  return (
    <>
      <header className="page-head">
        <h1 className="page-title">Statystyki</h1>
        {ready && sessions.length > 0 && (
          <p className="page-lead">
            Ostatnie siedem dni: {totalsText(totalsOfDays(weeks, 7))}. Tydzień wcześniej:{" "}
            {totalsText(totalsOfDays(weeks, 7, 7))}.
          </p>
        )}
      </header>
      {!ready ? (
        <PageSkeleton rows={2} height={320} label="Liczę sesje" />
      ) : sessions.length === 0 ? (
        <div className="empty">
          <b>Dziennik jest jeszcze czysty</b>
          <p>
            {topics.length > 0
              ? `Przez ostatnie ${WEEKS} tygodni nie było żadnej sesji. Pierwsza od razu się tu wpisze.`
              : "Dodaj pierwszą lekcję, a po sesji zobaczysz tu regularność, wyniki i słabe punkty."}
          </p>
          <div className="actions mt-6">
            <Link
              href={topics.length > 0 ? MIX_ROUTE : "/admin/preset"}
              className="btn-primary"
            >
              {topics.length > 0 ? "Zacznij miks" : "Wybierz gotową lekcję"}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <section className="slip ledger">
            <h2 className="section-title">Dziennik z {WEEKS} tygodni</h2>
            <div className="ledger-spread">
              <Register weeks={weeks} />
              <Summary weeks={weeks} user={user} topics={topics} />
            </div>
          </section>
          <Weak attempts={attempts} topics={topics} vaults={vaults} />
          <Sessions sessions={sessions} topics={topics} vaults={vaults} />
        </>
      )}
    </>
  );
}

const days = (n: number) => `${n} ${plPlural(n, "dzień", "dni", "dni")}`;

function Summary({
  weeks,
  user,
  topics,
}: {
  weeks: Week[];
  user: UserDoc | null;
  topics: Topic[];
}) {
  const all = sum(weeks);
  const allDays = weeks.flatMap((w) => w.days);
  const streak = currentStreak(user);
  const longest = Math.max(streak, user?.longestStreak ?? 0);
  const mastered = topics.filter((t) => t.status === "mastered").length;

  const facts: [string, string, string][] = [
    [
      "Passa",
      days(streak),
      `${streak === longest && streak > 0 ? "To twój rekord." : `Rekord: ${days(longest)}.`} ${graceNote(user)}`,
    ],
    [
      "Dni z nauką",
      `${allDays.filter((d) => d.questions > 0).length} z ${allDays.length}`,
      `${all.sessions} ${plPlural(all.sessions, "sesja", "sesje", "sesji")}, średnio ${durationText(all.seconds / all.sessions)}.`,
    ],
    [
      "Dobre odpowiedzi",
      `${accuracy(all)}%`,
      `Z ${all.questions} pytań, razem ${durationText(all.seconds)}.`,
    ],
    [
      "Opanowane tematy",
      `${mastered} z ${topics.length}`,
      "Wracają najwcześniej po miesiącu.",
    ],
  ];

  return (
    <dl className="ledger-facts">
      {facts.map(([label, value, note]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <b>{value}</b>
            <span>{tidy(note)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Jeden wolny dzień na tydzień nie przerywa passy. Tu widać, czy jeszcze jest. */
function graceNote(user: UserDoc | null, now = new Date()): string {
  const used = toMillis(user?.lastGraceAt);
  if (graceAvailable(used ? new Date(used) : null, now)) {
    return "Jeden wolny dzień jej nie przerwie.";
  }
  const back = new Date(used);
  back.setDate(back.getDate() + GRACE_COOLDOWN_DAYS);
  return `Wolny dzień wykorzystany, następny od ${back.toLocaleDateString("pl-PL", { day: "numeric", month: "long" })}.`;
}

function Weak({
  attempts,
  topics,
  vaults,
}: {
  attempts: AttemptRow[];
  topics: Topic[];
  vaults: Vault[];
}) {
  const spots = useMemo(() => weakSpots(attempts, topics), [attempts, topics]);
  const sections = useMemo(
    () => accuracyByVault(attempts, topics, vaults),
    [attempts, topics, vaults]
  );
  if (spots.length === 0 && sections.length === 0) return null;
  return (
    <div className="stats-pair">
      <section>
        <div className="section-head">
          <h2 className="section-title">Słabe punkty</h2>
        </div>
        <p className="section-note">
          Tematy z największą liczbą błędów w ostatnich 30 dniach. Kliknięcie otwiera sesję.
        </p>
        {spots.length === 0 ? (
          <p className="meta">Żaden temat nie ma dwóch błędów. Nie ma czego łatać.</p>
        ) : (
          <ul className="rows">
            {spots.map(({ topic, wrong, total, skill }) => (
              <li key={topic.id}>
                <Link href={topicRoute(topic.id)} className="row-link">
                  <span className="row-main">
                    <span className="row-title">{tidy(topic.title)}</span>
                    <span className="row-sub">
                      {tidy(
                        `${wrong} ${plPlural(wrong, "błąd", "błędy", "błędów")} na ${total} ${plPlural(total, "odpowiedź", "odpowiedzi", "odpowiedzi")}${skill ? `, najczęściej: ${skill}` : ""}`
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {sections.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="section-title">Dobre odpowiedzi w sekcjach</h2>
          </div>
          <p className="section-note">Ostatnie 30 dni, od najsłabszej.</p>
          <ul className="meters">
            {sections.map(({ vault, pct, total }) => (
              <li key={vault.id} title={`${total} ${plPlural(total, "odpowiedź", "odpowiedzi", "odpowiedzi")}`}>
                <span>{vault.name}</span>
                <i aria-hidden>
                  <i style={{ width: `${pct}%` }} />
                </i>
                <b className="num">{pct}%</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const PAGE = 8;

function Sessions({
  sessions,
  topics,
  vaults,
}: {
  sessions: StudySession[];
  topics: Topic[];
  vaults: Vault[];
}) {
  const [limit, setLimit] = useState(PAGE);
  const topicById = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);
  const vaultById = useMemo(() => new Map(vaults.map((v) => [v.id, v])), [vaults]);
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">Ostatnie sesje</h2>
      </div>
      <table className="sessions">
        <thead>
          <tr>
            <th scope="col">Sesja</th>
            <th scope="col">Dobrze</th>
            <th scope="col">Czas</th>
          </tr>
        </thead>
        <tbody>
          {sessions.slice(0, limit).map((s) => (
            <tr key={s.id}>
              <th scope="row">
                {tidy(sessionLabel(s, topicById, vaultById))}
                <span>{sessionTime(s.startedAt)}</span>
              </th>
              <td>
                {s.questionsCorrect} z {s.questionsAttempted}
              </td>
              <td>{durationText(s.duration)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sessions.length > limit && (
        <button
          type="button"
          className="btn-ghost mt-5"
          onClick={() => setLimit((n) => n + 20)}
        >
          Pokaż wcześniejsze
        </button>
      )}
    </section>
  );
}
