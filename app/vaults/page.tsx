"use client";

import "./vaults.css";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bookcase, type BookcaseShelf } from "@/components/ui/Bookcase";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { useTopics, useVaults } from "@/lib/firestore-data";
import { queueSummary } from "@/lib/learning-copy";
import { plPlural } from "@/lib/plural";
import { buildQueue, daysFromToday, lastStudied } from "@/lib/queue";
import { usePageTitle } from "@/lib/use-page-title";
import type { Topic, Vault } from "@/lib/types";

/** Dolna półka: rzeczy do policzenia i do użycia. Reszta stoi na górnej. */
const LOWER_SHELF = new Set([
  "phil", "hist", "econ", "blackjack", "avia", "excel", "sport", "psy",
]);

type Order = "due" | "name" | "recent";

interface Row {
  vault: Vault;
  topics: number;
  mastered: number;
  reviews: number;
  fresh: number;
  last: number;
}

function toRow(vault: Vault, topics: readonly Topic[]): Row {
  const mine = topics.filter((t) => t.vaultId === vault.id);
  const queue = buildQueue(mine);
  return {
    vault,
    topics: mine.length,
    mastered: mine.filter((t) => t.status === "mastered").length,
    reviews: queue.reviews.length,
    fresh: queue.fresh.length,
    last: Math.max(0, ...mine.map((t) => lastStudied(t))),
  };
}

const byName = (a: Row, b: Row) => a.vault.name.localeCompare(b.vault.name, "pl");
const COMPARE: Record<Order, (a: Row, b: Row) => number> = {
  due: (a, b) => b.reviews - a.reviews || b.fresh - a.fresh || byName(a, b),
  name: byName,
  recent: (a, b) => b.last - a.last || byName(a, b),
};

export default function VaultsPage() {
  usePageTitle("Sekcje");
  const vaults = useVaults();
  const topics = useTopics();
  const [order, setOrder] = useState<Order>("due");

  const rows = useMemo(
    () => (vaults && topics ? vaults.map((v) => toRow(v, topics)) : null),
    [vaults, topics]
  );
  const shelves = useMemo<BookcaseShelf[]>(() => {
    const books = (rows ?? []).map(({ vault: v, topics: count, reviews }) => ({
      id: v.id,
      slug: v.slug,
      name: v.name,
      icon: v.icon,
      topics: count,
      due: reviews,
    }));
    return [
      { title: "Języki i kultura", books: books.filter((b) => !LOWER_SHELF.has(b.slug)) },
      { title: "Wiedza i praktyka", books: books.filter((b) => LOWER_SHELF.has(b.slug)) },
    ].filter((s) => s.books.length > 0);
  }, [rows]);
  const sorted = useMemo(() => [...(rows ?? [])].sort(COMPARE[order]), [rows, order]);

  return (
    <>
      <header className="page-head page-head-row">
        <div>
          <h1 className="page-title">Sekcje</h1>
          {rows && rows.length > 0 && topics && (
            <p className="page-lead">
              {rows.length} {plPlural(rows.length, "tom", "tomy", "tomów")} i {topics.length}{" "}
              {plPlural(topics.length, "temat", "tematy", "tematów")}. Zakładka przy grzbiecie
              to liczba powtórek na dziś.
            </p>
          )}
        </div>
        <Link href="/admin" className="btn-ghost">
          Dodaj temat
        </Link>
      </header>

      {!rows ? (
        <PageSkeleton rows={2} height={300} label="Wczytuję regał" />
      ) : rows.length === 0 ? (
        <div className="empty">
          <b>Regał czeka na pierwszy tom</b>
          <p>Sekcja powstaje razem z pierwszą gotową lekcją, którą wybierzesz.</p>
          <Link href="/admin/preset" className="btn-primary mt-6">
            Wybierz gotową lekcję
          </Link>
        </div>
      ) : (
        <>
          <Bookcase shelves={shelves} />
          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Spis tomów</h2>
              <label className="pick">
                <span>Kolejność</span>
                <select
                  className="input"
                  value={order}
                  onChange={(e) => setOrder(e.target.value as Order)}
                >
                  <option value="due">Najwięcej na dziś</option>
                  <option value="name">Alfabetycznie</option>
                  <option value="recent">Ostatnio powtarzane</option>
                </select>
              </label>
            </div>
            <ul className="rows">
              {sorted.map((r) => (
                <CatalogRow key={r.vault.id} row={r} />
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

function CatalogRow({ row }: { row: Row }) {
  const { vault } = row;
  return (
    <li>
      <Link href={`/vaults/${vault.slug}`} className="row-link tome-row">
        <VaultIcon name={vault.icon} className="row-icon w-6 h-6" />
        <span className="row-main">
          <span className="row-title tome-row-name">{vault.name}</span>
          <span className="row-sub">{vault.level}</span>
        </span>
        <span className="tome-row-count">
          {row.topics === 0
            ? "Bez tematów"
            : `${row.topics} ${plPlural(row.topics, "temat", "tematy", "tematów")}${
                row.mastered > 0
                  ? `, ${row.mastered} ${plPlural(row.mastered, "opanowany", "opanowane", "opanowanych")}`
                  : ""
              }`}
        </span>
        <span className="tome-row-last">{row.last > 0 && `ostatnio ${dayLabel(row.last)}`}</span>
        <span className={`tome-row-due ${row.reviews + row.fresh > 0 ? "is-waiting" : ""}`}>
          {row.topics > 0 && (queueSummary(row.reviews, row.fresh) || "na dziś zrobione")}
        </span>
      </Link>
    </li>
  );
}

function dayLabel(ms: number): string {
  const d = daysFromToday(new Date(ms));
  if (d === 0) return "dziś";
  if (d === -1) return "wczoraj";
  if (d > -7) return `${-d} dni temu`;
  return new Date(ms).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "long",
    ...(new Date(ms).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
  });
}
