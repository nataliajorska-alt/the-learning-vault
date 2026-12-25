"use client";

import { useEffect, useState } from "react";
import { writeWeeklyLetter } from "@/lib/ai-client";
import { useUser } from "@/lib/auth-context";
import { useErrors, useSessions, useTopics, useUserDoc } from "@/lib/firestore-data";
import { currentStreak } from "@/lib/today";

/** Klucz tygodnia ISO: ten sam od poniedziałku do niedzieli. */
function isoWeekKey(d = new Date()): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = (date.getUTCDay() + 6) % 7; // poniedziałek = 0
  date.setUTCDate(date.getUTCDate() - day + 3); // czwartek tego tygodnia
  const jan4 = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((date.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7
    );
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Niedzielny list z podsumowaniem tygodnia. To dodatek: gdy się nie uda,
 *  znika bez komunikatu o błędzie. */
export function WeeklyLetter() {
  const user = useUser();
  const sessions = useSessions(7);
  const topics = useTopics();
  const errors = useErrors();
  const userDoc = useUserDoc();
  const [letter, setLetter] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const ready = Boolean(user && sessions && topics && errors && userDoc);

  useEffect(() => {
    // Bez kompletu danych list opisywałby tydzień z samych zer.
    if (!user || !sessions || !topics || !errors || !userDoc) return;
    const cacheKey = `lv:weekly-letter:${user.uid}:${isoWeekKey()}`;
    try {
      const cached = window.localStorage.getItem(cacheKey);
      if (cached) {
        setLetter(cached);
        return;
      }
    } catch {
      // bez pamięci przeglądarki list napisze się od nowa
    }

    const ctrl = new AbortController();
    const attempted = sessions.reduce((s, x) => s + (x.questionsAttempted ?? 0), 0);
    const correct = sessions.reduce((s, x) => s + (x.questionsCorrect ?? 0), 0);
    void writeWeeklyLetter(
      {
        sessions: sessions.length,
        minutes: Math.round(sessions.reduce((s, x) => s + (x.duration ?? 0), 0) / 60),
        accuracy:
          attempted > 0
            ? ((correct / attempted) * 100).toFixed(1).replace(".", ",")
            : null,
        errata: errors.length,
        mastered: topics.filter((t) => t.status === "mastered").length,
        streak: currentStreak(userDoc),
      },
      ctrl.signal
    ).then((text) => {
      if (ctrl.signal.aborted) return;
      if (!text) {
        setFailed(true);
        return;
      }
      setLetter(text);
      try {
        window.localStorage.setItem(cacheKey, text);
      } catch {
        // j.w.
      }
    });
    return () => ctrl.abort();
    // List powstaje raz, z danych z chwili otwarcia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, ready]);

  if (failed || (!letter && !ready)) return null;

  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">Niedzielny list</h2>
      </div>
      <div className="slip letter" aria-busy={!letter}>
        {letter ? (
          <>
            <p className="letter-body">{letter}</p>
            <p className="letter-sign">Bibliotekarz</p>
          </>
        ) : (
          <p className="meta" role="status">
            Bibliotekarz pisze podsumowanie tygodnia. To potrwa kilka sekund.
          </p>
        )}
      </div>
    </section>
  );
}
