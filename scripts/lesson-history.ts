/**
 * Do uruchomienia po poprawce w gotowych lekcjach: dopisuje do lib/lesson-history.ts,
 * które wersje pytań zostały zastąpione. Bez tego Więcej → Aktualizacja lekcji nie
 * odróżni starej kopii na koncie od pytania zmienionego ręcznie i poprawki nie zaproponuje.
 *
 *   npx tsx scripts/lesson-history.ts            obecne lekcje i ostatni commit
 *   npx tsx scripts/lesson-history.ts <commit>   obecne lekcje i wybrany commit
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PRESETS } from "../app/admin/preset/presets";
import { REPLACED } from "../lib/lesson-history";
import { fingerprint, recordReplaced } from "../lib/lesson-update";

const LIBRARY = "app/admin/preset/presets.ts";
const HISTORY = join(__dirname, "../lib/lesson-history.ts");

async function lessonsAt(commit: string): Promise<typeof PRESETS> {
  const source = execFileSync("git", ["show", `${commit}:${LIBRARY}`], {
    cwd: join(__dirname, ".."),
    maxBuffer: 64 * 1024 * 1024,
  });
  const dir = mkdtempSync(join(tmpdir(), "lekcje-"));
  try {
    const file = join(dir, "lekcje.ts");
    writeFileSync(file, source);
    return ((await import(file)) as { PRESETS: typeof PRESETS }).PRESETS;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

async function main() {
  const commit = process.argv[2] ?? "HEAD";
  const key = (slug: string, text: string) => `${slug}\n${text}`;
  const now = new Map(
    PRESETS.flatMap((p) => p.payload.questions.map((q) => [key(p.slug, q.text), q] as const))
  );

  const pairs: [string, string][] = [];
  for (const { slug, payload } of await lessonsAt(commit)) {
    for (const old of payload.questions) {
      const current = now.get(key(slug, old.text));
      if (current) pairs.push([fingerprint(old), fingerprint(current)]);
      else console.warn(`Pominięte, bo zniknęło albo ma inną treść: ${slug}, „${old.text}”`);
    }
  }

  const replaced = Object.entries(recordReplaced(REPLACED, pairs));
  writeFileSync(
    HISTORY,
    `/** Skrót starej wersji pytania i skrót tej, która ją zastąpiła w bibliotece.
 *  Plik tworzy scripts/lesson-history.ts, nie zmieniaj go ręcznie. */
export const REPLACED: Readonly<Record<string, string>> = {
${replaced.map(([from, to]) => `  "${from}": "${to}",`).join("\n")}
};
`
  );
  const changed = pairs.filter(([from, to]) => from !== to).length;
  console.log(`Od ${commit} zmieniło się ${changed} pytań. W spisie jest ${replaced.length} starych wersji.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
