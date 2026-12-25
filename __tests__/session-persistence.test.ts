import { describe, it, expect } from "vitest";
import {
  isResumable,
  parseSessionParams,
  RESUME_TTL_MS,
  resumeIndex,
  sessionRoute,
  type SavedAnswer,
  type SavedSession,
} from "@/lib/session-persistence";

const NOW = 1_700_000_000_000;
const MIX = "/study/session/new?mode=mix";

const answer = (questionId: string, committed = true): SavedAnswer => ({
  questionId,
  topicId: "t1",
  answer: "0",
  verdict: "correct",
  timeTaken: 4,
  feedback: null,
  committed,
});

function saved(over: Partial<SavedSession> = {}): SavedSession {
  return {
    v: 2,
    uid: "u1",
    sessionId: "s1",
    route: MIX,
    mode: "mix",
    title: "Miks dnia",
    topicIds: ["t1"],
    questionIds: ["q1", "q2", "q3"],
    phase: "test",
    answers: [answer("q1")],
    startedAt: NOW,
    activeSec: 40,
    savedAt: NOW,
    ...over,
  };
}

describe("isResumable", () => {
  it("nic zapisanego → nie ma do czego wracać", () => {
    expect(isResumable(null, MIX, NOW)).toBe(false);
  });
  it("ta sama sesja, świeża → wraca", () => {
    expect(isResumable(saved(), MIX, NOW + RESUME_TTL_MS)).toBe(true);
  });
  it("po sześciu godzinach jest porzucona", () => {
    expect(isResumable(saved(), MIX, NOW + RESUME_TTL_MS + 1)).toBe(false);
  });
  it("inny adres zaczyna nową sesję, ale pulpit pyta o jakąkolwiek", () => {
    expect(isResumable(saved(), "/study/session/new?topic=t9", NOW)).toBe(false);
    expect(isResumable(saved(), null, NOW)).toBe(true);
  });
  it("bez ani jednej odpowiedzi nie ma czego wznawiać", () => {
    expect(isResumable(saved({ answers: [] }), MIX, NOW)).toBe(false);
  });
  it("zakończona sesja nie wraca", () => {
    expect(isResumable(saved({ phase: "result" }), MIX, NOW)).toBe(false);
  });
});

describe("resumeIndex", () => {
  it("wraca na pierwsze pytanie bez odpowiedzi", () => {
    expect(resumeIndex(saved({ answers: [answer("q1"), answer("q2")] }))).toBe(2);
  });
  it("wraca na werdykt, który nie zdążył się zapisać", () => {
    expect(resumeIndex(saved({ answers: [answer("q1"), answer("q2", false)] }))).toBe(1);
  });
});

describe("sessionRoute", () => {
  const base = { topicId: null, mode: "mix" as const, vaultSlug: null, limit: null };
  it("ten sam temat to ta sama sesja bez względu na tryb w adresie", () => {
    expect(sessionRoute({ ...base, topicId: "t1" })).toBe(
      sessionRoute({ ...base, topicId: "t1", mode: "topic" })
    );
  });
  it("rozróżnia sekcję i limit", () => {
    expect(sessionRoute({ ...base, mode: "vault", vaultSlug: "es" })).toBe("/study/session/new?mode=vault&vault=es");
    expect(sessionRoute({ ...base, limit: 3 })).toBe("/study/session/new?mode=mix&limit=3");
    expect(sessionRoute(base)).toBe(MIX);
  });
});

describe("parseSessionParams", () => {
  const parse = (q: string) => parseSessionParams(new URLSearchParams(q));
  it("czyta temat, tryb, sekcję i limit", () => {
    expect(parse("topic=t1")).toEqual({ topicId: "t1", mode: "mix", vaultSlug: null, limit: null });
    expect(parse("mode=vault&vault=es")).toMatchObject({ mode: "vault", vaultSlug: "es" });
    expect(parse("mode=mix&limit=3")).toMatchObject({ mode: "mix", limit: 3 });
  });
  it("śmieci w adresie dają zwykły miks dnia", () => {
    expect(parse("mode=xyz&limit=-4")).toEqual({ topicId: null, mode: "mix", vaultSlug: null, limit: null });
    expect(parse("limit=abc")).toMatchObject({ limit: null });
  });
  it("adres i parametry zamieniają się w obie strony", () => {
    for (const q of ["topic=t1", "topic=t1&limit=3", "mode=mix", "mode=vault&vault=es", "mode=mix&limit=3"]) {
      expect(sessionRoute(parse(q))).toBe(`/study/session/new?${q}`);
    }
  });
});
