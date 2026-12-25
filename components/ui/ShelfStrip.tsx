"use client";

import Link from "next/link";
import { SPINE_BY_SLUG } from "@/components/ui/Bookcase";
import { plPlural } from "@/lib/plural";

export interface ShelfStripVault {
  id: string;
  slug: string;
  name: string;
  /** powtórki na dziś */
  due: number;
}

/** Półka z tomami sekcji. Z tomu z powtórką na dziś wystaje zakładka z liczbą,
 *  więc widać od razu, po co sięgnąć. */
export function ShelfStrip({ vaults }: { vaults: ShelfStripVault[] }) {
  return (
    <div className="shelf">
      <ul className="shelf-row hide-scrollbar">
        {vaults.map((v, i) => (
          <li key={v.id}>
            <Link
              href={`/vaults/${v.slug}`}
              className={`shelf-book ${SPINE_BY_SLUG[v.slug] ?? "spine-slate"}`}
              // drobna, stała różnica wysokości: książki nie są z jednej sztancy
              style={{ height: 168 + ((i * 13) % 18) }}
            >
              {v.due > 0 && (
                <span className="shelf-slip" aria-hidden>
                  {v.due}
                </span>
              )}
              <span className="shelf-band" aria-hidden />
              <span className="shelf-title">{v.name}</span>
              <span className="shelf-band" aria-hidden />
              {v.due > 0 && (
                <span className="sr-only">
                  , {v.due} {plPlural(v.due, "powtórka", "powtórki", "powtórek")} na dziś
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <div className="shelf-plank tex-desk" aria-hidden />
    </div>
  );
}
