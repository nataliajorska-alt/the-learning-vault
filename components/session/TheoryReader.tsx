"use client";

/** Lektura teorii: ta sama w sesji, w Czytelni i pod „Pokaż teorię". */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Square, Volume2 } from "lucide-react";
import { ZoomTrigger } from "@/components/ui/Lightbox";
import { Tailpiece } from "@/components/ui/Print";
import type { Print } from "@/lib/prints";
import {
  parseTheory,
  splitForSpread,
  theoryToSpeech,
  type TheoryBlock,
} from "@/lib/theory-format";
import { tidy } from "@/lib/typography";
import type { Topic } from "@/lib/types";

type ReadingSize = "s" | "m" | "l";
const SIZE_KEY = "lv:reading-size";
const SIZES: { id: ReadingSize; label: string; px: number }[] = [
  { id: "s", label: "Mniejszy tekst", px: 16 },
  { id: "m", label: "Średni tekst", px: 20 },
  { id: "l", label: "Większy tekst", px: 25 },
];

export function useReadingSize(): [ReadingSize, (s: ReadingSize) => void] {
  const [size, setSize] = useState<ReadingSize>("m");
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIZE_KEY);
      if (saved === "s" || saved === "m" || saved === "l") setSize(saved);
    } catch {
      // bez pamięci przeglądarki zostaje rozmiar średni
    }
  }, []);
  const change = useCallback((s: ReadingSize) => {
    setSize(s);
    try {
      window.localStorage.setItem(SIZE_KEY, s);
    } catch {
      // j.w.
    }
  }, []);
  return [size, change];
}

/** Czytanie na głos polskim głosem przeglądarki. `available` jest fałszem, gdy
 *  polskiego głosu nie ma, bo angielski lektor czytający po polsku to żart. */
function useReadAloud(text: string) {
  const [available, setAvailable] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const check = () =>
      setAvailable(synth.getVoices().some((v) => v.lang.toLowerCase().startsWith("pl")));
    check();
    synth.addEventListener?.("voiceschanged", check);
    return () => {
      synth.removeEventListener?.("voiceschanged", check);
      synth.cancel();
    };
  }, []);

  const toggle = useCallback(() => {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (playing) {
      setPlaying(false);
      return;
    }
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("pl"));
    // Zdanie po zdaniu: długą wypowiedź przeglądarki potrafią urwać w połowie.
    const parts = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part.trim());
      u.lang = "pl-PL";
      if (voice) u.voice = voice;
      if (i === parts.length - 1) u.onend = () => setPlaying(false);
      u.onerror = () => setPlaying(false);
      synth.speak(u);
    });
    setPlaying(true);
  }, [playing, text]);

  return { available, playing, toggle };
}

export function TheoryBlocks({ blocks }: { blocks: readonly TheoryBlock[] }) {
  return (
    <div className="reader-col">
      {blocks.map((b, i) => {
        if (b.kind === "heading") return <h2 key={i}>{b.text}</h2>;
        if (b.kind === "p") return <p key={i}>{b.text}</p>;
        if (b.kind === "ul") {
          return (
            <ul key={i}>
              {b.items.map((t, j) => (
                <li key={j}>{t}</li>
              ))}
            </ul>
          );
        }
        return (
          <ol key={i} start={b.start}>
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ol>
        );
      })}
    </div>
  );
}

/** Sama treść, bez tytułu i narzędzi: pod werdyktem i w wyniku. */
export function TheoryInline({ topic }: { topic: Topic }) {
  const blocks = useMemo(() => parseTheory(tidy(topic.theory)), [topic.theory]);
  return (
    <div className="reader">
      {topic.summary && <p className="mb-[1em] font-semibold">{tidy(topic.summary)}</p>}
      <TheoryBlocks blocks={blocks} />
    </div>
  );
}

