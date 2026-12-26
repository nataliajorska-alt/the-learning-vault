import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/public/manifest.json";

const read = (path: string) => readFileSync(join(process.cwd(), path));
const LAYOUT = [...read("app/layout.tsx").toString().matchAll(/\/icons\/[\w.-]+/g)].map(([p]) => p);

/** Nagłówek PNG: szerokość, wysokość i rodzaj koloru (6 to obraz z przezroczystością). */
function png(src: string) {
  const bytes = read(`public${src}`);
  return { size: `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`, alpha: bytes[25] === 6 };
}

describe("ikona aplikacji", () => {
  it("ma w manifeście pliki w podanych rozmiarach i osobny dla okrągłej maski Androida", () => {
    for (const { src, sizes } of manifest.icons) expect(png(src).size, src).toBe(sizes);
    const purposes = manifest.icons.map((i) => `${i.sizes} ${i.purpose ?? "any"}`);
    expect(purposes).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  });

  it("nie ma przezroczystości tam, gdzie system sam przycina rogi", () => {
    expect(png("/icons/keyhole-180.png")).toEqual({ size: "180x180", alpha: false });
    expect(png("/icons/keyhole-maskable-512.png").alpha).toBe(false);
  });

  it("nie zostawia plików, do których nic nie prowadzi, ani odnośników donikąd", () => {
    const linked = new Set([...manifest.icons.map((i) => i.src), ...LAYOUT]);
    expect(readdirSync("public/icons").map((f) => `/icons/${f}`).sort()).toEqual([...linked].sort());
  });
});
