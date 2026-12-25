"use client";

import "./more.css";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { LineChart, Plus, Search } from "lucide-react";
import { openCommandPalette } from "@/components/CommandPalette";
import { useAuth } from "@/lib/auth-context";
import { exportEverything } from "@/lib/calendar-store";
import { topicsOnDevice } from "@/lib/device-cache";
import { plPlural } from "@/lib/plural";
import { usePageTitle } from "@/lib/use-page-title";

export default function MorePage() {
  usePageTitle("Więcej");
  const { user, signOut } = useAuth();

  return (
    <>
      <header className="page-head">
        <h1 className="page-title">Więcej</h1>
        {user?.email && <p className="page-lead">Zalogowano jako {user.email}.</p>}
      </header>

      {/* Na komputerze te trzy rzeczy są w górnym pasku. */}
      <ul className="rows more-nav">
        <li>
          <Link href="/stats" className="row-link">
            <LineChart className="row-icon w-5 h-5" aria-hidden />
            <span className="row-main">
              <span className="row-title">Statystyki</span>
              <span className="row-sub">Regularność, wyniki i słabe punkty</span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/admin" className="row-link">
            <Plus className="row-icon w-5 h-5" aria-hidden />
            <span className="row-main">
              <span className="row-title">Dodaj temat</span>
              <span className="row-sub">Gotowa lekcja, własne notatki albo pusta karta</span>
            </span>
          </Link>
        </li>
        <li>
          <button type="button" className="row-link" onClick={openCommandPalette}>
            <Search className="row-icon w-5 h-5" aria-hidden />
            <span className="row-main">
              <span className="row-title">Szukaj</span>
              <span className="row-sub">Temat, sekcja albo strona</span>
            </span>
          </button>
        </li>
      </ul>

      <section className="more-data">
        <div className="section-head">
          <h2 className="section-title">Twoje dane</h2>
        </div>
        <ul className="rows">
          {user && <Backup uid={user.uid} />}
          <Tool
            title="Aktualizacja lekcji"
            text="Gotowe lekcje dostają poprawki, ale temat na koncie to kopia z dnia dodania. Tu je porównasz i przeniesiesz poprawki do siebie."
          >
            <Link href="/more/lekcje" className="btn-ghost">
              Sprawdź lekcje
            </Link>
          </Tool>
          <Tool
            title="Terminy powtórek"
            text="Tematy przerobione przed poprawką algorytmu mogą mieć terminy odsunięte o miesiące. Tu je sprawdzisz i przeliczysz."
          >
            <Link href="/more/terminy" className="btn-ghost">
              Sprawdź terminy
            </Link>
          </Tool>
          {user && <OnDevice uid={user.uid} />}
        </ul>
      </section>

      <button type="button" className="btn-ghost mt-10" onClick={() => signOut()}>
        Wyloguj się
      </button>
    </>
  );
}

function Tool({
  title,
  text,
  children,
}: {
  title: string;
  text: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="tool">
      <div>
        <h3 className="row-title">{title}</h3>
        <p className="row-sub">{text}</p>
      </div>
      {children}
    </li>
  );
}

type BackupState =
  | { kind: "idle" | "busy" | "failed" }
  | { kind: "done"; topics: number; questions: number };

function Backup({ uid }: { uid: string }) {
  const [state, setState] = useState<BackupState>({ kind: "idle" });

  async function download() {
    setState({ kind: "busy" });
    try {
      const { json, topics, questions } = await exportEverything(uid);
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `learning-vault-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      // Adres zwalniamy z opóźnieniem, bo Safari zaczyna pobieranie dopiero po kliknięciu.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setState({ kind: "done", topics, questions });
    } catch (e) {
      console.warn("Kopia się nie pobrała", e);
      setState({ kind: "failed" });
    }
  }

  return (
    <Tool
      title="Kopia zapasowa"
      text={
        <>
          Jeden plik ze wszystkim: sekcje, tematy, pytania, Salon, Errata i historia nauki.
          <span role="status">
            {state.kind === "failed" && (
              <b className="tool-failed">
                Kopia się nie pobrała, bo zabrakło połączenia z bazą. Sprawdź internet i spróbuj
                ponownie.
              </b>
            )}
            {state.kind === "done" && (
              <b className="tool-done">
                Gotowe: {state.topics} {plPlural(state.topics, "temat", "tematy", "tematów")} i{" "}
                {state.questions} {plPlural(state.questions, "pytanie", "pytania", "pytań")} w pliku.
              </b>
            )}
          </span>
        </>
      }
    >
      <button
        type="button"
        className="btn-ghost"
        onClick={download}
        disabled={state.kind === "busy"}
      >
        {state.kind === "busy" ? "Zbieram dane…" : "Pobierz kopię"}
      </button>
    </Tool>
  );
}

/** Zapas robi się sam, więc tu tylko widać, że jest. */
function OnDevice({ uid }: { uid: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => setN(topicsOnDevice(uid)), [uid]);
  if (n === null) return null;
  return (
    <Tool
      title="Nauka bez internetu"
      text={
        n === 0
          ? "Na tym urządzeniu nie ma jeszcze żadnego tematu. Najbliższe powtórki pobiorą się same kilka sekund po otwarciu aplikacji."
          : `Na tym urządzeniu ${plPlural(n, "jest", "są", "jest")} ${n} ${plPlural(n, "temat", "tematy", "tematów")} z pytaniami. Bez zasięgu przerobisz je normalnie, a wyniki wyślą się po powrocie do sieci.`
      }
    />
  );
}
