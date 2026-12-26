"use client";

import { useEffect } from "react";
import { useUser } from "@/lib/auth-context";
import { useErrors, useTopics, useVaults } from "@/lib/firestore-data";
import { packForOffline } from "@/lib/offline-pack";

const START_AFTER_MS = 4000;

/** Pobiera zapas w tle, chwilę po starcie, gdy ekran ma już wszystko. */
export function OfflinePack() {
  const uid = useUser()?.uid;
  const topics = useTopics();
  const vaults = useVaults();
  const errors = useErrors();
  const ready = Boolean(uid && topics && vaults && errors);

  useEffect(() => {
    if (!uid || !topics || !vaults || !errors || !navigator.onLine) return;
    const connection = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      packForOffline(uid, topics, vaults, errors, ctrl.signal).catch((e) =>
        console.warn("Zapas na brak zasięgu nie pobrał się do końca", e)
      );
    }, START_AFTER_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // Raz na otwarcie aplikacji: dalsze zmiany tematów nie pobierają nic od nowa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, ready]);

  return null;
}
