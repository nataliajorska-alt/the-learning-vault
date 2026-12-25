"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/** Nowa strona zaczyna się od góry. Next zostawia przewinięcie, gdy początek treści
 *  mieści się w oknie, a tu zasłaniał go przyklejony pasek. Powrót i kotwice bez zmian. */
export function usePageTop(pathname: string): void {
  const back = useRef(false);
  useEffect(() => {
    const onBack = () => {
      back.current = true;
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  useLayoutEffect(() => {
    if (!back.current && !window.location.hash) window.scrollTo(0, 0);
    back.current = false;
  }, [pathname]);
}
