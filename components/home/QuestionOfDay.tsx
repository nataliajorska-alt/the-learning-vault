"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { useUser } from "@/lib/auth-context";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { errataEffectText } from "@/lib/errata";
import { OPTION_LETTERS, SPOT_ERROR_HEADING } from "@/lib/question-format";
import { optionOrder, pickQuestions } from "@/lib/study-plan";
import {
  commitSingleAnswer,
  loadQuestionsById,
  loadTopicMaterial,
} from "@/lib/study-store";
import { todayPlan, topicRoute } from "@/lib/today";
import { tidy } from "@/lib/typography";
import type { Question, Topic, Vault, VaultError } from "@/lib/types";

/** Tyle najsłabszych tematów sprawdzamy w poszukiwaniu pytania z opcjami. */
const TRIES = 3;

interface Saved {
  day: string;
  questionId: string;
  topicId: string;
  /** oryginalny numer opcji, nie miejsce na ekranie */
  picked: number | null;
  /** zdanie o Erracie, żeby po odświeżeniu nadal było wiadomo, co się stało */
  note: string | null;
}

const keyFor = (uid: string) => `lv:question-of-day:${uid}`;
const today = () => new Date().toDateString();

function readSaved(uid: string): Saved | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(keyFor(uid)) ?? "null") as Saved | null;
    return s?.day === today() ? s : null;
  } catch {
    return null;
  }
}

function writeSaved(uid: string, s: Saved): void {
  try {
    window.localStorage.setItem(keyFor(uid), JSON.stringify(s));
  } catch {
    // bez pamięci przeglądarki pytanie po prostu wylosuje się od nowa
  }
}

/** Od najsłabszej trafności; tematy bez historii na końcu. Tematy z dzisiejszego
 *  miksu idą na sam koniec: ich pytania i tak padną za chwilę w sesji. */
function weakestFirst(topics: Topic[]): Topic[] {
  const inMix = new Set(todayPlan(topics).lineup.map((t) => t.id));
  const rate = (t: Topic) => (t.totalAttempts > 0 ? t.totalCorrect / t.totalAttempts : 2);
  return topics
    .filter((t) => t.status !== "fresh")
    .sort(
      (a, b) =>
        Number(inMix.has(a.id)) - Number(inMix.has(b.id)) ||
        rate(a) - rate(b) ||
        b.totalAttempts - a.totalAttempts
    );
}

/** Jedno pytanie z najsłabszego tematu, do odpowiedzi od razu na pulpicie. */
export function QuestionOfDay({ topics, vaults }: { topics: Topic[]; vaults: Vault[] }) {
  const uid = useUser()?.uid;
  const [question, setQuestion] = useState<Question | null>(null);
  const [entry, setEntry] = useState<VaultError | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!uid) return;
    let gone = false;
    (async () => {
      const before = readSaved(uid);
      if (before) {
        const q = (await loadQuestionsById([before.questionId])).get(before.questionId);
        if (gone) return;
        if (q && topics.some((t) => t.id === before.topicId)) {
          setSaved(before);
          setQuestion(q);
          return;
        }
      }
      for (const topic of weakestFirst(topics).slice(0, TRIES)) {
        const m = await loadTopicMaterial(uid, topic.id);
        if (gone) return;
        const closed = m.questions.filter((q) => (q.options?.length ?? 0) > 1);
        const picked = pickQuestions(closed, {
          seed: today(),
          fresh: false,
          limit: 1,
          history: m.history,
        })[0];
        if (!picked) continue;
        const fresh: Saved = {
          day: today(),
          questionId: picked.id,
          topicId: topic.id,
          picked: null,
          note: null,
        };
        writeSaved(uid, fresh);
        setSaved(fresh);
        setEntry(m.errata.get(picked.id) ?? null);
        setQuestion(picked);
        return;
      }
    })().catch((e) => console.warn("Pytanie dnia się nie wczytało", e));
    return () => {
      gone = true;
    };
    // Pytanie wybieramy raz na wejście; własna odpowiedź nie może go podmienić.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const topic = useMemo(
    () => topics.find((t) => t.id === saved?.topicId) ?? null,
    [topics, saved?.topicId]
  );
  if (!uid || !question || !saved || !topic) return null;

  const vault = vaults.find((v) => v.id === topic.vaultId);
  const vaultName = vault?.name ?? "";
  const right = Number(question.correctAnswer);
  const picked = saved.picked;
  const answered = picked !== null;
  const isSpotError = question.type === "spot_error";

  function answer(i: number) {
    if (!uid || !question || !topic || !saved || answered) return;
    const { effect, saved: write } = commitSingleAnswer({
      userId: uid,
      answer: {
        questionId: question.id,
        topicId: topic.id,
        answer: String(i),
        verdict: i === right ? "correct" : "wrong",
        timeTaken: 0,
      },
      question,
      vaultName,
      entry,
    });
    write.catch((e) => {
      console.error("Pytanie dnia nie zapisało się", e);
      setFailed(true);
    });
    const next = { ...saved, picked: i, note: errataEffectText(effect) };
    writeSaved(uid, next);
    setSaved(next);
  }

  return (
    <section className="qod">
      <div className="section-head">
        <h2 className="section-title">Pytanie dnia</h2>
      </div>
      <div className="slip">
        <p className="meta qod-topic">
          <VaultIcon name={vault?.icon ?? ""} className="row-icon w-6 h-6" />
          <span>
            {vaultName}, {tidy(topic.title)}
          </span>
        </p>
        <h3 className="qod-text">
          {isSpotError ? SPOT_ERROR_HEADING : tidy(question.text)}
        </h3>
        {isSpotError && <p className="qod-quote">{tidy(question.text)}</p>}

        <ul className="qod-options">
          {optionOrder(question, saved.day).map((i, position) => {
            const state = !answered
              ? ""
              : i === right
              ? "is-right"
              : i === picked
              ? "is-wrong"
              : "is-idle";
            return (
              <li key={i}>
                <button
                  type="button"
                  className={`qod-option ${state}`}
                  onClick={() => answer(i)}
                  disabled={answered}
                >
                  <span className="qod-letter" aria-hidden>
                    {OPTION_LETTERS[position]}
                  </span>
                  <span>{tidy(question.options![i]!)}</span>
                  {state === "is-right" && <Check className="w-5 h-5" aria-label="poprawna" />}
                  {state === "is-wrong" && <X className="w-5 h-5" aria-label="twoja, błędna" />}
                </button>
              </li>
            );
          })}
        </ul>

        <div role="status">
          {answered && (
            <div className="qod-note">
              <p>
                <b>
                  {picked === right
                    ? "Tak. To samo."
                    : question.explanation
                      ? "Nie. Tu jest sedno:"
                      : "Nie."}
                </b>{" "}
                {question.explanation && tidy(question.explanation)}
              </p>
              {saved.note && <p className="meta mt-2">{saved.note}</p>}
              {failed && (
                <p className="field-error mt-2">
                  Odpowiedź się nie zapisała. Sprawdź połączenie i odśwież stronę.
                </p>
              )}
              <Link href={topicRoute(topic.id)} className="text-link mt-3">
                Powtórz cały temat
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
