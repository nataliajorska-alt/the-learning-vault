"use client";

import "@/components/home/home.css";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { FirstRunSeed } from "@/components/FirstRunSeed";
import { ErrataSlips } from "@/components/home/ErrataSlips";
import { OldDatesNotice } from "@/components/home/OldDatesNotice";
import { QuestionOfDay } from "@/components/home/QuestionOfDay";
import { TodayBook } from "@/components/home/TodayBook";
import { StreakMilestone } from "@/components/StreakMilestone";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { ShelfStrip } from "@/components/ui/ShelfStrip";
import { WeeklyLetter } from "@/components/WeeklyLetter";
import {
  ensureUserDoc,
  useErrors,
  useSalonPhrases,
  useTopics,
  useUserDoc,
  useVaults,
} from "@/lib/firestore-data";
import { isReviewDue } from "@/lib/queue";
import { currentStreak, salonTopicOfDay, streakLine } from "@/lib/today";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";

export default function TodayPage() {
  usePageTitle("Dziś");
  const vaults = useVaults();
  const topics = useTopics();
  const errors = useErrors();
  const userDoc = useUserDoc();
  const phrases = useSalonPhrases();

  useEffect(() => {
    ensureUserDoc().catch((e) => console.warn("Karta konta się nie zapisała", e));
  }, []);

  const shelf = useMemo(
    () =>
      (vaults ?? []).map((v) => ({
        id: v.id,
        slug: v.slug,
        name: v.name,
        due: (topics ?? []).filter((t) => t.vaultId === v.id && isReviewDue(t)).length,
      })),
    [vaults, topics]
  );
  const salon = useMemo(
    () => salonTopicOfDay(topics ?? [], phrases ?? []),
    [topics, phrases]
  );

  const now = new Date();
  const date = now.toLocaleDateString("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const firstRun = vaults?.length === 0;

  return (
    <>
      <header className="page-head today-head">
        <h1 className="page-title">
          {firstRun ? "Dzień dobry w bibliotece" : "Witaj znów, Natalio"}
        </h1>
        <p className="page-lead">
          <span className="first-letter-cap">{date}</span>. {userDoc && !firstRun && streakLine(userDoc)}
        </p>
      </header>

      {!vaults || !topics ? (
        <PageSkeleton label="Wczytuję plan na dziś" />
      ) : firstRun ? (
        <FirstRunSeed />
      ) : (
        <>
          <StreakMilestone streak={currentStreak(userDoc)} />
          <TodayBook topics={topics} vaults={vaults} />
          <OldDatesNotice topics={topics} userDoc={userDoc} />
          {now.getDay() === 0 && <WeeklyLetter />}

          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Na półce</h2>
              <Link href="/vaults" className="text-link">
                Wszystkie sekcje
              </Link>
            </div>
            <ShelfStrip vaults={shelf} />
          </section>

          <div className="home-pair">
            <QuestionOfDay topics={topics} vaults={vaults} />
            {salon && (
              <section>
                <div className="section-head">
                  <h2 className="section-title">Temat do rozmowy</h2>
                </div>
                <div className="velvet salon-teaser">
                  <h3 className="salon-teaser-title">{tidy(salon.topic.title)}</h3>
                  <p className="salon-teaser-text">{tidy(salon.phrase.short)}</p>
                  <Link href={`/salon/${salon.topic.id}`} className="btn-ghost">
                    Wejdź do Salonu
                  </Link>
                </div>
              </section>
            )}
          </div>

          {errors && errors.length > 0 && <ErrataSlips errors={errors} />}
        </>
      )}
    </>
  );
}
