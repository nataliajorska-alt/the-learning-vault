"use client";

import Link from "next/link";
import { ZoomTrigger } from "@/components/ui/Lightbox";
import { reviewDateLabel, topicQueueReason } from "@/lib/learning-copy";
import { displayStatus, isReviewDue, type DisplayStatus } from "@/lib/queue";
import { MASTERY_STREAK, nextCorrectMasters } from "@/lib/spaced-repetition";
import { topicRoute } from "@/lib/today";
import { tidy } from "@/lib/typography";
import type { Topic } from "@/lib/types";

const TAG_CLASS: Record<DisplayStatus, string> = {
  new: "is-new",
  due: "is-due",
  hard: "is-hard",
  scheduled: "",
  mastered: "is-mastered",
};

function statusText(topic: Topic, status: DisplayStatus): string {
  const when = reviewDateLabel(topic.nextReview);
  switch (status) {
    case "new":
      return "Nowy";
    case "hard":
      return isReviewDue(topic) ? "Trudny, czeka dziś" : `Trudny, wraca ${when}`;
    case "due":
      return topicQueueReason(topic).replace(/\.$/, "");
    case "mastered":
      return `Opanowany, wraca ${when}`;
    case "scheduled":
      return `Wraca ${when}`;
  }
}

/** Karta katalogowa tematu: co to jest, jak idzie i co można z nim zrobić. */
export function TopicCard({ topic, slug }: { topic: Topic; slug: string }) {
  const status = displayStatus(topic);
  const streak = Math.min(topic.correctStreak ?? 0, MASTERY_STREAK);
  const accuracy =
    topic.totalAttempts > 0
      ? Math.round((topic.totalCorrect / topic.totalAttempts) * 100)
      : null;

  return (
    <li className={`slip topic-card ${topic.imageUrl ? "has-image" : ""}`}>
      <div className="topic-card-main">
        <h3 className="topic-card-title">
          <Link href={topicRoute(topic.id)}>{tidy(topic.title)}</Link>
        </h3>
        {topic.summary && <p className="topic-card-text">{tidy(topic.summary)}</p>}
      </div>
      {topic.imageUrl && (
        <div className="topic-card-image">
          <ZoomTrigger src={topic.imageUrl} caption={topic.imageCaption ?? topic.title}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={topic.imageUrl} alt={topic.imageCaption || topic.title} loading="lazy" />
          </ZoomTrigger>
        </div>
      )}
      <div className="topic-card-state">
        <span className={`tag ${TAG_CLASS[status]}`}>{statusText(topic, status)}</span>
        {accuracy !== null && <span className="meta">{accuracy}% trafnych</span>}
        {status !== "new" && status !== "mastered" && (
          <span className="topic-card-streak">
            <span className="pips" aria-hidden>
              {Array.from({ length: MASTERY_STREAK }, (_, i) => (
                <i key={i} className={i < streak ? "is-on" : ""} />
              ))}
            </span>
            <span className="meta">
              {topic.status === "mastered"
                ? "Opanowany"
                : nextCorrectMasters(topic)
                ? "Jeszcze jedna udana do opanowania"
                : `${streak} z ${MASTERY_STREAK} udanych z rzędu`}
            </span>
          </span>
        )}
      </div>
      <div className="topic-card-actions">
        <Link href={topicRoute(topic.id)} className="text-link">
          {status === "new" ? "Zacznij" : "Powtórz"}
          <span className="sr-only">: {topic.title}</span>
        </Link>
        <Link href={`/czytelnia/${topic.id}`} className="text-link">
          Czytaj teorię
          <span className="sr-only">: {topic.title}</span>
        </Link>
        <Link href={`/vaults/${slug}/${topic.id}`} className="text-link">
          Edytuj
          <span className="sr-only">: {topic.title}</span>
        </Link>
      </div>
    </li>
  );
}
