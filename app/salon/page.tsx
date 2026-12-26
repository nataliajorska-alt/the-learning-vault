"use client";

import "./salon.css";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ZoomTrigger } from "@/components/ui/Lightbox";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { useSalonPhrases, useTopics, useVaults } from "@/lib/firestore-data";
import { reviewDateLabel } from "@/lib/learning-copy";
import { toMillis } from "@/lib/queue";
import { salonEntries, type SalonEntry } from "@/lib/salon";
import { salonTopicOfDay } from "@/lib/today";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";

export default function SalonPage() {
  usePageTitle("Salon");
  const topics = useTopics();
  const phrases = useSalonPhrases();
  const vaults = useVaults();

  const entries = useMemo(
    () => topics && phrases && vaults && salonEntries(topics, phrases, vaults),
    [topics, phrases, vaults]
  );
  const today = useMemo(() => {
    const id = topics && phrases && salonTopicOfDay(topics, phrases)?.topic.id;
    return entries?.find((e) => e.topic.id === id) ?? null;
  }, [topics, phrases, entries]);

  return (
    <>
      <header className="page-head">
        <h1 className="page-title">Salon</h1>
        <p className="page-lead">
          Wiedzieć to połowa, druga to umieć o tym opowiedzieć. Najpierw mówisz po swojemu,
          potem porównujesz z gotowymi zdaniami.
        </p>
      </header>
      {!entries ? (
        <PageSkeleton rows={2} height={220} label="Otwieram Salon" />
      ) : entries.length === 0 ? (
        <div className="empty">
          <b>W Salonie jeszcze cicho</b>
          <p>
            Gotowe lekcje mają zdania do rozmowy od razu. We własnym temacie dopiszesz je
            w edytorze.
          </p>
          <div className="actions mt-6">
            <Link href="/admin/preset" className="btn-primary">
              Wybierz gotową lekcję
            </Link>
          </div>
        </div>
      ) : (
        <>
          {today && <TopicOfDay {...today} />}
          <Topics entries={entries} />
        </>
      )}
    </>
  );
}

function TopicOfDay({ topic, phrase, vault }: SalonEntry) {
  return (
    <section>
      <div className="section-head">
        <h2 className="section-title">Temat na dziś</h2>
      </div>
      <div className={`velvet salon-day ${topic.imageUrl ? "has-image" : ""}`}>
        <div>
          <blockquote>{tidy(phrase.short)}</blockquote>
          <h3>{tidy(topic.title)}</h3>
          <p>{vault.name}</p>
          <Link href={`/salon/${topic.id}`} className="btn-primary">
            Przećwicz ten temat
          </Link>
        </div>
        {topic.imageUrl && (
          <ZoomTrigger src={topic.imageUrl} caption={topic.imageCaption ?? topic.title}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={topic.imageUrl} alt={topic.imageCaption || topic.title} />
          </ZoomTrigger>
        )}
      </div>
    </section>
  );
}

function Topics({ entries }: { entries: SalonEntry[] }) {
  const [section, setSection] = useState("");
  const sections = useMemo(() => {
    const count = new Map<string, { name: string; order: number; n: number }>();
    for (const { vault } of entries) {
      const row = count.get(vault.id) ?? { name: vault.name, order: vault.order, n: 0 };
      count.set(vault.id, { ...row, n: row.n + 1 });
    }
    return [...count].sort((a, b) => a[1].order - b[1].order);
  }, [entries]);
  const active = sections.some(([id]) => id === section) ? section : "";
  const shown = entries.filter((e) => !active || e.vault.id === active);

  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">Wszystkie tematy</h2>
        {sections.length > 1 && (
          <label className="pick">
            <span>Sekcja</span>
            <select
              className="input"
              value={active}
              onChange={(e) => setSection(e.target.value)}
            >
              <option value="">Wszystkie ({entries.length})</option>
              {sections.map(([id, { name, n }]) => (
                <option key={id} value={id}>
                  {name} ({n})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="section-note">Od najdawniej ćwiczonych.</p>
      <ul className="rows cols">
        {shown.map(({ topic, vault }) => (
          <li key={topic.id}>
            <Link href={`/salon/${topic.id}`} className="row-link">
              <VaultIcon name={vault.icon} className="row-icon w-6 h-6" />
              <span className="row-main">
                <span className="row-title">{tidy(topic.title)}</span>
                <span className="row-sub">
                  {vault.name},{" "}
                  {toMillis(topic.lastShownInSalon)
                    ? `ostatnio ${reviewDateLabel(topic.lastShownInSalon)}`
                    : "jeszcze niećwiczony"}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
