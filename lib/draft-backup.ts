"use client";

/** Kopia niezapisanej pracy w pamięci przeglądarki: przypadkowe „wstecz" na
 *  telefonie albo odświeżenie strony nie kasuje pół godziny pisania. */

import { useEffect, useRef } from "react";

const MAX_AGE_MS = 14 * 86_400_000;

function saveBackup(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // pełna albo zablokowana pamięć: praca toczy się dalej, tylko bez kopii
  }
}

export function loadBackup<T>(key: string): T | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "null") as {
      at: number;
      value: T;
    } | null;
    return raw && Date.now() - raw.at < MAX_AGE_MS ? raw.value : null;
  } catch {
    return null;
  }
}

export function clearBackup(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // j.w.
  }
}

/** Odkłada kopię chwilę po każdej zmianie i od razu przy wyjściu ze strony.
 *  `null` znaczy, że nie ma czego chronić, i usuwa poprzednią kopię. */
export function useBackup(key: string, value: object | null): void {
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    const t = setTimeout(() => (value ? saveBackup(key, value) : clearBackup(key)), 400);
    return () => clearTimeout(t);
  }, [key, value]);

  useEffect(() => {
    const flush = () => {
      if (latest.current) saveBackup(key, latest.current);
      else clearBackup(key);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [key]);
}
