"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageMessage } from "@/components/ui/PageMessage";
import { PRINTS } from "@/lib/prints";
import { usePageTitle } from "@/lib/use-page-title";

const RELOADED_KEY = "lv:reloaded-at";

/** Karta otwarta przed wdrożeniem prosi o pliki, których już nie ma. */
function isStaleVersion(error: Error): boolean {
  return (
    error.name === "ChunkLoadError" ||
    /loading (css )?chunk|dynamically imported module/i.test(error.message)
  );
}

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const stale = isStaleVersion(error);
  const [reloading, setReloading] = useState(false);
  usePageTitle("Coś się zacięło");

  useEffect(() => {
    console.error(error);
    if (!stale || !navigator.onLine) return;
    // Jedno odświeżenie wystarcza; znacznik czasu pilnuje, żeby nie wpaść w pętlę.
    try {
      const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch {
      return;
    }
    setReloading(true);
    window.location.reload();
  }, [error, stale]);

  if (reloading) {
    return (
      <p className="page-status" role="status">
        Wczytuję nową wersję…
      </p>
    );
  }

  return (
    <PageMessage
      title={stale ? "Jest nowsza wersja" : "Kartoteka się zacięła"}
      print={stale ? PRINTS.studio : PRINTS.psy}
      code={error.digest}
      actions={
        <>
          <button
            type="button"
            onClick={stale ? () => window.location.reload() : reset}
            className="btn-primary"
          >
            {stale ? "Odśwież stronę" : "Spróbuj ponownie"}
          </button>
          <Link href="/" className="btn-paper">
            Wróć na Dziś
          </Link>
        </>
      }
    >
      {stale
        ? "Ta karta była otwarta przed aktualizacją. Odśwież stronę, a wszystko wróci na miejsce."
        : "To błąd aplikacji, nie twoich danych. Spróbuj jeszcze raz, a jeśli wróci, odśwież stronę."}
    </PageMessage>
  );
}
