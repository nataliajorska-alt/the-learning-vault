"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  accuracy,
  DAY_LEVELS,
  dayLevel,
  dayName,
  totalsText,
  WEEKS,
  type Week,
} from "@/lib/stats";

const WEEKDAYS = ["pn", "wt", "śr", "cz", "pt", "so", "nd"];
/** Strzałki chodzą po dniach: w bok o tydzień, w dół o dzień. */
const STEP: Record<string, number> = {
  ArrowRight: 7,
  ArrowLeft: -7,
  ArrowDown: 1,
  ArrowUp: -1,
};

/** Dziennik: kolumna to tydzień, wiersz to dzień, a pod spodem procent dobrych
 *  odpowiedzi z całego tygodnia. Jest zwykłą tabelą, więc czyta się też bez kolorów. */
export function Register({ weeks }: { weeks: Week[] }) {
  const days = useMemo(() => weeks.flatMap((w) => w.days), [weeks]);
  const today = days.length - 1;
  // Wskaźnik, dotyk i klawiatura wybierają ten sam dzień. W kolejce tabulatora
  // stoi tylko on, a nie wszystkie dziewięćdziesiąt.
  const [at, setAt] = useState(today);
  const table = useRef<HTMLTableElement>(null);
  const col = Math.floor(at / 7);
  const day = days[at]!;

  function onKeyDown(e: KeyboardEvent) {
    const to = e.key === "Home" ? 0 : e.key === "End" ? today : at + (STEP[e.key] ?? 0);
    if (to === at || to < 0 || to > today) return;
    e.preventDefault();
    setAt(to);
    table.current?.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus();
  }

  return (
    <div>
      <p className="readout">
        <b>
          <span className="first-letter-cap">{at === today ? "dziś" : dayName(day.date)}</span>:
        </b>{" "}
        {at === today && day.questions === 0 ? "jeszcze bez sesji" : totalsText(day)}.{" "}
        <span>
          {col === WEEKS - 1 ? "Ten tydzień" : "Cały tydzień"}: {totalsText(weeks[col]!)}.
        </span>
      </p>
      <table className="register" ref={table} onKeyDown={onKeyDown}>
        <caption className="sr-only">
          Ostatnie {WEEKS} tygodni nauki. Kolumny to tygodnie, wiersze to dni, a ostatni wiersz
          to procent dobrych odpowiedzi w tygodniu.
        </caption>
        <thead>
          <tr>
            <td />
            {weeks.map((w, i) => (
              <th key={i} scope="col">
                <span aria-hidden>{monthMark(weeks, i)}</span>
                <span className="sr-only">
                  od{" "}
                  {w.days[0]!.date.toLocaleDateString("pl-PL", { day: "numeric", month: "long" })}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WEEKDAYS.map((name, d) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {weeks.map((w, i) => {
                const x = w.days[d];
                const n = i * 7 + d;
                return (
                  <td key={i}>
                    {x && (
                      <button
                        type="button"
                        data-day={n}
                        tabIndex={n === at ? 0 : -1}
                        className={`day is-${dayLevel(x.questions)} ${n === at ? "is-at" : ""}`}
                        aria-label={`${dayName(x.date)}: ${totalsText(x)}`}
                        onPointerEnter={() => setAt(n)}
                        onFocus={() => setAt(n)}
                        onClick={() => setAt(n)}
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr aria-hidden>
            <td />
            <td colSpan={WEEKS}>
              <Trend
                weeks={weeks}
                at={col}
                onPick={(week) => setAt(Math.min(today, week * 7 + (at % 7)))}
              />
            </td>
          </tr>
          <tr>
            <th scope="row">
              <span aria-hidden>%</span>
              <span className="sr-only">Dobrych odpowiedzi</span>
            </th>
            {weeks.map((w, i) => (
              <td key={i} className={i === col ? "is-at" : undefined}>
                {accuracy(w) ?? <span className="sr-only">bez nauki</span>}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      <p className="register-key">
        <span>Pytań w ciągu dnia:</span>
        {DAY_LEVELS.map((min, i) => (
          <span key={min}>
            <i className={`day is-${i + 1}`} aria-hidden />
            {i === DAY_LEVELS.length - 1 ? `od ${min}` : `${min} do ${DAY_LEVELS[i + 1]! - 1}`}
          </span>
        ))}
      </p>
    </div>
  );
}

/** Skrót miesiąca nad tygodniem, w którym miesiąc się zaczyna. Pierwsza kolumna
 *  milczy, gdy zaraz obok stanąłby kolejny podpis. */
function monthMark(weeks: Week[], i: number): string {
  const month = (w: Week) => w.days[0]!.date.getMonth();
  const starts = i === 0 || month(weeks[i]!) !== month(weeks[i - 1]!);
  if (!starts || (i === 0 && month(weeks[1]!) !== month(weeks[0]!))) return "";
  return weeks[i]!.days[0]!.date.toLocaleDateString("pl-PL", { month: "short" }).replace(".", "");
}

/** Linia dobrych odpowiedzi nad tymi samymi kolumnami. Liczby stoją w wierszu niżej. */
function Trend({
  weeks,
  at,
  onPick,
}: {
  weeks: Week[];
  at: number;
  onPick: (week: number) => void;
}) {
  const points = weeks.flatMap((w, i) => {
    const pct = accuracy(w);
    return pct === null ? [] : [{ i, pct }];
  });
  if (points.length < 2) return null;
  // Zwykle wyniki leżą powyżej połowy; gdy nie, skala schodzi do zera.
  const low = points.some((p) => p.pct < 50) ? 0 : 50;
  const y = (pct: number) => ((100 - pct) / (100 - low)) * 100;
  const x = (i: number) => ((i + 0.5) / WEEKS) * 100;
  const line = points
    .map((p, n) => `${n === 0 || points[n - 1]!.i !== p.i - 1 ? "M" : "L"}${x(p.i)} ${y(p.pct)}`)
    .join("");

  function pick(e: PointerEvent<HTMLDivElement>) {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    onPick(Math.max(0, Math.min(WEEKS - 1, Math.floor(((e.clientX - left) / width) * WEEKS))));
  }

  return (
    <div className="trend" onPointerMove={pick} onPointerDown={pick}>
      <span className="trend-tick">100%</span>
      <span className="trend-tick is-low">{low}%</span>
      <i className="trend-hair" style={{ left: `${x(at)}%` }} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={line} vectorEffect="non-scaling-stroke" />
      </svg>
      {points.map((p) => (
        <i
          key={p.i}
          className={`trend-dot ${p.i === at ? "is-at" : ""}`}
          style={{ left: `${x(p.i)}%`, top: `${y(p.pct)}%` }}
        />
      ))}
    </div>
  );
}
