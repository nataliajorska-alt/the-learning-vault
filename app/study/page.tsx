"use client";

import "./study.css";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { ERRATA_QUIZ_SIZE, pickErrata } from "@/lib/errata";
import { useErrors, useTopics, useVaults } from "@/lib/firestore-data";
import { dueLabel, queueSummary } from "@/lib/learning-copy";
import { plPlural } from "@/lib/plural";
import { buildQueue } from "@/lib/queue";
import { estimateMinutes, MINIMUM_QUESTIONS } from "@/lib/study-plan";
import { MINIMUM_ROUTE, todayPlan, topicRoute } from "@/lib/today";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";
import type { Topic, Vault, VaultError } from "@/lib/types";

export default function StudyPage() {
  usePageTitle("Ucz mnie");
  const vaults = useVaults();
  const topics = useTopics();
  const errors = useErrors();
  const ready = Boolean(vaults && topics && errors);

  // Wejście wprost na /study#kolejka: lista powstaje po wczytaniu danych,
  // więc przeglądarka nie miała do czego przewinąć.
  useEffect(() => {
    if (ready && window.location.hash === "#kolejka") {
      document.getElementById("kolejka")?.scrollIntoView();
    }
  }, [ready]);

  return (
    <>
      <header className="page-head">
        <h1 className="page-title">Ucz mnie</h1>
        <p className="page-lead">Wybierz sposób, zależnie od czasu i ochoty.</p>
      </header>

      {!vaults || !topics || !errors ? (
        <PageSkeleton rows={4} label="Wczytuję kolejkę" />
      ) : topics.length === 0 ? (
        <div className="empty">
          <b>Nie ma jeszcze czego powtarzać</b>
          <p>Dodaj pierwszy temat z gotowych lekcji albo z własnych notatek.</p>
          <div className="actions mt-6">
            <Link href="/admin/preset" className="btn-primary">
              Wybierz gotową lekcję
            </Link>
            <Link href="/admin" className="btn-ghost">
              Dodaj własny temat
            </Link>
          </div>
        </div>
      ) : (
        <>
          <Modes topics={topics} errors={errors} />
          <Sections vaults={vaults} topics={topics} />
          <Queue vaults={vaults} topics={topics} />
        </>
      )}
    </>
  );
}

interface Mode {
  title: string;
  text: string;
  detail: string | null;
  action: { href: string; label: string } | null;
}

