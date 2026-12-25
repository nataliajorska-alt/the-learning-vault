/** Co „Dziś" ma do powiedzenia: skład sesji, przycisk startu i zdanie o passie. */

import { plPlural } from "./plural";
import { printFor, type Print } from "./prints";
import { buildQueue, toMillis } from "./queue";
import { estimateMinutes, pickMixTopics, questionsPerTopic } from "./study-plan";
import { dayGap, effectiveStreakWithGrace, nextMilestone } from "./streak";
import type { SalonPhrase, Topic } from "./types";

export const MIX_ROUTE = "/study/session/new?mode=mix";
export const MINIMUM_ROUTE = "/study/session/new?mode=mix&limit=3";

export function topicRoute(topicId: string): string {
  return `/study/session/new?topic=${encodeURIComponent(topicId)}`;
}

export interface TodayPlan {
  reviews: number;
  fresh: number;
  start: { href: string; label: string; detail: string } | null;
  /** dokładnie te tematy, które otworzy przycisk startu */
  lineup: Topic[];
  /** następny nieotwarty temat, gdy `lineup` to powtórki */
  freshNext: Topic | null;
  /** najbliższa powtórka przed terminem, gdy na dziś nic nie ma */
  upcoming: Topic | null;
}

export function todayPlan(topics: readonly Topic[], now = Date.now()): TodayPlan {
  const { reviews, fresh } = buildQueue(topics, now);
  const base = {
    reviews: reviews.length,
    fresh: fresh.length,
    freshNext: reviews.length > 0 ? fresh[0] ?? null : null,
    upcoming: null,
  };

  if (reviews.length > 1) {
    const lineup = pickMixTopics(topics, now);
    const questions = lineup.length * questionsPerTopic(lineup.length);
    return {
      ...base,
      lineup,
      start: {
        href: MIX_ROUTE,
        label: "Zacznij miks",
        detail: `${questions} ${plPlural(questions, "pytanie", "pytania", "pytań")} z ${lineup.length} tematów, około ${estimateMinutes(questions)} min`,
      },
    };
  }
  if (reviews.length === 1) {
    return {
      ...base,
      lineup: reviews,
      start: {
        href: topicRoute(reviews[0]!.id),
        label: "Zacznij powtórkę",
        detail: "Jeden temat, kilka minut",
      },
    };
  }
  if (fresh.length > 0) {
    return {
      ...base,
      lineup: fresh.slice(0, 5),
      start: {
        href: topicRoute(fresh[0]!.id),
        label: "Otwórz nowy temat",
        detail: "Najpierw krótka teoria, potem pierwszy test",
      },
    };
  }
  const upcoming =
    [...topics].sort((a, b) => toMillis(a.nextReview) - toMillis(b.nextReview))[0] ?? null;
  return { ...base, lineup: [], start: null, upcoming };
}

export interface StreakSource {
  streak?: number;
  lastStudyAt?: unknown;
  lastActiveAt?: unknown;
  lastGraceAt?: unknown;
}

const days = (n: number) => `${n} ${plPlural(n, "dzień", "dni", "dni")}`;

/** Passa z tego samego wzoru, którym domyka się sesję. */
export function currentStreak(user: StreakSource | null, now = Date.now()): number {
  if (!user) return 0;
  const last = toMillis(user.lastStudyAt ?? user.lastActiveAt);
  const grace = toMillis(user.lastGraceAt);
  return effectiveStreakWithGrace(
    last ? new Date(last) : null,
    user.streak ?? 0,
    grace ? new Date(grace) : null,
    new Date(now)
  );
}

/** Jedno zdanie o passie: stan i co z nim dziś zrobić. */
export function streakLine(user: StreakSource | null, now = Date.now()): string {
  const streak = currentStreak(user, now);
  if (streak <= 0) return "Dzisiejsza sesja zacznie nową passę.";

  const gap = dayGap(
    new Date(toMillis(user?.lastStudyAt ?? user?.lastActiveAt)),
    new Date(now)
  );
  if (gap <= 0) {
    const next = nextMilestone(streak);
    const left = next ? next - streak : null;
    const near =
      left !== null && left <= 5
        ? ` Do ${next} brakuje ${left === 1 ? "jednego dnia" : `${left} dni`}.`
        : "";
    return `Passa: ${days(streak)}, dzisiejszy już zaliczony.${near}`;
  }
  if (gap === 1) return `Passa: ${days(streak)}. Dzisiejsza sesja ją przedłuży.`;
  return `Passa: ${days(streak)}. Wczoraj wypadło, ale jedno wolne w tygodniu jej nie przerywa. Dziś ją przedłuż.`;
}

/** Numer dnia w lokalnym kalendarzu: ten sam od rana do nocy, jutro o jeden większy. */
function localDay(now: number): number {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Rycina na dziś. Jutro przyjdzie następna z sekcji, które stoją na półce. */
export function printOfDay(slugs: readonly string[], now = Date.now()): Print {
  const prints = [...new Set(slugs.map(printFor))];
  return prints[localDay(now) % prints.length] ?? printFor(undefined);
}

/** Temat rozmowy na dziś. Ten sam od rana do nocy, a w kolejnych dniach
 *  przychodzą po kolei wszystkie, które mają zdania do Salonu. */
export function salonTopicOfDay(
  topics: readonly Topic[],
  phrases: readonly SalonPhrase[],
  now = Date.now()
): { topic: Topic; phrase: SalonPhrase } | null {
  const pairs = phrases
    .flatMap((phrase) => {
      const topic = topics.find((t) => t.id === phrase.topicId);
      return topic ? [{ topic, phrase }] : [];
    })
    .sort((a, b) => a.phrase.id.localeCompare(b.phrase.id));
  if (pairs.length === 0) return null;
  return pairs[localDay(now) % pairs.length]!;
}
