"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useUser } from "@/lib/auth-context";
import { dueLabel, queueSummary, reviewDateLabel } from "@/lib/learning-copy";
import { PrintPlate, PrintStrip } from "@/components/ui/Print";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { plPlural } from "@/lib/plural";
import { PRINTS, wholePlate } from "@/lib/prints";
import { reviewsOnDay } from "@/lib/queue";
import {
  isResumable,
  loadSavedSession,
  type SavedSession,
} from "@/lib/session-persistence";
import { MINIMUM_ROUTE, printOfDay, todayPlan, topicRoute } from "@/lib/today";
import { tidy } from "@/lib/typography";
import type { Topic, Vault } from "@/lib/types";

/** Tyle powtórek naraz zaczyna przytłaczać; wtedy mówimy, że nie trzeba wszystkich. */
const BACKLOG = 12;

/** Otwarta księga: po lewej co i ile na dziś, po prawej z czego to się składa. */
export function TodayBook({ topics, vaults }: { topics: Topic[]; vaults: Vault[] }) {
  const uid = useUser()?.uid;
  const plan = useMemo(() => todayPlan(topics), [topics]);
  const [saved, setSaved] = useState<SavedSession | null>(null);

  // Zapis sesji leży w przeglądarce, więc znamy go dopiero po zamontowaniu.
  useEffect(() => {
    if (!uid) return;
    const s = loadSavedSession(uid);
    setSaved(isResumable(s, null) ? s : null);
  }, [uid]);

  const vaultOf = (t: Topic) => vaults.find((v) => v.id === t.vaultId);
  const { start, lineup, upcoming, freshNext } = plan;
  const startAgain = start && start.href !== saved?.route ? start : null;
  // Pusty dzień ma już własną rycinę, na całą prawą stronę.
  const strip = lineup.length > 0 && <PrintStrip print={printOfDay(vaults.map((v) => v.slug))} />;

  return (
    <section className="today" aria-label="Plan na dziś">
      {strip && <div className="slip loose-leaf">{strip}</div>}
      <div className="tome">
        <div className="tome-spread">
          <div className="tome-page">
            <h2 className="today-sum">
              {start ? tidy(queueSummary(plan.reviews, plan.fresh)) : "Na dziś wszystko"}
            </h2>

            {saved ? (
              <p className="today-note">
                Sesja „{tidy(saved.title)}” czeka w połowie: {saved.answers.length} z{" "}
                {saved.questionIds.length}{" "}
                {plPlural(saved.questionIds.length, "pytania", "pytań", "pytań")} za tobą.
              </p>
            ) : start ? (
              <p className="today-note">
                {plan.reviews > BACKLOG
                  ? "Zaległości nie trzeba nadrabiać jednego dnia. Sesja bierze najpilniejsze."
                  : `${start.detail}.`}
              </p>
            ) : (
              <p className="today-note">
                {upcoming
                  ? `Najbliższa powtórka: ${tidy(upcoming.title)}, ${reviewDateLabel(upcoming.nextReview)}.`
                  : "W bibliotece nie ma jeszcze żadnego tematu."}
              </p>
            )}

            <div className="actions mt-6">
              {saved && (
                <Link href={saved.route} className="btn-primary">
                  Wróć do sesji
                </Link>
              )}
              {startAgain && (
                <Link href={startAgain.href} className={saved ? "btn-paper" : "btn-primary"}>
                  {startAgain.label}
                </Link>
              )}
              {!saved && plan.reviews > 0 && (
                <Link href={MINIMUM_ROUTE} className="btn-paper">
                  Tylko 3 pytania
                </Link>
              )}
              {!saved && !start && (
                <Link href={topics.length > 0 ? "/errors/quiz" : "/admin/preset"} className="btn-primary">
                  {topics.length > 0 ? "Powtórz Erratę" : "Wybierz pierwszy temat"}
                </Link>
              )}
            </div>
            {start && !saved && plan.reviews > BACKLOG && (
              <p className="meta mt-3">{start.detail}</p>
            )}
            {strip && <div className="vignette">{strip}</div>}

            <Forecast topics={topics} />
          </div>

          <div className="tome-page">
            {lineup.length > 0 ? (
              <>
                <h3 className="section-title today-lineup-title">
                  {plan.reviews > 1
                    ? "W tym miksie"
                    : plan.reviews === 1
                    ? "Czeka jeden temat"
                    : "Nieotwarte tematy"}
                </h3>
                <ul className="rows">
                  {lineup.map((t) => (
                    <li key={t.id}>
                      <Link href={topicRoute(t.id)} className="row-link">
                        <VaultIcon name={vaultOf(t)?.icon ?? ""} className="row-icon w-6 h-6" />
                        <span className="row-main">
                          <span className="row-title">{tidy(t.title)}</span>
                          <span className="row-sub">
                            {[vaultOf(t)?.name, dueLabel(t)].filter(Boolean).join(", ")}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <PrintPlate plate={wholePlate(PRINTS.lamp)} />
                <h3 className="section-title today-lineup-title mt-6">Jeśli jest ochota na więcej</h3>
                <p className="today-aside">
                  Powtórka przed terminem utrwala, ale nie wydłuża odstępu. Lepszy ruch to
                  nowy temat albo rozmowa w Salonie.
                </p>
              </>
            )}

            <div className="today-foot">
              {freshNext && (
                <Link href={topicRoute(freshNext.id)} className="text-link">
                  Zacznij coś nowego: {tidy(freshNext.title)}
                </Link>
              )}
              {plan.reviews + plan.fresh > lineup.length && (
                <Link href="/study#kolejka" className="text-link">
                  Cała kolejka ({plan.reviews + plan.fresh})
                </Link>
              )}
              {lineup.length === 0 && (
                <Link href="/admin" className="text-link">
                  Dodaj temat
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Ile powtórek przypada na najbliższe dni, żeby wiedzieć, czy dziś odpuścić. */
function Forecast({ topics }: { topics: Topic[] }) {
  const data = useMemo(() => {
    const now = Date.now();
    return DAYS.map((d) => {
      const date = new Date(now);
      date.setDate(date.getDate() + d);
      return {
        n: reviewsOnDay(topics, d, now),
        short: date.toLocaleDateString("pl-PL", { weekday: "short" }).replace(".", ""),
        long: d === 1 ? "jutro" : date.toLocaleDateString("pl-PL", { weekday: "long" }),
      };
    });
  }, [topics]);
  const max = Math.max(...data.map((d) => d.n));

  if (topics.length === 0) return null;
  return (
    <div className="forecast">
      <h3 className="forecast-title">Powtórki w kolejnych dniach</h3>
      {max === 0 ? (
        <p className="meta">Przez najbliższy tydzień kalendarz jest pusty.</p>
      ) : (
        <ol className="forecast-days">
          {data.map((d) => (
            <li
              key={d.long}
              title={`${d.long}: ${d.n} ${plPlural(d.n, "powtórka", "powtórki", "powtórek")}`}
            >
              <span className="forecast-n">{d.n}</span>
              <span
                className="forecast-bar"
                aria-hidden
                style={{ height: d.n === 0 ? 0 : Math.max(5, Math.round((d.n / max) * 52)) }}
              />
              <span className="forecast-day">
                <span aria-hidden>{d.short}</span>
                <span className="sr-only">{d.long}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
