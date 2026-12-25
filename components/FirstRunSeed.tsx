"use client";

import { useState } from "react";
import Link from "next/link";
import { useUser } from "@/lib/auth-context";
import { ensureUserDoc } from "@/lib/firestore-data";
import { plPlural } from "@/lib/plural";
import {
  seedFirstRun,
  STARTER_ERRORS,
  STARTER_TOPICS,
  STARTER_VAULTS,
} from "@/lib/starter-library";

/** Puste konto: jeden przycisk zakłada sekcje i pierwsze tematy. */
export function FirstRunSeed() {
  const user = useUser();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function run() {
    if (!user) return;
    setBusy(true);
    setFailed(false);
    try {
      await ensureUserDoc();
      await seedFirstRun(user.uid);
    } catch (e) {
      console.error("Założenie biblioteki się nie udało", e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const topics = STARTER_TOPICS.length;
  const errors = STARTER_ERRORS.length;

  return (
    <section className="slip first-run">
      <h2 className="section-title">Załóż bibliotekę</h2>
      <p>
        {STARTER_VAULTS.length} sekcji: {STARTER_VAULTS.map((v) => v.name).join(", ")}. Do
        tego {topics} {plPlural(topics, "temat", "tematy", "tematów")} do nauki od razu
        i {errors} {plPlural(errors, "wpis", "wpisy", "wpisów")} w Erracie, żeby było co
        powtarzać.
      </p>
      <div className="actions">
        <button type="button" onClick={run} disabled={busy} className="btn-primary">
          {busy ? "Układam książki…" : "Załóż bibliotekę"}
        </button>
      </div>
      {failed && (
        <p className="field-error" role="alert">
          Nie udało się zapisać sekcji. Sprawdź połączenie i spróbuj ponownie: nic się nie
          zdubluje, bo wszystko zapisuje się naraz albo wcale.
        </p>
      )}
      <p className="meta">
        Później dodasz własne tematy w <Link href="/admin" className="text-link">Adminie</Link>{" "}
        albo wybierzesz z <Link href="/admin/preset" className="text-link">gotowych lekcji</Link>.
      </p>
    </section>
  );
}
