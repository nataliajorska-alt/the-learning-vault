"use client";

import "../admin.css";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, Search } from "lucide-react";
import { AddTopicHead } from "@/components/editor/AddTopicHead";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { normalizeAnswer } from "@/lib/answer-normalization";
import { useUser } from "@/lib/auth-context";
import { useTopics, useVaults } from "@/lib/firestore-data";
import { plPlural } from "@/lib/plural";
import { awardP30Xp, pillarForVaultSlug } from "@/lib/projekt30-xp";
import { QUESTION_TYPE_LABEL } from "@/lib/question-format";
import { STARTER_VAULTS } from "@/lib/starter-library";
import { topicRoute } from "@/lib/today";
import { createTopic, settle, type NewVault } from "@/lib/topic-store";
import { tidy } from "@/lib/typography";
import { usePageTitle } from "@/lib/use-page-title";
import type { Topic, Vault } from "@/lib/types";
import type { Preset } from "./presets";

/** Ile świeżo napisanych lekcji pokazać nad sekcjami. */
const LATEST = 4;

interface Group {
  slug: string;
  name: string;
  icon: string;
  lessons: Preset[];
}

/** Sekcja lekcji: istniejąca, z danych lekcji albo z zestawu startowego. */
function vaultFor(p: Preset, vaults: readonly Vault[]): Vault | NewVault {
  const { slug, order, ...rest } = STARTER_VAULTS.find((v) => v.slug === p.vaultSlug) ?? {
    slug: p.vaultSlug,
    name: p.vaultSlug,
    icon: "BookOpen",
    level: "",
    color: "gold" as const,
    order: vaults.length + 1,
  };
  return (
    vaults.find((v) => v.slug === p.vaultSlug) ?? {
      slug,
      order,
      ...rest,
      ...p.vaultMeta,
    }
  );
}

/** Które lekcje są już w bazie. Najstarsze kopie nie mają identyfikatora
 *  lekcji, więc rozpoznajemy je po tytule. */
function addedLessons(presets: readonly Preset[], topics: readonly Topic[]): Map<string, string> {
  const bySlug = new Map(topics.flatMap((t) => (t.presetSlug ? [[t.presetSlug, t.id]] : [])));
  const byTitle = new Map(
    topics.flatMap((t) => (t.presetSlug ? [] : [[t.title.trim(), t.id]]))
  );
  return new Map(
    presets.flatMap((p) => {
      const id = bySlug.get(p.slug) ?? byTitle.get(p.payload.title.trim());
      return id ? [[p.slug, id] as [string, string]] : [];
    })
  );
}

const searchable = (p: Preset, section: string) =>
  normalizeAnswer(`${p.payload.title} ${p.label} ${p.payload.summary} ${section}`);

