"use client";

import "../salon.css";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ZoomTrigger } from "@/components/ui/Lightbox";
import { PageMessage } from "@/components/ui/PageMessage";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { spineFor } from "@/components/ui/spine";
import { aiFailureText, reviewSalonAttempt } from "@/lib/ai-client";
import {
  markTopicShownInSalon,
  useSalonPhrases,
  useTopics,
  useVaults,
} from "@/lib/firestore-data";
import { reviewDateLabel } from "@/lib/learning-copy";
import { PRINTS } from "@/lib/prints";
import { awardP30Xp, pillarForVaultSlug } from "@/lib/projekt30-xp";
import { toMillis } from "@/lib/queue";
import { practicedToday, salonEntries, speakingTime, type SalonEntry } from "@/lib/salon";
import { topicRoute } from "@/lib/today";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";

/** Krótszej wypowiedzi nie ma jak ocenić; tyle samo wymaga serwer. */
const MIN_ATTEMPT = 10;

type Part = "short" | "expand" | "trap";
const PARTS: readonly Part[] = ["short", "expand", "trap"];

export function SalonDetail({ topicId }: { topicId: string }) {
  const topics = useTopics();
  const phrases = useSalonPhrases();
  const vaults = useVaults();
  const entries = useMemo(
    () => topics && phrases && vaults && salonEntries(topics, phrases, vaults),
    [topics, phrases, vaults]
  );
  const entry = entries?.find((e) => e.topic.id === topicId) ?? null;
  const topic = topics?.find((t) => t.id === topicId) ?? null;
  usePageTitle(topic ? `${topic.title}, Salon` : "Salon");

  const back = (
    <Link href="/salon" className="text-link mb-5">
      <ArrowLeft className="w-4 h-4" aria-hidden /> Salon
    </Link>
  );

  if (!entries) {
    return (
      <>
        {back}
        <PageSkeleton rows={2} height={260} label="Otwieram temat" />
      </>
    );
  }
  if (!entry) {
    const vault = topic && vaults?.find((v) => v.id === topic.vaultId);
    return (
      <PageMessage
        title={topic ? "Ten temat milczy" : "Nie ma takiego tematu"}
        print={topic ? PRINTS.es : PRINTS.avia}
        cover={vault ? spineFor(vault.slug) : undefined}
        actions={
          <>
            {vault && (
              <Link href={`/vaults/${vault.slug}/${topicId}#salon`} className="btn-primary">
                Dopisz zdania
              </Link>
            )}
            <Link href="/salon" className={vault ? "btn-paper" : "btn-primary"}>
              Wróć do Salonu
            </Link>
          </>
        }
      >
        {topic
          ? `„${topic.title}” nie ma jeszcze zdań do rozmowy. Wystarczą dwa, żeby pojawił się w Salonie.`
          : "Mógł zostać usunięty albo adres jest nieaktualny."}
      </PageMessage>
    );
  }

  const next = entries.find((e) => e.topic.id !== topicId) ?? null;
  return (
    <>
      {back}
      {/* klucz: następny temat zaczyna się od czystej kartki */}
      <Practice key={topicId} entry={entry} next={next} />
    </>
  );
}

