"use client";

import { useEffect, useState } from "react";
import { WaxSeal } from "@/components/ui/WaxSeal";
import { reachedMilestone } from "@/lib/streak";

const KEY = "vault:milestone-celebrated";

const BLURB: Record<number, string> = {
  7: "Tydzień bez przerwy. Nawyk złapany.",
  30: "Miesiąc nauki dzień po dniu. To już nie przypadek.",
  100: "Sto dni z rzędu. Niewielu tu dochodzi.",
  365: "Rok. Cały rozdział życia w jednej passie.",
};

/** Karta gratulacyjna w dniu, w którym passa sięga 7, 30, 100 albo 365 dni.
 *  Pokazuje się raz na kamień. */
export function StreakMilestone({ streak }: { streak: number }) {
  const milestone = reachedMilestone(streak);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!milestone) return;
    try {
      if (milestone > Number(localStorage.getItem(KEY) ?? "0")) {
        setShow(true);
        localStorage.setItem(KEY, String(milestone));
      }
    } catch {
      // bez pamięci przeglądarki lepiej nie świętować przy każdym odświeżeniu
    }
  }, [milestone]);

  if (!milestone || !show) return null;

  return (
    <section className="slip milestone" aria-label="Kamień milowy passy">
      <WaxSeal size={76} label={String(milestone)} tone="oxblood" rotate={-6} />
      <div>
        <h2 className="section-title">{milestone} dni z rzędu</h2>
        <p>{BLURB[milestone]}</p>
      </div>
      <button type="button" className="btn-paper" onClick={() => setShow(false)}>
        Zamknij
      </button>
    </section>
  );
}
