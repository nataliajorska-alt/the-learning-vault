"use client";

import "./admin.css";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AddTopicHead } from "@/components/editor/AddTopicHead";
import { Field, TopicForm } from "@/components/editor/TopicForm";
import {
  NO_VAULT,
  VaultField,
  vaultName,
  vaultProblem,
  vaultTarget,
  type VaultChoice,
} from "@/components/editor/VaultField";
import { PageMessage } from "@/components/ui/PageMessage";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { spineFor } from "@/components/ui/spine";
import { generateFailureText, generateTopic } from "@/lib/ai-client";
import { MAX_NOTES, MIN_NOTES } from "@/lib/ai-error";
import { useUser } from "@/lib/auth-context";
import { clearBackup, loadBackup, useBackup } from "@/lib/draft-backup";
import { useVaults } from "@/lib/firestore-data";
import { plPlural } from "@/lib/plural";
import { printFor } from "@/lib/prints";
import { topicRoute } from "@/lib/today";
import {
  draftProblem,
  emptyDraft,
  isEmptyDraft,
  toPayload,
  withKeys,
  type TopicDraft,
} from "@/lib/topic-draft";
import { createTopic, settle } from "@/lib/topic-store";
import { usePageTitle } from "@/lib/use-page-title";
import type { Vault } from "@/lib/types";

/** Praca w toku: dwa osobne szkice, żeby przełączenie drogi niczego nie kasowało. */
interface Work {
  vault: VaultChoice;
  notes: string;
  /** propozycja AI; null, póki nie powstała */
  proposal: TopicDraft | null;
  scratch: TopicDraft;
}

const BACKUP_KEY = "lv:new-topic";

function startWork(): Work {
  const saved = loadBackup<Work>(BACKUP_KEY);
  return {
    vault: saved?.vault ?? NO_VAULT,
    notes: saved?.notes ?? "",
    proposal: saved?.proposal ? withKeys(saved.proposal) : null,
    scratch: saved?.scratch ? withKeys(saved.scratch) : emptyDraft(),
  };
}

interface Added {
  topicId: string;
  title: string;
  vaultName: string;
  vaultSlug: string;
  queued: boolean;
}