function Figure({ topic }: { topic: Topic }) {
  if (!topic.imageUrl) return null;
  return (
    <figure className="reader-figure">
      <ZoomTrigger src={topic.imageUrl} caption={topic.imageCaption}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={topic.imageUrl} alt={topic.imageCaption || `Ilustracja: ${topic.title}`} />
      </ZoomTrigger>
      {topic.imageCaption && <figcaption>{topic.imageCaption}</figcaption>}
    </figure>
  );
}

/** Powyżej tylu znaków dwie strony obok siebie zmuszałyby do przewijania w dół
 *  i z powrotem na górę, więc dłuższy tekst dostaje jedną szeroką kolumnę. */
const SPREAD_LIMIT = 3400;

export function TheoryReader({
  topic,
  print,
  titleRef,
  footer,
}: {
  topic: Topic;
  /** rycina sekcji: zbliżenie na finalik pod tekstem */
  print: Print;
  titleRef?: RefObject<HTMLHeadingElement>;
  footer: ReactNode;
}) {
  const [size, setSize] = useReadingSize();
  const blocks = useMemo(() => parseTheory(tidy(topic.theory)), [topic.theory]);
  const speech = useMemo(
    () => theoryToSpeech([{ kind: "p", text: topic.summary }, ...blocks]),
    [topic.summary, blocks]
  );
  const { available, playing, toggle } = useReadAloud(speech);
  const own = useRef<HTMLHeadingElement>(null);

  const length = (topic.theory ?? "").length;
  const single = length > SPREAD_LIMIT || (length < 500 && !topic.imageUrl);
  const [left, right] = single
    ? [blocks, []]
    : splitForSpread(
        blocks,
        (topic.imageUrl ? 760 : 0) - (topic.summary?.length ?? 0) * 1.2 - 260
      );

  const head = (
    <header>
      <h1 ref={titleRef ?? own} tabIndex={-1} className="ses-title">
        {topic.title}
      </h1>
      {topic.summary && <p className="ses-lead">{tidy(topic.summary)}</p>}
      <div className="reader-tools">
        <div className="reader-sizes" role="group" aria-label="Rozmiar tekstu">
          {SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={size === s.id}
              aria-label={s.label}
              onClick={() => setSize(s.id)}
              style={{ fontSize: s.px }}
            >
              A
            </button>
          ))}
        </div>
        {available && (
          <button type="button" className="ses-quiet" onClick={toggle}>
            {playing ? (
              <Square className="w-4 h-4" aria-hidden />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden />
            )}
            {playing ? "Zatrzymaj czytanie" : "Czytaj na głos"}
          </button>
        )}
      </div>
    </header>
  );

  const empty = blocks.length === 0 && (
    <p className="ses-prose">Ten temat nie ma jeszcze spisanej teorii.</p>
  );

  // Temat z własną ilustracją nie potrzebuje drugiej.
  const tail = !topic.imageUrl && (
    <Tailpiece plate={{ print, frame: print.frames[print.frames.length - 1]! }} />
  );

  if (single) {
    return (
      <div className="ses-spread is-single">
        <article className="ses-page">
          <div className="reader mx-auto w-full max-w-[var(--measure)]" data-size={size}>
            {head}
            {topic.imageUrl && <Figure topic={topic} />}
            <div className="mt-6">
              <TheoryBlocks blocks={blocks} />
              {empty}
            </div>
          </div>
          {tail}
          {footer}
        </article>
      </div>
    );
  }

  return (
    <article className="ses-spread reader" data-size={size}>
      <div className="ses-page">
        {head}
        <div className="mt-6">
          <TheoryBlocks blocks={left} />
        </div>
      </div>
      <div className="ses-page">
        {topic.imageUrl && (
          <div className="mb-6">
            <Figure topic={topic} />
          </div>
        )}
        <div className="pt-4 md:pt-0">
          <TheoryBlocks blocks={right} />
          {empty}
        </div>
        {tail}
        {footer}
      </div>
    </article>
  );
}