export function PresetClient() {
  usePageTitle("Gotowe lekcje");
  const uid = useUser()?.uid;
  const vaults = useVaults();
  const topics = useTopics();
  const wanted = useSearchParams().get("sekcja");

  // Lekcje to ponad pół megabajta tekstu, więc dochodzą osobno i tylko tutaj.
  const [presets, setPresets] = useState<readonly Preset[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    import("./presets").then(
      (m) => setPresets(m.PRESETS),
      (e) => {
        console.error("Lekcje się nie wczytały", e);
        setFailed(true);
      }
    );
  }, []);
  useEffect(load, [load]);

  const [needle, setNeedle] = useState("");
  const query = normalizeAnswer(useDeferredValue(needle));
  /** dodane przed chwilą zostają na swoim miejscu, żeby lista nie skakała */
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());

  const added = useMemo(
    () => (presets && topics ? addedLessons(presets, topics) : null),
    [presets, topics]
  );
  const groups = useMemo<Group[]>(() => {
    const bySlug = new Map<string, Group>();
    for (const p of presets ?? []) {
      const v = vaultFor(p, vaults ?? []);
      const group = bySlug.get(p.vaultSlug) ?? {
        slug: p.vaultSlug,
        name: v.name,
        icon: v.icon,
        lessons: [],
      };
      group.lessons.push(p);
      bySlug.set(p.vaultSlug, group);
    }
    return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name, "pl"));
  }, [presets, vaults]);

  const head = (
    <AddTopicHead way="presets" vaultSlug={wanted}>
      Lekcje napisane do końca: teoria, pytania i zdania do Salonu. Jedno kliknięcie i temat czeka
      w swojej sekcji.
    </AddTopicHead>
  );

  if (failed) {
    return (
      <>
        {head}
        <div className="empty">
          <b>Lekcje się nie wczytały</b>
          <p>Do ich pobrania potrzebny jest internet. Tematy, które już masz, działają dalej.</p>
          <button type="button" className="btn-primary mt-6" onClick={load}>
            Spróbuj ponownie
          </button>
        </div>
      </>
    );
  }
  if (!uid || !vaults || !presets || !added) {
    return (
      <>
        {head}
        <PageSkeleton rows={4} height={64} label="Wczytuję gotowe lekcje" />
      </>
    );
  }

  const waiting = (p: Preset) => !added.has(p.slug) || fresh.has(p.slug);
  const row = (p: Preset, section?: string) => (
    <Lesson
      key={p.slug}
      uid={uid}
      preset={p}
      section={section}
      vault={vaultFor(p, vaults)}
      topicId={added.get(p.slug) ?? null}
      onAdded={() => setFresh((s) => new Set(s).add(p.slug))}
    />
  );
  const latest = presets.filter(waiting).slice(-LATEST).reverse();
  const left = presets.filter((p) => !added.has(p.slug)).length;
  const found = query
    ? groups.flatMap((g) =>
        g.lessons
          .filter((p) => query.split(" ").every((w) => searchable(p, g.name).includes(w)))
          .map((p) => ({ p, section: g.name }))
      )
    : [];

  return (
    <>
      {head}
      <div className="lesson-tools">
        <label className="lesson-search">
          <span className="sr-only">Szukaj lekcji</span>
          <Search className="w-5 h-5" aria-hidden />
          <input
            type="search"
            className="input"
            placeholder="Szukaj w tytułach i opisach"
            value={needle}
            onChange={(e) => setNeedle(e.target.value)}
          />
        </label>
        <p className="meta num" role="status">
          {query
            ? `${found.length} ${plPlural(found.length, "pasująca lekcja", "pasujące lekcje", "pasujących lekcji")}`
            : left === 0
            ? `Wszystkie ${presets.length} lekcji są już w Twoich sekcjach.`
            : `${left} z ${presets.length} lekcji czeka na dodanie.`}
        </p>
      </div>

      {query ? (
        found.length > 0 ? (
          <ul className="rows">{found.map(({ p, section }) => row(p, section))}</ul>
        ) : (
          <div className="empty">
            <b>Takiej lekcji jeszcze nie ma</b>
            <p>
              Spróbuj krótszego słowa albo <Link href="/admin" className="text-link">ułóż temat z notatek</Link>.
            </p>
          </div>
        )
      ) : (
        <>
          {latest.length > 0 && !wanted && (
            <section className="section first-section">
              <h2 className="section-title lesson-title">Ostatnio napisane</h2>
              <ul className="rows">
                {latest.map((p) => row(p, vaultFor(p, vaults).name))}
              </ul>
            </section>
          )}
          <section className={wanted ? "" : "section"}>
            <h2 className={wanted ? "sr-only" : "section-title lesson-title"}>Według sekcji</h2>
            {groups.map((g) => (
              <Shelf
                key={g.slug}
                group={g}
                startOpen={g.slug === wanted}
                waiting={g.lessons.filter(waiting)}
                done={g.lessons.filter((p) => !waiting(p))}
                row={row}
              />
            ))}
          </section>
        </>
      )}
    </>
  );
}

