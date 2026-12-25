"use client";

import "@/components/ui/shelf.css";
import "../vaults.css";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TopicCard } from "@/components/TopicCard";
import { spineFor } from "@/components/ui/Bookcase";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { useTopics, useVaultBySlug } from "@/lib/firestore-data";
import { queueSummary } from "@/lib/learning-copy";
import { plPlural } from "@/lib/plural";
import { buildQueue, isTopicDue, toMillis } from "@/lib/queue";
import { usePageTitle } from "@/lib/use-page-title";
import type { Topic, Vault } from "@/lib/types";

export default function VaultDetailPage({ params }: { params: { slug: string } }) {
  const vault = useVaultBySlug(params.slug);
  const topics = useTopics(vault?.id);
  usePageTitle(vault === null ? "Nie ma takiej sekcji" : vault?.name);

  if (vault === null) {
    return (
      <div className="page-message">
        <h1>Nie ma takiej sekcji</h1>
        <p>Adres jest nieaktualny albo sekcja należy do innego konta.</p>
        <div className="page-message-actions">
          <Link href="/vaults" className="btn-primary">
            Zobacz wszystkie sekcje
          </Link>
        </div>
      </div>
    );
  }
  return (
    <>
      <Link href="/vaults" className="text-link mb-5">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Sekcje
      </Link>
      {vault && topics ? (
        <VaultView vault={vault} topics={topics} />
      ) : (
        <PageSkeleton rows={3} height={150} label="Wczytuję tematy" />
      )}
    </>
  );
}

function VaultView({ vault, topics }: { vault: Vault; topics: Topic[] }) {
  const { reviews, fresh, later, mastered } = useMemo(() => {
    const queue = buildQueue(topics);
    return {
      ...queue,
      later: topics
        .filter((t) => !isTopicDue(t))
        .sort((a, b) => toMillis(a.nextReview) - toMillis(b.nextReview)),
      mastered: topics.filter((t) => t.status === "mastered").length,
    };
  }, [topics]);
  const waiting = queueSummary(reviews.length, fresh.length);
  const addHref = `/admin?sekcja=${vault.slug}`;

  return (
    <>
      <header className="vault-head">
        <div className={`vault-cover ${spineFor(vault.slug)}`} aria-hidden>
          <VaultIcon name={vault.icon} className="w-7 h-7" />
        </div>
        <div className="vault-head-main">
          <h1 className="page-title">{vault.name}</h1>
          <p className="page-lead">
            {topics.length === 0
              ? "Ta sekcja nie ma jeszcze tematów."
              : `${topics.length} ${plPlural(topics.length, "temat", "tematy", "tematów")}${
                  mastered > 0
                    ? `, ${mastered} ${plPlural(mastered, "opanowany", "opanowane", "opanowanych")}`
                    : ""
                }. ${waiting ? `Na dziś ${waiting}.` : "Na dziś wszystko zrobione."}`}
          </p>
        </div>
        <div className="actions">
          {waiting && (
            <Link href={`/study/session/new?mode=vault&vault=${vault.slug}`} className="btn-primary">
              Zacznij sesję
            </Link>
          )}
          <Link href={addHref} className={topics.length === 0 ? "btn-primary" : "btn-ghost"}>
            Dodaj temat
          </Link>
          {topics.length === 0 && (
            <Link href="/admin/preset" className="btn-ghost">
              Wybierz gotową lekcję
            </Link>
          )}
        </div>
      </header>
      <Group title="Na dziś" topics={reviews} slug={vault.slug} />
      <Group title="Nowe" topics={fresh} slug={vault.slug} />
      <Group title="Wrócą później" topics={later} slug={vault.slug} />
    </>
  );
}

function Group({ title, topics, slug }: { title: string; topics: Topic[]; slug: string }) {
  if (topics.length === 0) return null;
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">
          {title} <span className="count">{topics.length}</span>
        </h2>
      </div>
      <ul className="topic-grid">
        {topics.map((t) => (
          <TopicCard key={t.id} topic={t} slug={slug} />
        ))}
      </ul>
    </section>
  );
}
