/** Zamienia surowy tekst teorii na bloki do wyświetlenia. Notatki trzymają
 *  wypunktowania jako wiersze zaczynające się od „— ", „• " albo „1. ", a zwykły
 *  akapit HTML skleja je w jedną ścianę tekstu. */

export type TheoryBlock =
  | { kind: "p"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[]; start: number };

const BULLET = /^\s*(?:—|–|-|•|\*)\s+(.+)$/;
const NUMBERED = /^\s*(\d{1,2})[.)]\s+(.+)$/;

/** Krótki wiersz zakończony dwukropkiem to nagłówek listy, która po nim idzie. */
function isListHeading(line: string, next: string | undefined): boolean {
  if (!next || !(BULLET.test(next) || NUMBERED.test(next))) return false;
  return /:\s*$/.test(line) && line.trim().length <= 70;
}

export function parseTheory(raw: string): TheoryBlock[] {
  const blocks: TheoryBlock[] = [];
  const lines = (raw ?? "").replace(/\r\n?/g, "\n").split("\n");
  let paragraph: string[] = [];

  const flush = () => {
    const text = paragraph.join(" ").replace(/[^\S\u00a0]+/g, " ").trim();
    if (text) blocks.push({ kind: "p", text });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim()) {
      flush();
      continue;
    }
    const last = blocks[blocks.length - 1];
    const bullet = line.match(BULLET);
    if (bullet) {
      const continues = paragraph.length === 0 && last?.kind === "ul";
      flush();
      if (continues) last.items.push(bullet[1]!.trim());
      else blocks.push({ kind: "ul", items: [bullet[1]!.trim()] });
      continue;
    }
    const numbered = line.match(NUMBERED);
    if (numbered) {
      const n = Number(numbered[1]);
      const continues =
        paragraph.length === 0 &&
        last?.kind === "ol" &&
        n === last.start + last.items.length;
      flush();
      if (continues) last.items.push(numbered[2]!.trim());
      else blocks.push({ kind: "ol", items: [numbered[2]!.trim()], start: n });
      continue;
    }
    if (paragraph.length === 0 && isListHeading(line, lines[i + 1])) {
      blocks.push({ kind: "heading", text: line.trim().replace(/:\s*$/, "") });
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

/** Dzieli bloki na dwie strony książki mniej więcej po równo (liczone znakami),
 *  nie rozrywając bloku i nie zostawiając nagłówka na dole lewej strony. */
export function splitForSpread(
  blocks: readonly TheoryBlock[],
  /** ile „znaków" zajmują inne rzeczy na prawej stronie, np. ilustracja */
  rightOffset = 0
): [TheoryBlock[], TheoryBlock[]] {
  const weight = (b: TheoryBlock) =>
    b.kind === "p" || b.kind === "heading"
      ? b.text.length + 40
      : b.items.reduce((s, t) => s + t.length + 30, 0);
  const total = blocks.reduce((s, b) => s + weight(b), 0) + rightOffset;
  let acc = 0;
  let cut = 0;
  while (cut < blocks.length && acc + weight(blocks[cut]!) / 2 <= total / 2) {
    acc += weight(blocks[cut]!);
    cut++;
  }
  if (cut > 0 && blocks[cut - 1]!.kind === "heading") cut--;
  if (cut === 0 && blocks.length > 0) cut = blocks[0]!.kind === "heading" ? 2 : 1;
  return [blocks.slice(0, cut), blocks.slice(cut)];
}

/** Teoria jako czysty tekst do czytania na głos. */
export function theoryToSpeech(blocks: readonly TheoryBlock[]): string {
  return blocks
    .map((b) => (b.kind === "ul" || b.kind === "ol" ? b.items.join(". ") : b.text))
    .join(". ")
    .replace(/\.\s*\./g, ".");
}
