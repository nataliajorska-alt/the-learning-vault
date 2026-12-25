import { describe, it, expect } from "vitest";
import { parseTheory, splitForSpread, theoryToSpeech } from "@/lib/theory-format";
import { PRESETS } from "@/app/admin/preset/presets";

describe("parseTheory", () => {
  it("rozpoznaje akapity, nagłówek listy i punkty", () => {
    expect(
      parseTheory("Wstęp w jednym\nzdaniu.\n\nNajważniejsze fakty:\n— pierwszy\n— drugi\n\nKoniec.")
    ).toEqual([
      { kind: "p", text: "Wstęp w jednym zdaniu." },
      { kind: "heading", text: "Najważniejsze fakty" },
      { kind: "ul", items: ["pierwszy", "drugi"] },
      { kind: "p", text: "Koniec." },
    ]);
  });
  it("numeracja z przerwą zaczyna się od właściwego numeru", () => {
    expect(parseTheory("1. raz\n2. dwa\n\nKomentarz.\n\n3) trzy")).toEqual([
      { kind: "ol", items: ["raz", "dwa"], start: 1 },
      { kind: "p", text: "Komentarz." },
      { kind: "ol", items: ["trzy"], start: 3 },
    ]);
  });
  it("myślnik w środku zdania i liczba z kropką nie robią listy", () => {
    expect(parseTheory("Camus — inaczej niż Sartre — wybiera bunt.")).toEqual([
      { kind: "p", text: "Camus — inaczej niż Sartre — wybiera bunt." },
    ]);
    expect(parseTheory("Rok 1885. Nuenen.")[0]!.kind).toBe("p");
  });
  it("pusty tekst daje pustą listę", () => {
    expect(parseTheory("")).toEqual([]);
    expect(parseTheory("  \n\n ")).toEqual([]);
  });
  it("w żadnej z gotowych lekcji nie gubi ani jednego słowa", () => {
    const words = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ");
    for (const { slug, payload } of PRESETS) {
      const out = parseTheory(payload.theory)
        .map((b) => (b.kind === "ol" ? b.items.map((t, i) => `${b.start + i} ${t}`).join(" ") : b.kind === "ul" ? b.items.join(" ") : b.text))
        .join(" ");
      expect(words(out), slug).toEqual(words(payload.theory));
    }
  });
});

describe("splitForSpread", () => {
  const p = (n: number) => ({ kind: "p" as const, text: "x".repeat(n) });
  it("dzieli mniej więcej po równo i niczego nie gubi", () => {
    const blocks = [p(300), p(300), p(300), p(300)];
    const [l, r] = splitForSpread(blocks);
    expect(l).toHaveLength(2);
    expect([...l, ...r]).toEqual(blocks);
  });
  it("ilustracja po prawej przesuwa tekst na lewą stronę", () => {
    const [l] = splitForSpread([p(300), p(300), p(300), p(300)], 900);
    expect(l.length).toBeGreaterThan(2);
  });
  it("nie zostawia nagłówka osieroconego na dole strony", () => {
    const [l, r] = splitForSpread([p(200), { kind: "heading", text: "Fakty" }, { kind: "ul", items: ["a".repeat(200)] }]);
    expect(l[l.length - 1]!.kind).not.toBe("heading");
    expect(r[0]!.kind).toBe("heading");
  });
  it("lewa strona nigdy nie jest pusta", () => {
    expect(splitForSpread([p(900)])).toEqual([[p(900)], []]);
    expect(splitForSpread([])).toEqual([[], []]);
  });
});

it("theoryToSpeech łączy punkty w zdania", () => {
  expect(theoryToSpeech(parseTheory("Wstęp.\n\nFakty:\n— raz\n— dwa"))).toBe("Wstęp. Fakty. raz. dwa");
});
