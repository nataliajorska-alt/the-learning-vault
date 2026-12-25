import { daysFromToday, displayStatus, toMillis, DISPLAY_STATUS_LABEL } from "./queue";
import { plPlural } from "./plural";
import type { Topic } from "./types";

/** Termin powtórki po ludzku: „dziś", „jutro", „za 5 dni", „14 lut". */
export function reviewDateLabel(value: unknown, now = Date.now()): string {
  const ms = toMillis(value);
  if (!ms) return "dziś";
  const diff = daysFromToday(value, now);
  if (diff <= -2) return `${-diff} dni temu`;
  if (diff === -1) return "wczoraj";
  if (diff === 0) return "dziś";
  if (diff === 1) return "jutro";
  if (diff < 7) return `za ${diff} dni`;
  const target = new Date(ms);
  return target.toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    // rok pokazujemy dopiero, gdy bez niego data byłaby dwuznaczna
    ...(target.getFullYear() !== new Date(now).getFullYear()
      ? { year: "numeric" as const }
      : {}),
  });
}

/** Jedno zdanie: dlaczego ten temat jest teraz w kolejce. */
export function topicQueueReason(topic: Topic, now = Date.now()): string {
  switch (displayStatus(topic, now)) {
    case "new":
      return "Nowy temat. Najpierw teoria, potem pierwszy test.";
    case "hard":
      return "Trudny temat: ponad połowa odpowiedzi była błędna, więc wraca częściej.";
    case "mastered":
    case "scheduled":
      return `Powtórka wypada ${reviewDateLabel(topic.nextReview, now)}, więc ta sesja jest nadprogramowa. Odstęp się nie wydłuży, tylko policzy od dziś.`;
    case "due": {
      const late = -daysFromToday(topic.nextReview, now);
      if (!toMillis(topic.nextReview) || late <= 0) return "Powtórka wypada dziś.";
      if (late === 1) return "Powtórka czeka od wczoraj.";
      return `Powtórka czeka od ${late} dni.`;
    }
  }
}

/** Skrót do listy: „trudny", „od 3 dni", „na dziś", „nowy". */
export function dueLabel(topic: Topic, now = Date.now()): string {
  const status = displayStatus(topic, now);
  if (status === "new") return "nowy";
  if (status === "hard") return "trudny";
  if (status !== "due") return reviewDateLabel(topic.nextReview, now);
  const late = -daysFromToday(topic.nextReview, now);
  if (!toMillis(topic.nextReview) || late <= 0) return "na dziś";
  return late === 1 ? "od wczoraj" : `od ${late} dni`;
}

export function topicStatusLabel(topic: Topic, now = Date.now()): string {
  return DISPLAY_STATUS_LABEL[displayStatus(topic, now)].toLowerCase();
}

/** „3 powtórki", „1 nowy temat", „5 powtórek i 2 nowe tematy" */
export function queueSummary(reviews: number, fresh: number): string {
  const parts: string[] = [];
  if (reviews > 0) {
    parts.push(`${reviews} ${plPlural(reviews, "powtórka", "powtórki", "powtórek")}`);
  }
  if (fresh > 0) {
    parts.push(
      `${fresh} ${plPlural(fresh, "nowy temat", "nowe tematy", "nowych tematów")}`
    );
  }
  return parts.join(" i ");
}