function Practice({ entry, next }: { entry: SalonEntry; next: SalonEntry | null }) {
  const { topic, phrase, vault } = entry;
  const [attempt, setAttempt] = useState("");
  const [tooShort, setTooShort] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [shown, setShown] = useState<ReadonlySet<Part>>(new Set());
  const [xp, setXp] = useState(0);
  // Stan sprzed tej wizyty: otwarte zdania od razu zapisują dzisiejszą datę.
  const [lastTime] = useState(topic.lastShownInSalon);
  // Kolejny temat z listy też się przesuwa po zapisie, a przycisk ma stać w miejscu.
  const [upNext] = useState(next);
  const counted = useRef({ practice: practicedToday(topic), review: false });
  const call = useRef<AbortController | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const parts = PARTS.filter((p) => phrase[p]?.trim());

  useEffect(() => () => call.current?.abort(), []);

  function award(source: string) {
    awardP30Xp({ xp: 5, source, pillar: pillarForVaultSlug(vault.slug) }).then(
      (r) => r === "sent" && setXp((n) => n + 5)
    );
  }

  /** Odsłonięte zdania liczą się jako ćwiczenie, najwyżej raz dziennie. */
  function reveal(which: readonly Part[]) {
    setShown((s) => new Set([...s, ...which]));
    if (counted.current.practice) return;
    counted.current.practice = true;
    markTopicShownInSalon(topic.id).catch((e) =>
      console.warn("Data ćwiczenia się nie zapisała", e)
    );
    award("vault:salon-view");
  }

  async function review() {
    const text = attempt.trim();
    if (text.length < MIN_ATTEMPT) {
      setTooShort(true);
      field.current?.focus();
      return;
    }
    call.current = new AbortController();
    setBusy(true);
    setFeedback(null);
    const res = await reviewSalonAttempt(
      {
        topic: topic.title,
        reference: { short: phrase.short, expand: phrase.expand, trap: phrase.trap },
        attempt: text,
      },
      call.current.signal
    );
    if (!res.ok && res.reason === "aborted") return;
    setBusy(false);
    setFeedback(
      res.ok
        ? { ok: true, text: res.data }
        : { ok: false, text: `${aiFailureText(res.reason)} Porównaj z gotowymi zdaniami.` }
    );
    reveal(parts);
    if (res.ok && !counted.current.review) {
      counted.current.review = true;
      award("vault:salon-finesse");
    }
  }

  const covered = parts.filter((p) => !shown.has(p));
  const errorId = "salon-attempt-error";

  return (
    <>
      <header className="page-head">
        <h1 className="page-title">{tidy(topic.title)}</h1>
        <p className="page-lead">
          {vault.name}.{" "}
          {toMillis(lastTime)
            ? `Ostatnio w Salonie: ${reviewDateLabel(lastTime)}.`
            : "W Salonie pierwszy raz."}
        </p>
      </header>

      <div className="salon-table">
        <section className="velvet salon-mine">
          <h2 className="section-title">Powiedz to po swojemu</h2>
          <p className="salon-prompt">
            {topic.imageUrl
              ? "Ktoś przy stole wspomina ten obraz. Co mówisz?"
              : "Ktoś przy stole zaczyna ten temat. Co mówisz?"}
          </p>
          {topic.imageUrl && (
            <ZoomTrigger src={topic.imageUrl} caption={topic.imageCaption ?? topic.title}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="salon-image"
                src={topic.imageUrl}
                alt={topic.imageCaption || topic.title}
              />
            </ZoomTrigger>
          )}
          <label className="field">
            <span className="field-label">Twoje dwa, trzy zdania</span>
            {tooShort && (
              <span className="field-error" id={errorId}>
                Napisz choć jedno pełne zdanie, żeby było co ocenić.
              </span>
            )}
            <textarea
              ref={field}
              className="input"
              rows={5}
              value={attempt}
              disabled={busy}
              aria-invalid={tooShort || undefined}
              aria-describedby={tooShort ? errorId : undefined}
              onChange={(e) => {
                setAttempt(e.target.value);
                setTooShort(false);
              }}
            />
          </label>
          <div className="actions">
            <button type="button" className="btn-primary" onClick={review} disabled={busy}>
              {busy ? "Czytam twoją wersję…" : feedback ? "Oceń jeszcze raz" : "Oceń moją wersję"}
            </button>
            {covered.length > 0 && !busy && (
              <button type="button" className="btn-ghost" onClick={() => reveal(parts)}>
                Pokaż gotowe zdania
              </button>
            )}
          </div>
          <div role="status">
            {feedback && (
              <p className={feedback.ok ? "salon-feedback" : "alert mt-5"}>{tidy(feedback.text)}</p>
            )}
            {xp > 0 && <p className="meta mt-3">+{xp} XP w Projekcie 30</p>}
          </div>
        </section>

        <section className="slip salon-lines">
          <h2 className="section-title">Gotowe zdania</h2>
          <Line
            title="Na start"
            note={`Na głos ${speakingTime(phrase.short)}.`}
            text={phrase.short}
            open={shown.has("short")}
            onOpen={() => reveal(["short"])}
          />
          <Line
            title="Gdy ktoś dopyta"
            note={`Na głos ${speakingTime(phrase.expand)}.`}
            text={phrase.expand}
            open={shown.has("expand")}
            onOpen={() => reveal(["expand"])}
          />
          <Line
            title="Pułapka"
            note="Tego lepiej nie mówić."
            text={phrase.trap}
            open={shown.has("trap")}
            onOpen={() => reveal(["trap"])}
          />
        </section>
      </div>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Co dalej</h2>
        </div>
        <ul className="rows cols">
          {upNext && (
            <Next
              href={`/salon/${upNext.topic.id}`}
              title={`Następny: ${upNext.topic.title}`}
              text={`Salon, ${upNext.vault.name}`}
            />
          )}
          <Next href={topicRoute(topic.id)} title="Przećwicz pytania" text="Sesja z tego tematu" />
          <Next href={`/czytelnia/${topic.id}`} title="Czytaj teorię" text="Sama treść, bez pytań" />
        </ul>
      </section>
    </>
  );
}

function Line({
  title,
  note,
  text,
  open,
  onOpen,
}: {
  title: string;
  note: string;
  text: string;
  open: boolean;
  onOpen: () => void;
}) {
  const body = useRef<HTMLParagraphElement>(null);
  const clicked = useRef(false);
  // Pasek znika spod palca, więc fokus przechodzi na to, co zakrywał.
  useEffect(() => {
    if (open && clicked.current) body.current?.focus({ preventScroll: true });
  }, [open]);
  if (!text?.trim()) return null;
  return (
    <div className="salon-line">
      <h3>{title}</h3>
      <p className="meta">{note}</p>
      {open ? (
        <p ref={body} tabIndex={-1} className="salon-line-text">
          {tidy(text)}
        </p>
      ) : (
        <button
          type="button"
          className="cover"
          onClick={() => {
            clicked.current = true;
            onOpen();
          }}
        >
          Odkryj<span className="sr-only">: {title}</span>
        </button>
      )}
    </div>
  );
}

function Next({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <li>
      <Link href={href} className="row-link">
        <span className="row-main">
          <span className="row-title">{tidy(title)}</span>
          <span className="row-sub">{text}</span>
        </span>
      </Link>
    </li>
  );
}
