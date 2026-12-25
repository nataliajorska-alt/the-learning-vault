"use client";

import { useState } from "react";
import Link from "next/link";
import { useUser } from "@/lib/auth-context";
import { markCalendarChecked } from "@/lib/calendar-store";
import { hasOldSchedule } from "@/lib/reschedule";
import type { UserDoc } from "@/lib/firestore-data";
import type { Topic } from "@/lib/types";

/** Jednorazowa propozycja dla kont, które uczyły się przed poprawką algorytmu. */
export function OldDatesNotice({ topics, userDoc }: { topics: Topic[]; userDoc: UserDoc | null }) {
  const uid = useUser()?.uid;
  const [hidden, setHidden] = useState(false);
  if (hidden || !uid || !userDoc || userDoc.calendarCheckedAt || !hasOldSchedule(topics)) {
    return null;
  }
  return (
    <section className="board old-dates" aria-labelledby="old-dates">
      <div>
        <h2 id="old-dates">Część tematów może wrócić za późno</h2>
        <p>
          Dawny algorytm odsuwał powtórki zbyt daleko. Możesz przeliczyć terminy na podstawie
          swoich sesji i zobaczyć zmiany, zanim je zapiszesz.
        </p>
      </div>
      <div className="actions">
        <Link href="/more/terminy" className="btn-primary">
          Sprawdź terminy
        </Link>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setHidden(true);
            markCalendarChecked(uid, new Date()).catch((e) =>
              console.warn("Odłożenie się nie zapisało", e)
            );
          }}
        >
          Nie teraz
        </button>
      </div>
    </section>
  );
}
