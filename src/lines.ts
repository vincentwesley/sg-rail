import type { Line, LineId } from "./types.js";

/** Lines in operation, keyed by the station code prefixes LTA uses. */
export const LINES: readonly Line[] = [
  { id: "NSL", name: "North South Line", system: "MRT", codePrefixes: ["NS"] },
  { id: "EWL", name: "East West Line", system: "MRT", codePrefixes: ["EW"] },
  { id: "CGL", name: "East West Line (Changi Airport branch)", system: "MRT", codePrefixes: ["CG"] },
  { id: "NEL", name: "North East Line", system: "MRT", codePrefixes: ["NE"] },
  { id: "CCL", name: "Circle Line", system: "MRT", codePrefixes: ["CC", "CE"] },
  { id: "DTL", name: "Downtown Line", system: "MRT", codePrefixes: ["DT"] },
  { id: "TEL", name: "Thomson-East Coast Line", system: "MRT", codePrefixes: ["TE"] },
  { id: "BPLRT", name: "Bukit Panjang LRT", system: "LRT", codePrefixes: ["BP"] },
  { id: "SKLRT", name: "Sengkang LRT", system: "LRT", codePrefixes: ["SE", "SW", "STC"] },
  { id: "PGLRT", name: "Punggol LRT", system: "LRT", codePrefixes: ["PE", "PW", "PTC"] },
];

const BY_ID = new Map(LINES.map((l) => [l.id, l]));

/** Prefixes longest first, so "STC" wins over a hypothetical "ST". */
const PREFIXES = LINES.flatMap((l) => l.codePrefixes.map((p) => ({ prefix: p, line: l.id }))).sort(
  (a, b) => b.prefix.length - a.prefix.length,
);

export function getLine(id: LineId): Line {
  const line = BY_ID.get(id);
  if (!line) throw new Error(`Unknown line: ${id}`);
  return line;
}

export function isLineId(value: string): value is LineId {
  return BY_ID.has(value as LineId);
}

export interface ParsedCode {
  code: string;
  prefix: string;
  /** Number part, or null for codes like "STC" that have none. */
  number: number | null;
  /** Letter suffix such as the "A" in "TE22A", or "". */
  suffix: string;
  line: LineId;
}

const CODE_RE = /^([A-Z]{2,3}?)(\d*)([A-Z]?)$/;

/** Parses a station code such as "NS24", "TE22A" or "STC". Returns null for codes of unknown lines. */
export function parseCode(code: string): ParsedCode | null {
  const upper = code.trim().toUpperCase();
  for (const { prefix, line } of PREFIXES) {
    if (!upper.startsWith(prefix)) continue;
    const rest = upper.slice(prefix.length);
    const m = /^(\d*)([A-Z]?)$/.exec(rest);
    if (!m) continue;
    const digits = m[1] ?? "";
    const suffix = m[2] ?? "";
    if (digits === "" && suffix !== "") continue;
    return { code: upper, prefix, number: digits === "" ? null : Number(digits), suffix, line };
  }
  return null;
}

/** True when the string looks like a station code of any line, known or not (e.g. "JS1"). */
export function looksLikeStationCode(code: string): boolean {
  return CODE_RE.test(code.trim().toUpperCase());
}

/** Orders codes as LTA numbers them: prefix, then number, then suffix ("TE22" < "TE22A" < "TE23"). */
export function compareCodes(a: string, b: string): number {
  const pa = parseCode(a);
  const pb = parseCode(b);
  if (!pa || !pb) return a.localeCompare(b);
  if (pa.prefix !== pb.prefix) return pa.prefix.localeCompare(pb.prefix);
  const na = pa.number ?? -1;
  const nb = pb.number ?? -1;
  if (na !== nb) return na - nb;
  return pa.suffix.localeCompare(pb.suffix);
}