function Modes({ topics, errors }: { topics: Topic[]; errors: VaultError[] }) {
  const modes = useMemo<Mode[]>(() => {
    const plan = todayPlan(topics);
    const { fresh } = buildQueue(topics);
    const errata = pickErrata(errors).length;
    const mix = plan.reviews > 0 ? plan.start : null;

    return [
      {
        title: plan.reviews === 1 ? "Dzisiejsza powtórka" : "Miks dnia",
        text: mix
          ? "Najpilniejsze powtórki z różnych sekcji, pytania na przemian."
          : "Na dziś nie ma powtórek. Miks wróci, gdy przyjdzie kolejny termin.",
        detail: mix?.detail ?? null,
        action: mix && { href: mix.href, label: mix.label },
      },
      {
        title: "Tylko 3 pytania",
        text: "Na dni bez siły. Jeden temat, a passa liczy się tak samo.",
        detail: `Około ${estimateMinutes(MINIMUM_QUESTIONS)} min`,
        action:
          plan.reviews + plan.fresh > 0
            ? { href: MINIMUM_ROUTE, label: "Zacznij" }
            : null,
      },
      {
        title: "Powtórka Erraty",
        text:
          errors.length === 0
            ? "Errata jest pusta. Trafi tu każde pytanie z błędną odpowiedzią."
            : errata === 0
            ? "Na dziś zrobione. Dobre odpowiedzi liczą się raz dziennie."
            : "Pytania, na których już zdarzyła się pomyłka. Schodzą z listy po trzech dobrych odpowiedziach z rzędu.",
        detail:
          errata > 0
            ? `${errata} ${plPlural(errata, "pytanie", "pytania", "pytań")}, około ${estimateMinutes(errata)} min${
                errors.length > ERRATA_QUIZ_SIZE ? `, w Erracie ${errors.length}` : ""
              }`
            : null,
        action: errata > 0 ? { href: "/errors/quiz", label: "Powtórz Erratę" } : null,
      },
      {
        title: "Nowy temat",
        text: fresh[0]
          ? `Następny w kolejności: ${fresh[0].title}.`
          : "Wszystkie tematy są już otwarte.",
        detail: fresh[0] ? "Najpierw teoria, potem pierwszy test" : null,
        action: fresh[0]
          ? { href: topicRoute(fresh[0].id), label: "Otwórz temat" }
          : { href: "/admin/preset", label: "Dodaj temat" },
      },
    ];
  }, [topics, errors]);

  const main = modes.findIndex((m) => m.action);
  return (
    <ul className="slip modes rows">
      {modes.map((m, i) => (
        <li key={m.title} className="mode">
          <div className="mode-main">
            <h2 className="mode-title">{m.title}</h2>
            <p className="mode-text">{tidy(m.text)}</p>
            {m.detail && <p className="meta mt-1">{tidy(m.detail)}</p>}
          </div>
          {m.action && (
            <Link href={m.action.href} className={i === main ? "btn-primary" : "btn-paper"}>
              {m.action.label}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

function Sections({ vaults, topics }: { vaults: Vault[]; topics: Topic[] }) {
  const rows = useMemo(
    () =>
      vaults.flatMap((v) => {
        const mine = topics.filter((t) => t.vaultId === v.id);
        if (mine.length === 0) return [];
        const { reviews, fresh } = buildQueue(mine);
        return [{ vault: v, reviews: reviews.length, fresh: fresh.length }];
      }),
    [vaults, topics]
  );

  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">Z jednej sekcji</h2>
      </div>
      <ul className="rows cols">
        {rows.map(({ vault, reviews, fresh }) => (
          <li key={vault.id}>
            <Link
              href={
                reviews + fresh > 0
                  ? `/study/session/new?mode=vault&vault=${vault.slug}`
                  : `/vaults/${vault.slug}`
              }
              className="row-link"
            >
              <VaultIcon name={vault.icon} className="row-icon w-5 h-5" />
              <span className="row-main">
                <span className="row-title">{vault.name}</span>
                <span className="row-sub">
                  {queueSummary(reviews, fresh) || "Na dziś zrobione, zobacz tematy"}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Dłuższą listę zwijamy: nikt nie czyta setki tytułów, żeby wybrać jeden. */
const QUEUE_PREVIEW = 12;

function Queue({ vaults, topics }: { vaults: Vault[]; topics: Topic[] }) {
  const { reviews, fresh } = useMemo(() => buildQueue(topics), [topics]);
  const name = useMemo(() => new Map(vaults.map((v) => [v.id, v.name])), [vaults]);
  // Kto przyszedł z „Cała kolejka", ten chce całą.
  const [whole, setWhole] = useState(false);
  useEffect(() => setWhole(window.location.hash === "#kolejka"), []);
  if (reviews.length + fresh.length === 0) return null;

  return (
    <section className="section" id="kolejka">
      <div className="section-head">
        <h2 className="section-title">Cała kolejka</h2>
      </div>
      <p className="section-note">
        Od najpilniejszego. Kliknięcie otwiera sesję z tym jednym tematem.
      </p>
      <QueueList title="Powtórki" topics={reviews} name={name} whole={whole} />
      <QueueList title="Nowe" topics={fresh} name={name} whole={whole} />
    </section>
  );
}

function QueueList({
  title,
  topics,
  name,
  whole,
}: {
  title: string;
  topics: Topic[];
  name: Map<string, string>;
  whole: boolean;
}) {
  const [all, setAll] = useState(false);
  if (topics.length === 0) return null;
  const shown = all || whole ? topics : topics.slice(0, QUEUE_PREVIEW);
  return (
    <div className="queue-group">
      <h3 className="queue-title">
        {title} ({topics.length})
      </h3>
      <ul className="rows cols">
        {shown.map((t) => (
          <li key={t.id}>
            <Link href={topicRoute(t.id)} className="row-link">
              <span className="row-main">
                <span className="row-title">{tidy(t.title)}</span>
                <span className="row-sub">
                  {[name.get(t.vaultId), title === "Nowe" ? null : dueLabel(t)]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length < topics.length && (
        <button type="button" className="text-link mt-4" onClick={() => setAll(true)}>
          Pokaż pozostałe {topics.length - shown.length}
        </button>
      )}
    </div>
  );
}
