/** Które tematy mają na tym urządzeniu komplet pytań. Pamięć Firestore bywa
 *  wybrakowana (np. jedno pytanie pobrane na potrzeby Erraty), a zapytana bez
 *  sieci oddaje to, co ma, jakby niczego nie brakowało. */

const key = (uid: string) => `lv:topics-on-device:${uid}`;

function read(uid: string): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key(uid)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markTopicOnDevice(uid: string, topicId: string): void {
  const ids = read(uid);
  if (ids.includes(topicId)) return;
  try {
    window.localStorage.setItem(key(uid), JSON.stringify([...ids, topicId]));
  } catch {
    // bez pamięci przeglądarki temat bez sieci po prostu się nie otworzy
  }
}

export function topicsOnDevice(uid: string): number {
  return read(uid).length;
}

export function isTopicOnDevice(uid: string, topicId: string): boolean {
  return read(uid).includes(topicId);
}
