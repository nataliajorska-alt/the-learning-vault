"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTopics } from "@/lib/firestore-data";
import { isActive, NAV_BOTTOM } from "@/lib/nav";
import { plPlural } from "@/lib/plural";
import { buildQueue } from "@/lib/queue";

export function BottomNav() {
  const pathname = usePathname();
  const topics = useTopics();
  const waiting = topics ? buildQueue(topics).reviews.length : 0;

  return (
    <nav className="bottombar" aria-label="Główna nawigacja">
      {NAV_BOTTOM.map(({ href, label, icon: Icon }) => {
        const active = isActive(href, pathname);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}>
            <span className="bottombar-icon">
              <Icon className="w-[22px] h-[22px]" strokeWidth={1.6} aria-hidden />
              {href === "/" && waiting > 0 && !active && (
                <span className="nav-badge">
                  {waiting}
                  <span className="sr-only">
                    {" "}
                    {plPlural(waiting, "powtórka czeka", "powtórki czekają", "powtórek czeka")}
                  </span>
                </span>
              )}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
