/** Niedokończona sesja zapamiętana na urządzeniu: odświeżenie albo zamknięcie
 *  karty nie zabiera postępu, a pulpit może zaproponować powrót. */

import type { SessionAnswer } from "./session-outcome";
import type { SessionMode } from "./types";

export type SessionPhase = "intro" | "theory" | "test" | "result";

export interface SavedAnswer extends SessionAnswer {
  /** uwaga do pytania otwartego z oceny AI */
  feedback: string | null;
  /** odpowiedź już zapisana w bazie; po tym nie można jej zmienić */
  committed: boolean;
}

export interface SavedSession {
  v: 2;
  uid: string;
  sessionId: string;
  /** adres, pod którym sesja się toczy; po nim rozpoznajemy, że to ta sama */
  route: string;
  mode: SessionMode;
  title: string;
  topicIds: string[];
  /** pytania w ustalonej kolejności, żeby odświeżenie niczego nie przetasowało */
  questionIds: string[];
  phase: SessionPhase;
  answers: SavedAnswer[];
  startedAt: number;
  /** sekundy z sesją na ekranie */
  activeSec: number;
  savedAt: number;
}

/** Sesja starsza niż to jest porzucona. Zapisane odpowiedzi zostają w historii,
 *  a temat po prostu dalej czeka w kolejce. */
export const RESUME_TTL_MS = 6 * 60 * 60 * 1000;

const VERSION = 2 as const;

function keyFor(uid: string): string {
  return `lv:active-session:${uid}`;
}

export function loadSavedSession(uid: string): SavedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(keyFor(uid));
    if (!raw) return null;
    const s = JSON.parse(raw) as SavedSession;
    if (s?.v !== VERSION || s.uid !== uid) return null;
    if (!Array.isArray(s.questionIds) || !Array.isArray(s.answers)) return null;
    return s;
  } catch {
    return null;
  }
}

export function saveSession(s: SavedSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyFor(s.uid), JSON.stringify(s));
  } catch {
    // brak miejsca albo tryb prywatny: sesja działa, tylko bez wznawiania
  }
}

export function clearSavedSession(uid: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(keyFor(uid));
  } catch {
    // j.w.
  }
}

/** Czy jest do czego wracać: test zaczęty, niedokończony i świeży. `route`
 *  zawęża do jednej sesji; null pyta o jakąkolwiek (karta na pulpicie). */
export function isResumable(
  saved: SavedSession | null,
  route: string | null,
  now: number = Date.now()
): saved is SavedSession {
  if (!saved) return false;
  if (route !== null && saved.route !== route) return false;
  if (now - saved.savedAt > RESUME_TTL_MS) return false;
  if (saved.phase !== "test") return false;
  return saved.answers.length > 0 && saved.questionIds.length > 0;
}

/** Pierwsze pytanie do pokazania: nierozstrzygnięte albo rozstrzygnięte, ale
 *  jeszcze niezapisane (wtedy wracamy na jego werdykt, nie pytamy drugi raz). */
export function resumeIndex(saved: SavedSession): number {
  const open = saved.answers.findIndex((a) => !a.committed);
  return open === -1 ? saved.answers.length : open;
}

export interface SessionParams {
  topicId: string | null;
  mode: SessionMode;
  vaultSlug: string | null;
  limit: number | null;
}

const MODES: readonly SessionMode[] = ["mix", "errors", "vault", "topic"];

export function parseSessionParams(q: { get(name: string): string | null }): SessionParams {
  const limit = Number.parseInt(q.get("limit") ?? "", 10);
  return {
    topicId: q.get("topic") || null,
    mode: MODES.find((m) => m === q.get("mode")) ?? "mix",
    vaultSlug: q.get("vault") || null,
    limit: Number.isFinite(limit) && limit > 0 ? limit : null,
  };
}

/** Jeden zapis adresu dla tej samej sesji, niezależnie od kolejności parametrów. */
export function sessionRoute(p: SessionParams): string {
  const q = new URLSearchParams();
  if (p.topicId) q.set("topic", p.topicId);
  else {
    q.set("mode", p.mode);
    if (p.vaultSlug) q.set("vault", p.vaultSlug);
  }
  if (p.limit) q.set("limit", String(p.limit));
  return `/study/session/new?${q.toString()}`;
}
