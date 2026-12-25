"use client";

import Link from "next/link";
import type { ReactNode } from "react";

const WAYS = [
  { id: "notes", href: "/admin", label: "Z notatek" },
  { id: "scratch", href: "/admin?tryb=od-zera", label: "Od zera" },
  { id: "presets", href: "/admin/preset", label: "Gotowe lekcje" },
] as const;

/** Nagłówek trzech dróg do nowego tematu. Wybrana sekcja idzie razem z nimi. */
export function AddTopicHead({
  way,
  vaultSlug,
  children,
}: {
  way: (typeof WAYS)[number]["id"];
  vaultSlug: string | null;
  children: ReactNode;
}) {
  return (
    <header className="page-head">
      <h1 className="page-title">Dodaj temat</h1>
      <nav className="switch add-ways" aria-label="Sposób dodania tematu">
        {WAYS.map((w) => (
          <Link
            key={w.id}
            href={
              vaultSlug ? `${w.href}${w.href.includes("?") ? "&" : "?"}sekcja=${vaultSlug}` : w.href
            }
            aria-current={w.id === way ? "page" : undefined}
          >
            {w.label}
          </Link>
        ))}
      </nav>
      <p className="page-lead">{children}</p>
    </header>
  );
}
