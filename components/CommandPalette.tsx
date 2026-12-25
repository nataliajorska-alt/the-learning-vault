"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useTopics, useVaults } from "@/lib/firestore-data";
import { normalizeAnswer } from "@/lib/answer-normalization";
import { topicStatusLabel } from "@/lib/learning-copy";
import { buildQueue } from "@/lib/queue";

const OPEN_EVENT = "open-command-palette";
const MAX_RESULTS = 12;

export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

interface Result {
  id: string;
  title: string;
  sub: string;
  href: string;
}

/** Wyszukiwarka tematów i sekcji (Ctrl/⌘ + K albo „Szukaj"). Nie zważa na
 *  wielkość liter ani ogonki. Pusta podpowiada to, co i tak jest dziś w kolejce. */
export function CommandPalette() {
  const router = useRouter();
  const topics = useTopics();
  const vaults = useVaults();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const listId = useId();

  useEffect(() => {
    function show() {
      const el = dialog.current;
      if (!el || el.open) return;
      setQ("");
      setActive(0);
      setOpen(true);
      el.showModal();
    }
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else show();
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, []);

  const results = useMemo<Result[]>(() => {
    if (!open || !topics || !vaults) return [];
    const vaultById = new Map(vaults.map((v) => [v.id, v]));
    const asResult = (t: (typeof topics)[number]): Result => {
      const v = vaultById.get(t.vaultId);
      const status = topicStatusLabel(t);
      return {
        id: `t:${t.id}`,
        title: t.title,
        sub: v ? `${v.name}, ${status.toLowerCase()}` : status,
        href: `/study/session/new?topic=${t.id}`,
      };
    };

    const needle = normalizeAnswer(q);
    if (!needle) {
      const queue = buildQueue(topics);
      return [...queue.reviews, ...queue.fresh].slice(0, 6).map(asResult);
    }
    const sections = vaults
      .filter((v) => normalizeAnswer(v.name).includes(needle))
      .map((v) => ({ id: `v:${v.id}`, title: v.name, sub: "Sekcja", href: `/vaults/${v.slug}` }));
    // Trafienie w tytule znaczy więcej niż w streszczeniu.
    const inTitle = topics.filter((t) => normalizeAnswer(t.title).includes(needle));
    const inText = topics.filter(
      (t) =>
        !inTitle.includes(t) &&
        normalizeAnswer(`${t.summary} ${(t.learningPoints ?? []).join(" ")}`).includes(needle)
    );
    return [...sections, ...[...inTitle, ...inText].map(asResult)].slice(0, MAX_RESULTS);
  }, [open, q, topics, vaults]);

  const current = Math.min(active, results.length - 1);

  function go(r: Result | undefined) {
    if (!r) return;
    dialog.current?.close();
    router.push(r.href);
  }

  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label="Szukaj tematu lub sekcji"
      onClose={() => setOpen(false)}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="palette-box">
        <div className="palette-field">
          <Search className="w-5 h-5 shrink-0" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                setActive(Math.max(0, Math.min(results.length - 1, current + step)));
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(results[current]);
              }
            }}
            placeholder="Temat lub sekcja"
            autoComplete="off"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-activedescendant={results[current] ? `${listId}-${current}` : undefined}
            aria-label="Szukaj tematu lub sekcji"
          />
          <button type="button" className="palette-close" onClick={() => dialog.current?.close()}>
            Zamknij
          </button>
        </div>

        {q.trim() === "" && results.length > 0 && (
          <p className="palette-hint">Najbliżej w kolejce</p>
        )}
        <ul id={listId} role="listbox" aria-label="Wyniki" className="palette-list">
          {results.map((r, i) => (
            <li
              key={r.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === current}
              onMouseMove={() => i !== current && setActive(i)}
              onClick={() => go(r)}
            >
              <span className="palette-title">{r.title}</span>
              <span className="palette-sub">{r.sub}</span>
            </li>
          ))}
        </ul>
        {q.trim() !== "" && results.length === 0 && (
          <p className="palette-hint" role="status">
            Nie ma tematu ani sekcji pasującej do „{q.trim()}”.
          </p>
        )}
      </div>
    </dialog>
  );
}