function Shelf({
  group,
  startOpen,
  waiting,
  done,
  row,
}: {
  group: Group;
  startOpen: boolean;
  waiting: Preset[];
  done: Preset[];
  row: (p: Preset) => JSX.Element;
}) {
  const [open, setOpen] = useState(startOpen);
  const total = group.lessons.length;
  return (
    <details
      className="lesson-shelf"
      open={open}
      onToggle={(e) => {
        if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
      }}
    >
      <summary>
        <VaultIcon name={group.icon} className="row-icon w-5 h-5" />
        <h3>{group.name}</h3>
        <span className="meta num">
          {done.length === total
            ? `${total} ${plPlural(total, "lekcja", "lekcje", "lekcji")}, wszystkie dodane`
            : done.length > 0
            ? `${waiting.length} do dodania, ${done.length} ${plPlural(done.length, "dodana", "dodane", "dodanych")}`
            : `${total} ${plPlural(total, "lekcja", "lekcje", "lekcji")}`}
        </span>
        <ChevronDown className="lesson-chevron w-5 h-5" aria-hidden />
      </summary>
      {open && <ul className="rows">{[...waiting, ...done].map((p) => row(p))}</ul>}
    </details>
  );
}

type AddState = "idle" | "saving" | "queued" | "failed";

function Lesson({
  uid,
  preset,
  section,
  vault,
  topicId,
  onAdded,
}: {
  uid: string;
  preset: Preset;
  /** nazwa sekcji, gdy lista miesza kilka */
  section?: string;
  vault: Vault | NewVault;
  topicId: string | null;
  onAdded: () => void;
}) {
  const [state, setState] = useState<AddState>("idle");
  const [xp, setXp] = useState(false);
  const [peek, setPeek] = useState(false);
  const { payload } = preset;
  const n = payload.questions.length;
  const contents = [
    section,
    `${n} ${plPlural(n, "pytanie", "pytania", "pytań")}`,
    payload.imageUrl ? "ilustracja" : null,
  ].filter(Boolean);

  async function add() {
    setState("saving");
    onAdded();
    const { saved } = createTopic({
      userId: uid,
      vault: "id" in vault ? vault.id : vault,
      payload,
      presetSlug: preset.slug,
    });
    try {
      setState((await settle(saved)) === "queued" ? "queued" : "idle");
    } catch {
      setState("failed");
      return;
    }
    const sent = await awardP30Xp({
      xp: 10,
      source: "vault:preset-import",
      pillar: pillarForVaultSlug(preset.vaultSlug),
    });
    setXp(sent === "sent");
  }

  return (
    <li className="lesson">
      <div className="lesson-main">
        <h4>{tidy(payload.title)}</h4>
        <p className="meta">{contents.join(", ")}</p>
        <p className={`lesson-summary ${peek ? "" : "is-short"}`}>{tidy(payload.summary)}</p>
        <button
          type="button"
          className="text-link"
          aria-expanded={peek}
          aria-label={`${peek ? "Zwiń" : "Pokaż opis i pytania"}: ${payload.title}`}
          onClick={() => setPeek((p) => !p)}
        >
          {peek ? "Zwiń" : "Pokaż opis i pytania"}
        </button>
        {peek && (
          <ol className="lesson-questions">
            {payload.questions.map((q, i) => (
              <li key={i}>
                {tidy(q.text)} <span className="meta">({QUESTION_TYPE_LABEL[q.type].toLowerCase()})</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="lesson-side">
        {topicId && state !== "failed" ? (
          <>
            <span className="tag is-mastered lesson-added" role="status">
              <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden />
              {state === "queued" ? "Dodana, wyśle się z internetem" : xp ? "Dodana, +10 XP" : "Dodana"}
            </span>
            <Link href={topicRoute(topicId)} className="text-link">
              Zacznij sesję
            </Link>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn-ghost"
              onClick={add}
              disabled={state === "saving"}
              aria-label={`Dodaj lekcję: ${payload.title}`}
            >
              Dodaj
            </button>
            {state === "failed" && (
              <p className="field-error" role="alert">
                Serwer odrzucił zapis. Spróbuj ponownie.
              </p>
            )}
          </>
        )}
      </div>
    </li>
  );
}
