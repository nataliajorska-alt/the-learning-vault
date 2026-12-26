"use client";

import "./session.css";

import Link from "next/link";
import { useTopics, useVaults } from "@/lib/firestore-data";
import { queueSummary } from "@/lib/learning-copy";
import { buildQueue } from "@/lib/queue";
import { usePageTitle } from "@/lib/use-page-title";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { SessionFrame } from "./SessionFrame";

/** Wybór sekcji, z której ma powstać sesja. */
export function SectionPicker() {
  usePageTitle("Wybierz sekcję");
  const vaults = useVaults();
  const topics = useTopics();

  return (
    <SessionFrame title="Sesja z jednej sekcji" closeHref="/study" closeLabel="Wróć" narrow>
      <div className="ses-spread is-single">
        <section className="ses-page">
          <h1 className="ses-title">Z której sekcji?</h1>
          <ul className="ses-list mt-6">
            {(vaults ?? []).map((v) => {
              const mine = (topics ?? []).filter((t) => t.vaultId === v.id);
              const { reviews, fresh } = buildQueue(mine);
              const waiting = queueSummary(reviews.length, fresh.length);
              return (
                <li key={v.id}>
                  <VaultIcon name={v.icon} className="w-[22px] h-[22px] text-[color:var(--p-bronze)]" />
                  {mine.length === 0 ? (
                    <div>
                      <div className="ses-list-title">{v.name}</div>
                      <div className="ses-list-sub">Bez tematów</div>
                    </div>
                  ) : (
                    <Link href={`/study/session/new?mode=vault&vault=${v.slug}`} className="block">
                      <div className="ses-list-title underline decoration-[#6b4a26]/50 underline-offset-4">
                        {v.name}
                      </div>
                      <div className="ses-list-sub">{waiting || "Na dziś zrobione"}</div>
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </SessionFrame>
  );
}
