"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CatalogCard, type StampColor } from "@/components/ui/CatalogCard";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { useTopics, useVaultBySlug } from "@/lib/firestore-data";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { MASTERY_STREAK, nextCorrectMasters } from "@/lib/spaced-repetition";
import { reviewDateLabel } from "@/lib/learning-copy";
import { isTopicDue } from "@/lib/queue";

const statusLabel: Record<string, string> = {
  fresh: "świeże",
  due: "do powtórki",
  mastered: "opanowane",
  struggling: "uciążliwe",
};

const statusStampColor: Record<string, StampColor> = {
  fresh: "blue",
  due: "red",
  mastered: "green",
  struggling: "orange",
};

function vaultSig(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z]/g, "")
    .slice(0, 4)
    .toUpperCase();
}

function idSig(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return String(hash % 1000).padStart(3, "0");
}

export default function VaultDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const vault = useVaultBySlug(params.slug);
  const allTopics = useTopics(vault?.id);

  if (vault === undefined) {
    return <PageSkeleton rows={4} />;
  }
  if (!vault) {
    return (
      <div className="space-y-6">
        <Link
          href="/vaults"
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-gold"
        >
          <ArrowLeft className="w-4 h-4" /> Sekcje
        </Link>
        <p className="hero-italic text-3xl text-muted">Nie ma takiej sekcji.</p>
      </div>
    );
  }

  const topics = allTopics ?? [];

  return (
    <div className="space-y-10">
      <Link
        href="/vaults"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-gold transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Sekcje
      </Link>

      <header className="flex items-start gap-5">
        <div
          className={`w-12 h-12 rounded flex items-center justify-center shrink-0 ${
            vault.color === "gold"
              ? "bg-gold/10 text-gold"
              : vault.color === "rose"
              ? "bg-rose/10 text-rose"
              : "bg-gold/10 text-gold"
          }`}
        >
          <VaultIcon name={vault.icon} className="w-6 h-6 stroke-[1.5]" />
        </div>
        <div>
          <div className="eyebrow">{vault.level}</div>
          <h1 className="hero-italic text-4xl mt-1">{vault.name}</h1>
          <p className="text-muted mt-3 max-w-xl">
            {topics.length}{" "}
            {topics.length === 1 ? "temat" : topics.length < 5 ? "tematy" : "tematów"} w
            tej sekcji.
          </p>
        </div>
      </header>

      {topics.length === 0 ? (
        <div className="card text-center py-16">
          <div
            className="ornament-sep mx-auto"
            style={{ maxWidth: 220, opacity: 0.75, marginBottom: 18 }}
            aria-hidden
          >
            <span className="font-display italic" style={{ fontSize: 17 }}>
              ❧
            </span>
          </div>
          <p className="hero-italic text-2xl text-muted">
            Ta półka czeka na pierwszy tom.
          </p>
          <p className="text-sm text-muted mt-2">
            Wklej notatki w sekcji Admin, a ja podpowiem strukturę.
          </p>
        </div>
      ) : (
        <div className="desk-surface grid grid-cols-1 sm:grid-cols-2 gap-5">
          {topics.map((t, i) => (
            <CatalogCard
              key={t.id}
              href={`/study/session/new?topic=${t.id}`}
              editHref={`/vaults/${vault.slug}/${t.id}`}
              readHref={`/czytelnia/${t.id}`}
              signature={`${vaultSig(vault.name)} · ${idSig(t.id)}`}
              rightMeta={
                <span
                  className="flex flex-col items-end"
                  style={{ gap: 2, textAlign: "right" }}
                >
                  <span>
                    {t.totalAttempts > 0
                      ? `${Math.round((t.totalCorrect / t.totalAttempts) * 100)}%`
                      : "—"}
                  </span>
                  <span style={{ fontSize: 8.5, opacity: 0.8 }}>
                    {isTopicDue(t)
                      ? "w kolejce dziś"
                      : `wraca ${reviewDateLabel(t.nextReview)}`}
                  </span>
                </span>
              }
              title={t.title}
              subtitle={t.summary}
              imageUrl={t.imageUrl}
              imageCaption={t.imageCaption}
              footer={
                t.learningPoints && t.learningPoints.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {t.learningPoints.slice(0, 4).map((point) => (
                      <span
                        key={point}
                        className="signature"
                        style={{
                          color: "rgba(27,17,8,0.58)",
                          border: "0.5px solid rgba(122,74,31,0.22)",
                          padding: "3px 6px",
                          fontSize: 9,
                        }}
                      >
                        {point}
                      </span>
                    ))}
                  </div>
                ) : null
              }
              stamp={{
                label: statusLabel[t.status] ?? t.status,
                color: statusStampColor[t.status] ?? "gold",
              }}
              mastery={{
                filled: Math.min(t.correctStreak ?? 0, MASTERY_STREAK),
                total: MASTERY_STREAK,
                note: nextCorrectMasters(t)
                  ? "jeszcze 1 bezbłędna powtórka"
                  : undefined,
              }}
              delayMs={i * 35}
            />
          ))}
        </div>
      )}
    </div>
  );
}
