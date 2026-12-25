import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { PRESETS } from "@/app/admin/preset/presets";
import { STARTER_TOPICS, STARTER_VAULTS } from "@/lib/starter-library";
import { draftFromPayload, draftProblem, questionProblem } from "@/lib/topic-draft";
import { isClosed } from "@/lib/question-format";

/** Lekcje dopisuje się ręcznie do bardzo długiego pliku, więc literówkę w numerze
 *  odpowiedzi albo w ścieżce obrazu łatwiej złapać tutaj niż w trakcie nauki. */
describe("gotowe lekcje", () => {
  it("mają unikalne identyfikatory", () => {
    const seen = new Set<string>();
    const repeated = PRESETS.filter((p) => seen.size === seen.add(p.slug).size);
    expect(repeated.map((p) => p.slug)).toEqual([]);
  });

  it("mają komplet treści i pytań", () => {
    const problems = PRESETS.flatMap((p) => {
      const draft = draftFromPayload(p.payload);
      const found = [
        draftProblem(draft)?.text,
        p.payload.summary.trim() ? null : "brak streszczenia",
        p.payload.theory.trim() ? null : "brak teorii",
        ...draft.questions.map((q, i) => {
          const problem = questionProblem(q);
          return problem && `pytanie ${i + 1}: ${problem}`;
        }),
        ...p.payload.questions.map((q, i) =>
          isClosed(q) && typeof q.correctAnswer !== "number"
            ? `pytanie ${i + 1}: numer odpowiedzi nie jest liczbą`
            : null
        ),
      ].filter(Boolean);
      return found.map((f) => `${p.slug}: ${f}`);
    });
    expect(problems).toEqual([]);
  });

  it("wskazują obrazy, które istnieją", () => {
    const missing = PRESETS.filter(
      (p) =>
        p.payload.imageUrl?.startsWith("/") &&
        !existsSync(join(process.cwd(), "public", p.payload.imageUrl))
    );
    expect(missing.map((p) => `${p.slug}: ${p.payload.imageUrl}`)).toEqual([]);
  });

  it("trafiają do znanej sekcji albo przynoszą własną", () => {
    const known = new Set(STARTER_VAULTS.map((v) => v.slug));
    const lost = PRESETS.filter((p) => !known.has(p.vaultSlug) && !p.vaultMeta);
    expect(lost.map((p) => `${p.slug} (${p.vaultSlug})`)).toEqual([]);
  });
});

/** Opcje przychodzą na ekran przetasowane, a najdłuższa kusi, żeby kliknąć ją
 *  bez czytania. Reszta szczegółów należy do wyjaśnienia. */
describe("pytania z opcjami nie podpowiadają odpowiedzi", () => {
  const closed = PRESETS.flatMap((p) =>
    p.payload.questions.flatMap((q, i) => (isClosed(q) ? [{ ...q, at: `${p.slug}[${i}]` }] : []))
  );
  const spotError = closed.filter((q) => q.type === "spot_error");
  const saysFine = (o: string) => /^wszystko (OK|się zgadza)$/.test(o);
  /** o ile znaków dobra opcja „wskaż błąd" przerasta najdłuższą fałszywą */
  const lead = (q: (typeof closed)[number]) => {
    const right = Number(q.correctAnswer);
    const wrong = q.options!.filter((o, i) => i !== right && !saysFine(o));
    return q.options![right]!.length - Math.max(...wrong.map((o) => o.length));
  };

  it("dobra opcja „wskaż błąd” nie wystaje długością", () => {
    expect(spotError.filter((q) => lead(q) > 12).map((q) => `${q.at}: +${lead(q)}`)).toEqual([]);
  });
  it("„klikam najdłuższą” trafia w „wskaż błąd” nie częściej niż ślepy traf", () => {
    expect(spotError.filter((q) => lead(q) > 0).length / spotError.length).toBeLessThan(1 / 3);
  });
  it("„wszystko OK” pada najwyżej raz i zawsze tymi samymi słowami", () => {
    const loose = spotError.filter(
      (q) =>
        q.options!.filter(saysFine).length > 1 ||
        q.options!.some((o) => /^(wszystko (?!źle)|nic,|jest ok|ok$)/i.test(o) && !saysFine(o))
    );
    expect(loose.map((q) => q.at)).toEqual([]);
  });
  it("wyjaśnienie nie liczy opcji, bo ich kolejność się zmienia", () => {
    const counts = /((pierwsz|drug|trzeci|czwart|ostatni)[aąie]+ (opcj|odpowied)|obie pierwsze)/i;
    expect(closed.filter((q) => counts.test(q.explanation)).map((q) => q.at)).toEqual([]);
  });
});

describe("zestaw startowy", () => {
  it("ma komplet pytań w istniejących sekcjach", () => {
    const known = new Set(STARTER_VAULTS.map((v) => v.slug));
    for (const t of STARTER_TOPICS) {
      expect(known.has(t.vaultSlug)).toBe(true);
      expect(draftProblem(draftFromPayload({ ...t, salon: t.salon ?? null }))).toBeNull();
    }
  });
});
