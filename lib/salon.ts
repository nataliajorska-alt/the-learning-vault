/** Salon: ćwiczenie opowiadania o tym, co się wie. Czyste wyliczenia, bez Firestore. */

import { daysFromToday, toMillis } from "./queue";
import type { SalonPhrase, Topic, Vault } from "./types";

export interface SalonEntry {
  topic: Topic;
  phrase: SalonPhrase;
  vault: Vault;
}

/** Tematy ze zdaniami do Salonu. Najpierw te, na które kolej: nigdy niećwiczone,
 *  potem ćwiczone najdawniej. */
export function salonEntries(
  topics: readonly Topic[],
  phrases: readonly SalonPhrase[],
  vaults: readonly Vault[]
): SalonEntry[] {
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const vaultById = new Map(vaults.map((v) => [v.id, v]));
  return phrases
    .flatMap((phrase): SalonEntry[] => {
      const topic = topicById.get(phrase.topicId);
      const vault = topic && vaultById.get(topic.vaultId);
      return topic && vault ? [{ topic, phrase, vault }] : [];
    })
    .sort(
      (a, b) =>
        toMillis(a.topic.lastShownInSalon) - toMillis(b.topic.lastShownInSalon) ||
        a.vault.order - b.vault.order ||
        a.topic.title.localeCompare(b.topic.title, "pl")
    );
}

export function practicedToday(topic: Topic, now = Date.now()): boolean {
  return (
    toMillis(topic.lastShownInSalon) > 0 && daysFromToday(topic.lastShownInSalon, now) === 0
  );
}

/** „około 20 sekund": tyle trwa powiedzenie tego spokojnie na głos. */
export function speakingTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const seconds = Math.max(5, Math.round(words / 2.2 / 5) * 5);
  if (seconds < 60) return `około ${seconds} sekund`;
  const minutes = Math.round(seconds / 30) / 2;
  if (minutes === 1) return "około minuty";
  return minutes === 1.5 ? "około półtorej minuty" : `około ${Math.round(minutes)} minut`;
}
