"use client";

import {
  useEffect,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type ReactNode,
} from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { Verdict } from "@/lib/spaced-repetition";
import { tidy } from "@/lib/typography";

export type Segment = Verdict | "current" | "pending";

function clock(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${m}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}

/** Zegar liczy tylko czas z sesją na ekranie. Trzyma go ref, żeby tykanie nie
 *  przerysowywało co sekundę całej karty pytania. */
export function SessionClock({ activeSec }: { activeSec: MutableRefObject<number> }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      activeSec.current += 1;
      tick((n) => n + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [activeSec]);
  return (
    <span className="ses-clock" aria-hidden>
      {clock(activeSec.current)}
    </span>
  );
}

export function SessionFrame({
  title,
  subtitle,
  count,
  clock: clockNode,
  segments,
  closeHref = "/",
  closeLabel = "Zamknij sesję",
  narrow = false,
  cover = "",
  children,
}: {
  title: string;
  subtitle?: string;
  count?: string;
  clock?: ReactNode;
  segments?: Segment[];
  closeHref?: string;
  closeLabel?: string;
  /** jedna wąska kartka zamiast rozkładówki */
  narrow?: boolean;
  /** klasa koloru oprawy (`spineFor`), gdy cała sesja jest z jednej sekcji */
  cover?: string;
  children: ReactNode;
}) {
  const done = segments?.filter((s) => s !== "current" && s !== "pending").length ?? 0;
  return (
    <div className="ses">
      <header className="ses-bar">
        <div className="ses-bar-row">
          <Link href={closeHref} className="ses-close" aria-label={closeLabel} title={closeLabel}>
            <X className="w-5 h-5" aria-hidden />
          </Link>
          <div className="min-w-0">
            <div className="ses-bar-title">{tidy(title)}</div>
            {subtitle && <div className="ses-bar-sub">{subtitle}</div>}
          </div>
          <div className="ses-count">
            {count}
            {clockNode}
          </div>
        </div>
        {segments && segments.length > 0 && (
          <div
            className="ses-progress"
            role="progressbar"
            aria-label="Postęp sesji"
            aria-valuemin={0}
            aria-valuemax={segments.length}
            aria-valuenow={done}
          >
            {segments.map((s, i) => (
              <span key={i} className={`ses-seg is-${s}`} />
            ))}
          </div>
        )}
      </header>
      <main id="main" tabIndex={-1} className="ses-stage focus:outline-none">
        <div
          className={`ses-book ${cover} ${narrow ? "is-narrow" : ""}`}
          // ile kartek leży już po lewej
          style={segments ? ({ "--done": done / segments.length } as CSSProperties) : undefined}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
