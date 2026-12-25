"use client";

import "./shelf.css";

import type { CSSProperties } from "react";
import Link from "next/link";
import { spineFor } from "@/components/ui/spine";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { plPlural } from "@/lib/plural";

export interface BookcaseBook {
  id: string;
  slug: string;
  name: string;
  icon: string;
  topics: number;
  /** powtórki na dziś */
  due: number;
}

export interface BookcaseShelf {
  title: string;
  books: BookcaseBook[];
}

/** Im więcej tematów, tym grubszy tom: od zeszytu po cegłę. */
const thickness = (topics: number) => Math.round(Math.min(130, 68 + 18 * Math.sqrt(topics)));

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
            style={
              {
                "--spines": shelf.books
                  .map((b) => `minmax(0, ${thickness(b.topics)}px)`)
                  .join(" "),
              } as CSSProperties
            }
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
                    <VaultIcon name={b.icon} className="w-7 h-7" />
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
