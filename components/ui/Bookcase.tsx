"use client";

import "./shelf.css";

import type { CSSProperties } from "react";
import Link from "next/link";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { plPlural } from "@/lib/plural";

/** Kolor grzbietu sekcji: ten sam na półce, w regale i na okładce. */
const SPINE_BY_SLUG: Record<string, string> = {
  es: "spine-terracotta",
  psy: "spine-slate",
  wine: "spine-wine",
  en: "spine-oxford",
  art: "spine-lapis",
  music: "spine-aubergine",
  savoir: "spine-buff",
  phil: "spine-steel",
  hist: "spine-forest-v2",
  econ: "spine-oxford",
  blackjack: "spine-racing-v2",
  avia: "spine-lapis",
  excel: "spine-moss",
  sport: "spine-maroon",
  lit: "spine-forest-v2",
};
const SPARE_SPINES = [...new Set(Object.values(SPINE_BY_SLUG))];

/** Nowa sekcja też ma swój stały kolor, a nie wieczną szarość. */
export function spineFor(slug: string): string {
  let hash = 0;
  for (const c of slug) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return SPINE_BY_SLUG[slug] ?? SPARE_SPINES[hash % SPARE_SPINES.length]!;
}

export interface BookcaseBook {
  id: string;
  slug: string;
  name: string;
  icon: string;
  /** powtórki na dziś */
  due: number;
}

export interface BookcaseShelf {
  title: string;
  books: BookcaseBook[];
}

/** Różnice wysokości: stałe, żeby regał nie tasował się przy każdym wejściu. */
const HEIGHTS = [0, -14, 6, -4, -20, -8, 4, -12, -24];

export function Bookcase({ shelves }: { shelves: BookcaseShelf[] }) {
  return (
    <div className="bookcase">
      {shelves.map((shelf, s) => (
        <section key={shelf.title} className="bookcase-group">
          <h2 className="bookcase-plate">{shelf.title}</h2>
          <ul
            className="bookcase-books"
            style={{ "--n": shelf.books.length } as CSSProperties}
          >
            {shelf.books.map((b, i) => (
              <li key={b.id} className={i > 3 && i === shelf.books.length - 1 ? "leans" : ""}>
                <Link
                  href={`/vaults/${b.slug}`}
                  className={`shelf-book ${spineFor(b.slug)}`}
                  style={{
                    height: `calc(var(--book-h) + ${HEIGHTS[(i + s * 4) % HEIGHTS.length]}px)`,
                  }}
                >
                  {b.due > 0 && (
                    <span className="shelf-slip" aria-hidden>
                      {b.due}
                    </span>
                  )}
                  <span className="shelf-band" aria-hidden />
                  <span className="bookcase-icon" aria-hidden>
                    <VaultIcon name={b.icon} className="w-[22px] h-[22px]" />
                  </span>
                  <span className="shelf-title">{b.name}</span>
                  <span className="shelf-band" aria-hidden />
                  {b.due > 0 && (
                    <span className="sr-only">
                      , {b.due} {plPlural(b.due, "powtórka", "powtórki", "powtórek")} na dziś
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