export function AdminClient() {
  usePageTitle("Dodaj temat");
  const user = useUser();
  const vaults = useVaults();
  const params = useSearchParams();
  const way = params.get("tryb") === "od-zera" ? "scratch" : "notes";
  const wanted = params.get("sekcja");
  const [work, setWork] = useState(startWork);
  const [added, setAdded] = useState<Added | null>(null);

  const patch = (change: Partial<Work>) => setWork((w) => ({ ...w, ...change }));
  const draft = way === "scratch" ? work.scratch : work.proposal;
  const setDraft = (next: TopicDraft) =>
    patch(way === "scratch" ? { scratch: next } : { proposal: next });

  const worthKeeping = Boolean(work.notes.trim() || work.proposal || !isEmptyDraft(work.scratch));
  useBackup(BACKUP_KEY, useMemo(() => (worthKeeping ? work : null), [worthKeeping, work]));

  // Wejście z karty sekcji wybiera ją od razu, ale nie zmienia już zaczętej pracy.
  const wantedId = vaults?.find((v) => v.slug === wanted)?.id;
  useEffect(() => {
    if (wantedId) setWork((w) => (w.vault.id ? w : { ...w, vault: { ...w.vault, id: wantedId } }));
  }, [wantedId]);

  if (added) {
    return (
      <Done
        added={added}
        onNext={() => {
          setAdded(null);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return (
    <>
      <AddTopicHead way={way} vaultSlug={wanted}>
        {way === "scratch"
          ? "Własna teoria i własne pytania. Szkic zostaje na tym urządzeniu, dopóki go nie zapiszesz."
          : draft
          ? "To propozycja AI. Przeczytaj ją przed zapisaniem, bo modele też się mylą, tylko z większą pewnością siebie."
          : "Wklej notatki, a AI ułoży z nich cały temat. Przeczytasz go i poprawisz, zanim trafi do sekcji."}
      </AddTopicHead>

      {!vaults || !user ? (
        <PageSkeleton rows={1} height={420} label="Wczytuję sekcje" />
      ) : draft ? (
        <DraftStep
          key={way}
          uid={user.uid}
          vaults={vaults}
          vault={work.vault}
          onVault={(vault) => patch({ vault })}
          draft={draft}
          onDraft={setDraft}
          onDiscard={
            way === "notes"
              ? () => patch({ proposal: null })
              : isEmptyDraft(work.scratch)
              ? null
              : () => patch({ scratch: emptyDraft() })
          }
          discardLabel={way === "notes" ? "Odrzuć i wróć do notatek" : "Wyczyść szkic"}
          onAdded={(a) => {
            const next: Work =
              way === "notes"
                ? { ...work, vault: NO_VAULT, notes: "", proposal: null }
                : { ...work, vault: NO_VAULT, scratch: emptyDraft() };
            setWork(next);
            if (isEmptyDraft(next.scratch) && !next.notes && !next.proposal) {
              clearBackup(BACKUP_KEY);
            }
            setAdded(a);
            window.scrollTo(0, 0);
          }}
        />
      ) : (
        <NotesStep
          vaults={vaults}
          vault={work.vault}
          onVault={(vault) => patch({ vault })}
          notes={work.notes}
          onNotes={(notes) => patch({ notes })}
          onProposal={(proposal) => {
            patch({ proposal });
            window.scrollTo(0, 0);
          }}
        />
      )}
    </>
  );
}

function NotesStep({
  vaults,
  vault,
  onVault,
  notes,
  onNotes,
  onProposal,
}: {
  vaults: readonly Vault[];
  vault: VaultChoice;
  onVault: (v: VaultChoice) => void;
  notes: string;
  onNotes: (text: string) => void;
  onProposal: (draft: TopicDraft) => void;
}) {
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [running, setRunning] = useState<AbortController | null>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const length = notes.trim().length;

  const notesProblem =
    length < MIN_NOTES
      ? "Wklej co najmniej dwa lub trzy zdania, żeby było z czego ułożyć pytania."
      : length > MAX_NOTES
      ? `Notatki mają ${length.toLocaleString("pl-PL")} znaków, a jeden temat przyjmuje ${MAX_NOTES.toLocaleString("pl-PL")}. Podziel je na części.`
      : null;
  const sectionProblem = vaultProblem(vault, vaults);

  // Wyjście ze strony przerywa zapytanie: nikt już nie czeka na wynik.
  const latest = useRef(running);
  latest.current = running;
  useEffect(() => () => latest.current?.abort(), []);

  async function generate() {
    setTried(true);
    setFailure(null);
    if (notesProblem) return notesRef.current?.focus();
    if (sectionProblem) return;
    const controller = new AbortController();
    setRunning(controller);
    const res = await generateTopic(
      { notes: notes.trim(), vaultName: vaultName(vault, vaults) },
      controller.signal
    );
    setRunning(null);
    if (res.ok) onProposal(res.data);
    else if (res.reason !== "aborted") setFailure(generateFailureText(res.reason));
  }

  return (
    <div className="tome">
      <div className="tome-spread">
        <div className="tome-page">
          <Field
            label="Notatki"
            hint="Lekcja, rozdział książki, film, podcast. Im konkretniej, tym lepsze pytania."
            error={tried ? notesProblem : null}
          >
            {(f) => (
              <textarea
                {...f}
                ref={notesRef}
                className="input notes-input"
                rows={14}
                value={notes}
                readOnly={running !== null}
                onChange={(e) => onNotes(e.target.value)}
              />
            )}
          </Field>
        </div>
        <div className="tome-page notes-side">
          <VaultField
            vaults={vaults}
            value={vault}
            onChange={onVault}
            problem={tried ? sectionProblem : null}
          />
          <section className="notes-plan">
            <h2 className="section-title">Co z nich powstanie</h2>
            <ul>
              <li>teoria na jeden lub dwa akapity, z listą pojęć</li>
              <li>osiem pytań: trzy do wyboru, dwa z luką, dwa otwarte i jedno z ukrytym błędem</li>
              <li>zdania do Salonu razem z pułapką, której lepiej unikać</li>
            </ul>
          </section>
          {failure && (
            <p className="alert" role="alert">
              {failure}
            </p>
          )}
          {running ? (
            <Working onCancel={() => running.abort()} />
          ) : (
            <div>
              <button type="button" className="btn-primary" onClick={generate}>
                Ułóż temat z notatek
              </button>
              <p className="field-hint">Może to potrwać do dwóch minut.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Working({ onCancel }: { onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const from = Date.now();
    const t = setInterval(() => setSeconds(Math.round((Date.now() - from) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="working">
      <p role="status">
        <b>Układam temat z notatek</b>
        Nie zamykaj tej karty, najdłużej potrwa to dwie minuty.
      </p>
      <p className="num" aria-hidden>
        {seconds} s
      </p>
      <button type="button" className="btn-paper" onClick={onCancel}>
        Przerwij
      </button>
    </div>
  );
}

function DraftStep({
  uid,
  vaults,
  vault,
  onVault,
  draft,
  onDraft,
  onDiscard,
  discardLabel,
  onAdded,
}: {
  uid: string;
  vaults: readonly Vault[];
  vault: VaultChoice;
  onVault: (v: VaultChoice) => void;
  draft: TopicDraft;
  onDraft: (d: TopicDraft) => void;
  onDiscard: (() => void) | null;
  discardLabel: string;
  onAdded: (a: Added) => void;
}) {
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusOn, setFocusOn] = useState<{ where: string; n: number } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const sectionProblem = vaultProblem(vault, vaults);
  const active = draft.questions.filter((q) => !q.removed).length;

  async function save() {
    setTried(true);
    if (sectionProblem) {
      setError(sectionProblem);
      formRef.current?.querySelector<HTMLElement>("select, input")?.focus();
      return;
    }
    const problem = draftProblem(draft);
    if (problem) {
      setError(problem.text);
      setFocusOn({ where: problem.where, n: Date.now() });
      return;
    }
    setError(null);
    setSaving(true);
    const target = vaultTarget(vault, vaults);
    const { topicId, saved } = createTopic({
      userId: uid,
      vault: target,
      payload: toPayload(draft),
    });
    try {
      const result = await settle(saved);
      onAdded({
        topicId,
        title: draft.title.trim(),
        vaultName: vaultName(vault, vaults),
        vaultSlug:
          typeof target === "string"
            ? vaults.find((v) => v.id === target)?.slug ?? ""
            : target.slug,
        queued: result === "queued",
      });
    } catch {
      setSaving(false);
      setError("Serwer odrzucił zapis. Szkic zostaje tutaj, spróbuj jeszcze raz.");
    }
  }

  return (
    <div className="editor">
      <div className="min-w-0" ref={formRef}>
        <TopicForm
          draft={draft}
          onChange={(d) => {
            setError(null);
            onDraft(d);
          }}
          showProblems={tried}
          focusOn={focusOn}
          before={
            <VaultField
              vaults={vaults}
              value={vault}
              onChange={(v) => {
                setError(null);
                onVault(v);
              }}
              problem={tried ? sectionProblem : null}
            />
          }
        />
      </div>
      <aside className="editor-side" aria-label="Zapis tematu">
        <p className={`editor-status ${error ? "is-error" : ""}`} role="status">
          {error ??
            (saving
              ? "Zapisuję…"
              : active === 0
              ? "Szkic bez pytań."
              : `${active} ${plPlural(active, "pytanie", "pytania", "pytań")}, jeszcze niezapisane.`)}
        </p>
        <button type="button" className="btn-primary" onClick={save} disabled={saving}>
          Zapisz temat
        </button>
        {onDiscard && (
          <nav className="editor-nav" aria-label="Szkic">
            <Discard label={discardLabel} onDiscard={onDiscard} />
          </nav>
        )}
      </aside>
      {onDiscard && (
        <div className="editor-discard">
          <Discard label={discardLabel} onDiscard={onDiscard} />
        </div>
      )}
    </div>
  );
}

/** Wyrzucenie szkicu pyta drugi raz w tym samym miejscu. */
function Discard({ label, onDiscard }: { label: string; onDiscard: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <button
      type="button"
      className="text-link justify-self-start"
      onClick={() => (sure ? onDiscard() : setSure(true))}
      onBlur={() => setSure(false)}
    >
      {sure ? "Na pewno? Tego nie da się cofnąć" : label}
    </button>
  );
}

function Done({ added, onNext }: { added: Added; onNext: () => void }) {
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headRef.current?.focus(), []);
  return (
    <PageMessage
      title={`„${added.title}” jest w sekcji ${added.vaultName}`}
      titleRef={headRef}
      print={printFor(added.vaultSlug)}
      cover={spineFor(added.vaultSlug)}
      actions={
        <>
          <Link href={topicRoute(added.topicId)} className="btn-primary">
            Zacznij sesję
          </Link>
          <button type="button" className="btn-paper" onClick={onNext}>
            Dodaj kolejny temat
          </button>
          <Link href={`/vaults/${added.vaultSlug}`} className="text-link">
            Zobacz sekcję
          </Link>
        </>
      }
    >
      {added.queued
        ? "Na razie tylko na tym urządzeniu. Do bazy trafi, gdy wróci internet."
        : "Temat czeka jako nowy. Możesz zacząć od razu albo poczekać na miks dnia."}
    </PageMessage>
  );
}
