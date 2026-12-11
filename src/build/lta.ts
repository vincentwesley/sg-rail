import { parseCode } from "../lines.js";

const CODE_TOKEN = /\b(?:[A-Z]{2}\d{1,2}[A-Z]?|STC|PTC)\b/g;

/**
 * Pulls station codes out of LTA's station-code list. Accepts CSV/TSV/text, or the original .xls
 * (codes are read from the file's text as Latin-1 and as UTF-16LE). Only codes of known lines are kept;
 * codes of lines this package does not know yet are returned separately.
 */
export function extractStationCodes(bytes: Uint8Array): { known: string[]; unknownLines: string[] } {
  const buf = Buffer.from(bytes);
  const text = `${buf.toString("latin1")}\n${buf.toString("utf16le")}\n${buf.toString("utf8")}`;
  const known = new Set<string>();
  const unknownLines = new Set<string>();
  for (const m of text.matchAll(CODE_TOKEN)) {
    const code = m[0];
    if (parseCode(code)) known.add(code);
    else if (/^(?:JS|JE|JW|CR|CP)\d/.test(code)) unknownLines.add(code);
  }
  return { known: [...known], unknownLines: [...unknownLines] };
}

export interface LtaComparison {
  /** Codes LTA lists that this dataset lacks: the dataset is behind. */
  missing: string[];
  /** Codes this dataset has that LTA does not list. */
  extra: string[];
  ltaCount: number;
  ourCount: number;
}

export function compareWithLta(ourCodes: Iterable<string>, ltaCodes: Iterable<string>): LtaComparison {
  const ours = new Set(ourCodes);
  const lta = new Set(ltaCodes);
  return {
    missing: [...lta].filter((c) => !ours.has(c)).sort(),
    extra: [...ours].filter((c) => !lta.has(c)).sort(),
    ltaCount: lta.size,
    ourCount: ours.size,
  };
}
