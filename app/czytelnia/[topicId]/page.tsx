"use client";

import "@/components/session/session.css";

import Link from "next/link";
import { SessionFrame } from "@/components/session/SessionFrame";
import { TheoryReader } from "@/components/session/TheoryReader";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { spineFor } from "@/components/ui/spine";
import { useTopics, useVaults } from "@/lib/firestore-data";
import { printFor } from "@/lib/prints";
import { topicRoute } from "@/lib/today";
import { usePageTitle } from "@/lib/use-page-title";

/** Czytelnia: sama teoria, bez pytań. Niczego nie zapisuje, więc nie zmienia
 *  terminów powtórek. */
export default function ReadingRoomPage({ params }: { params: { topicId: string } }) {
  const topics = useTopics();
  const vaults = useVaults();
  const topic = topics && (topics.find((t) => t.id === params.topicId) ?? null);
  const vault = topic && vaults?.find((v) => v.id === topic.vaultId);
  const backHref = vault ? `/vaults/${vault.slug}` : "/vaults";
  usePageTitle(topic === null && topics ? "Nie ma takiego tematu" : topic?.title);

  if (!topics) {
    return (
      <SessionFrame title="Czytelnia" closeHref="/vaults" closeLabel="Wróć do sekcji">
        <div className="p-6">
          <PageSkeleton rows={2} height={180} label="Otwieram temat" />
        </div>
      </SessionFrame>
    );
  }
  if (!topic) {
    return (
      <SessionFrame title="Czytelnia" closeHref="/vaults" closeLabel="Wróć do sekcji" narrow>
        <div className="ses-spread is-single">
          <section className="ses-page">
            <h1 className="ses-title">Nie ma takiego tematu</h1>
            <p className="ses-lead">Mógł zostać usunięty albo adres jest nieaktualny.</p>
            <div className="ses-actions">
              <Link href="/vaults" className="btn-primary">
                Zobacz wszystkie sekcje
              </Link>
            </div>
          </section>
        </div>
      </SessionFrame>
    );
  }
  return (
    <SessionFrame
      title={vault?.name ?? "Czytelnia"}
      subtitle="Sama teoria, bez pytań"
      closeHref={backHref}
      closeLabel={vault ? `Wróć do sekcji ${vault.name}` : "Wróć do sekcji"}
      cover={vault ? spineFor(vault.slug) : undefined}
    >
      <TheoryReader
        topic={topic}
        print={printFor(vault?.slug)}
        footer={
          <div className="ses-actions">
            <Link href={topicRoute(topic.id)} className="btn-primary">
              Zacznij sesję
            </Link>
            {vault && (
              <Link href={`/vaults/${vault.slug}/${topic.id}`} className="ses-quiet">
                Edytuj temat
              </Link>
            )}
          </div>
        }
      />
    </SessionFrame>
  );
}
