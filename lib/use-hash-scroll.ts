"use client";

import { useEffect } from "react";

/** Wejście wprost na adres z kotwicą: treść powstaje dopiero po wczytaniu danych,
 *  więc przeglądarka nie miała do czego przewinąć. */
export function useHashScroll(ready: boolean): void {
  useEffect(() => {
    if (!ready || !window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [ready]);
}
