"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { erratumWrongText } from "@/lib/question-format";
import { questionFromErratum } from "@/lib/errata";
import { plPlural } from "@/lib/plural";
import { loadQuestionsById } from "@/lib/study-store";
import { clip, tidy } from "@/lib/typography";
import type { Question, VaultError } from "@/lib/types";

const SHOWN = 3;

/** Trzy najczęstsze potknięcia jako fiszki: najpierw pytanie, odpowiedź na żądanie. */
export function ErrataSlips({ errors }: { errors: VaultError[] }) {
  const top = useMemo(
    () =>
      [...errors]
        .sort((a, b) => (b.timesWrong ?? 0) - (a.timesWrong ?? 0) || a.id.localeCompare(b.id))
        .slice(0, SHOWN),
    [errors]
  );
  const ids = top.map((e) => e.questionId ?? "").join("|");
  const [questions, setQuestions] = useState<Map<string, Question> | null>(null);

  useEffect(() => {
    let gone = false;
    loadQuestionsById(ids.split("|").filter(Boolean))
      .then((m) => !gone && setQuestions(m))
      .catch(() => !gone && setQuestions(new Map()));
    return () => {
      gone = true;
    };
  }, [ids]);

  if (top.length === 0 || !questions) return null;

  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">Najczęstsze potknięcia</h2>
        <Link href="/errors" className="text-link">
          Cała Errata ({errors.length})
        </Link>
      </div>
      <ul className="errata-slips">
        {top.map((e) => (
          <Slip
            key={e.id}
            entry={e}
            question={(e.questionId && questions.get(e.questionId)) || questionFromErratum(e)}
          />
        ))}
      </ul>
    </section>
  );
}

function Slip({ entry, question }: { entry: VaultError; question: Question | null }) {
  const [open, setOpen] = useState(false);
  const wrong = erratumWrongText(entry, question);
  const times = entry.timesWrong ?? 1;

  return (
    <li className="slip errata-slip">
      <p className="meta">
        {entry.vaultName}, {times} {plPlural(times, "pomyłka", "pomyłki", "pomyłek")}
      </p>
      <p className="errata-slip-q">{clip(tidy(question?.text ?? entry.context), 170)}</p>
      {open ? (
        <div role="status">
          <p className="errata-slip-a">{tidy(entry.correctVersion)}</p>
          {wrong && <p className="meta mt-1">Ostatnia pomyłka: {tidy(clip(wrong, 90))}</p>}
        </div>
      ) : (
        <button type="button" className="text-link" onClick={() => setOpen(true)}>
          Pokaż odpowiedź
        </button>
      )}
    </li>
  );
}
