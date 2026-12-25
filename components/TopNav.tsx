"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTopics, useUserDoc } from "@/lib/firestore-data";
import { isActive, NAV_TOP } from "@/lib/nav";
import { plPlural } from "@/lib/plural";
import { buildQueue } from "@/lib/queue";
import { currentStreak } from "@/lib/today";
import { openCommandPalette } from "./CommandPalette";

export function TopNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const userDoc = useUserDoc();
  const topics = useTopics();
  const streak = currentStreak(userDoc);
  const waiting = topics ? buildQueue(topics).reviews.length : 0;
  const name = user?.displayName ?? user?.email ?? "";

  return (
    <header className="topbar">
      <div className="topbar-row">
        <Link href="/" className="wordmark" aria-label="The Learning Vault, strona główna">
          <span className="wordmark-seal" aria-hidden>
            LV
          </span>
          <span className="wordmark-text">
            The Learning <b>Vault</b>
          </span>
        </Link>

        <nav className="topbar-nav" aria-label="Główna nawigacja">
          {NAV_TOP.map(({ href, label }) => {
            const active = isActive(href, pathname);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}>
                {label}
                {href === "/" && waiting > 0 && !active && (
                  <span
                    className="nav-badge"
                    title={`${waiting} ${plPlural(waiting, "powtórka czeka", "powtórki czekają", "powtórek czeka")}`}
                  >
                    {waiting}
                    <span className="sr-only">
                      {" "}
                      {plPlural(waiting, "powtórka czeka", "powtórki czekają", "powtórek czeka")}
                    </span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="topbar-side">
          <button type="button" className="topbar-search" onClick={openCommandPalette}>
            <Search className="w-4 h-4" aria-hidden />
            <span>Szukaj</span>
          </button>
          {streak > 0 && (
            <span className="topbar-streak" title="Dni nauki z rzędu">
              <b>{streak}</b> {plPlural(streak, "dzień", "dni", "dni")}
            </span>
          )}
          <Link href="/more" className="topbar-account" title={`Konto: ${name}`}>
            <span aria-hidden>{(name[0] ?? "?").toUpperCase()}</span>
            <span className="sr-only">Konto i kopia zapasowa</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
