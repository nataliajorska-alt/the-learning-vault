import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRESETS } from "@/app/admin/preset/presets";
import { STARTER_VAULTS } from "@/lib/starter-library";
import {
  plateSequence,
  printCaption,
  printFor,
  PRINTS,
  wholePlate,
  type Print,
} from "@/lib/prints";

const DIR = join(process.cwd(), "public/prints");
const ALL = Object.entries(PRINTS) as [string, Print][];

/** Wymiary zapisane w pliku AVIF: skrzynka „ispe", po niej wersja, szerokość i wysokość. */
function avifSize(file: string): [number, number] {
  const bytes = readFileSync(join(DIR, file));
  const at = bytes.indexOf("ispe");
  return [bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 12)];
}

describe("ryciny", () => {
  it("ma je każda sekcja z biblioteki, a własna dostaje pracownię uczonego", () => {
    const sections = [
      ...STARTER_VAULTS.map((v) => v.slug),
      ...PRESETS.map((p) => p.vaultSlug),
    ];
    expect([...new Set(sections)].filter((slug) => !(slug in PRINTS))).toEqual([]);
    expect(printFor("ceramika")).toBe(PRINTS.studio);
    expect(printFor(undefined)).toBe(PRINTS.studio);
  });

  it("podają wymiary zgodne z plikiem, bo na nich stoi układ strony", () => {
    const wrong = ALL.flatMap(([, p]) => p.frames).flatMap((f) => {
      const [w, h] = avifSize(f.file);
      return w === f.w && h === f.h ? [] : [`${f.file}: jest ${w}×${h}, wpisano ${f.w}×${f.h}`];
    });
    expect(wrong).toEqual([]);
  });

  it("nie zostawiają plików, których nikt nie pokazuje", () => {
    const used = new Set(ALL.flatMap(([, p]) => p.frames.map((f) => f.file)));
    expect(readdirSync(DIR).filter((f) => !used.has(f))).toEqual([]);
  });

  it("mają autora, tytuł, opis każdego kadru i kadr na pas", () => {
    for (const [slug, p] of ALL) {
      expect(p.frames[p.band.frame], slug).toBeDefined();
      for (const text of [p.author, p.title, p.year, ...p.frames.map((f) => f.alt)]) {
        expect(text.trim().length, slug).toBeGreaterThan(3);
        expect(text, slug).not.toMatch(/—/);
      }
    }
  });
});

describe("plateSequence", () => {
  it("pokazuje kolejne kadry sekcji, także gdy pytania się przeplatają", () => {
    const files = plateSequence(["es", "art", "es", "es", "art", "es"]).map((p) => p.frame.file);
    expect(files).toEqual([
      "es.avif",
      "art.avif",
      "es-2.avif",
      "es-3.avif",
      "art-2.avif",
      "es.avif",
    ]);
  });

  it("po stronie wstępnej z całą planszą zaczyna od zbliżenia", () => {
    expect(plateSequence(["phil", "phil"], 1).map((p) => p.frame.file)).toEqual([
      "phil-2.avif",
      "phil-3.avif",
    ]);
  });
});

describe("printCaption", () => {
  it("odróżnia całą planszę od fragmentu", () => {
    const [whole, detail] = plateSequence(["lit", "lit"]);
    expect(whole).toEqual(wholePlate(PRINTS.lit));
    expect(printCaption(whole!)).toBe("Rembrandt, „Jan Six”, 1647");
    expect(printCaption(detail!)).toBe("Rembrandt, „Jan Six”, fragment, 1647");
    // strona 404 powstaje na serwerze i dostaje dane w kopii
    expect(printCaption(structuredClone(whole!))).toBe(printCaption(whole!));
  });
});
