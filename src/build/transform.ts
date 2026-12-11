/**
 * Turns a Wikidata SPARQL result (see scripts/fetch-wikidata.mjs) into the sg-rail dataset.
 * Maintainer tooling: not part of the public API.
 */
import { DEFAULT_TRANSFER_MINUTES, estimateLinkMinutes } from "../estimate.js";
import { distanceKm } from "../geo.js";
import { compareCodes, getLine, LINES, looksLikeStationCode, parseCode } from "../lines.js";
import type { Dataset, Interchange, LineId, Link, Station } from "../types.js";

export interface SparqlTerm {
  type: string;
  value: string;
}
export type SparqlBinding = Record<string, SparqlTerm | undefined>;
export interface SparqlResult {
  results: { bindings: SparqlBinding[] };
}

export interface TopologyOverride {
  /** Station codes of both ends. */
  from: string;
  to: string;
  line: LineId;
  /** Where the fact comes from; required. */
  source: string;
}
export interface InterchangeOverride {
  /** Any code of the station. */
  station: string;
  lines: [LineId, LineId];
  walkMinutes: number;
  source: string;
}
export interface Overrides {
  addLinks?: TopologyOverride[];
  removeLinks?: TopologyOverride[];
  interchanges?: InterchangeOverride[];
}

export interface BuildReport {
  errors: string[];
  warnings: string[];
  /** Links found only from code numbering, not confirmed by Wikidata's "adjacent station". Review these. */
  unconfirmedLinks: string[];
  /** Links found only from Wikidata's "adjacent station" (loops, branches). Review these. */
  adjacencyOnlyLinks: string[];
  /** Wikidata items left out, with the reason. */
  skipped: string[];
}

interface Raw {
  qid: string;
  name: string;
  codes: Set<string>;
  coords: Set<string>;
  opened: Map<string, Set<string>>; // date -> line labels ("" when none)
  adjacent: Map<string, Set<string>>; // qid -> line labels
  closed: Set<string>;
}

const qidOf = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);
const words = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, " ").trim();

/** Maps a Wikidata line label ("East–West line") to a line id. */
export function lineFromLabel(label: string): LineId | null {
  const w = words(label);
  if (!w) return null;
  if (w.includes("changi airport")) return "CGL";
  if (w.includes("thomson")) return "TEL";
  if (w.includes("north south")) return "NSL";
  if (w.includes("east west")) return "EWL";
  if (w.includes("north east")) return "NEL";
  if (w.includes("circle")) return "CCL";
  if (w.includes("downtown")) return "DTL";
  if (w.includes("bukit panjang")) return "BPLRT";
  if (w.includes("sengkang")) return "SKLRT";
  if (w.includes("punggol")) return "PGLRT";
  return null;
}

/** "Point(103.8 1.3)" -> { lat, lon } */
export function parseWktPoint(wkt: string): { lat: number; lon: number } | null {
  const m = /^Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)$/i.exec(wkt.trim());
  if (!m) return null;
  return { lon: Number(m[1]), lat: Number(m[2]) };
}

export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;
const linkKey = (a: string, b: string, line: LineId) => `${[a, b].sort().join("|")}|${line}`;

export function buildDataset(
  sparql: SparqlResult,
  overrides: Overrides = {},
  today: string = new Date().toISOString().slice(0, 10),
): { dataset: Dataset; report: BuildReport } {
  const report: BuildReport = { errors: [], warnings: [], unconfirmedLinks: [], adjacencyOnlyLinks: [], skipped: [] };

  // 1. Group rows by item.
  const raws = new Map<string, Raw>();
  for (const b of sparql.results.bindings) {
    const item = b["item"]?.value;
    if (!item) continue;
    const qid = qidOf(item);
    let r = raws.get(qid);
    if (!r) {
      r = { qid, name: "", codes: new Set(), coords: new Set(), opened: new Map(), adjacent: new Map(), closed: new Set() };
      raws.set(qid, r);
    }
    const label = b["itemLabel"]?.value;
    if (label && label !== qid) r.name = label;
    const code = b["code"]?.value?.trim().toUpperCase();
    if (code) r.codes.add(code);
    const coord = b["coord"]?.value;
    if (coord) r.coords.add(coord);
    const opened = b["opened"]?.value?.slice(0, 10);
    if (opened) {
      const set = r.opened.get(opened) ?? new Set<string>();
      set.add(b["openedLineLabel"]?.value ?? "");
      r.opened.set(opened, set);
    }
    const adj = b["adj"]?.value;
    if (adj) {
      const aq = qidOf(adj);
      const set = r.adjacent.get(aq) ?? new Set<string>();
      set.add(b["adjLineLabel"]?.value ?? "");
      r.adjacent.set(aq, set);
    }
    const closed = b["closed"]?.value?.slice(0, 10);
    if (closed) r.closed.add(closed);
  }

  // 2. Keep open stations of known lines.
  const stations: Station[] = [];
  const byQid = new Map<string, Station>();
  const byCode = new Map<string, Station>();
  for (const r of [...raws.values()].sort((a, b) => a.qid.localeCompare(b.qid))) {
    const known = [...r.codes].filter((c) => parseCode(c)).sort(compareCodes);
    const unknown = [...r.codes].filter((c) => !parseCode(c) && looksLikeStationCode(c));
    if (unknown.length > 0) report.warnings.push(`${r.qid} ${r.name}: codes of unknown lines ignored: ${unknown.join(", ")}`);
    if (known.length === 0) continue;
    const label = `${r.qid} ${r.name || "(no label)"} [${known.join(" ")}]`;
    if ([...r.closed].some((d) => d <= today)) {
      report.skipped.push(`${label}: closed`);
      continue;
    }
    const dates = [...r.opened.keys()].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const past = dates.filter((d) => d <= today);
    if (past.length === 0) {
      report.skipped.push(`${label}: ${dates.length ? `opens ${dates[0]}` : "no opening date"}`);
      continue;
    }
    if (!r.name) {
      report.errors.push(`${label}: no English label`);
      continue;
    }
    if (r.coords.size !== 1) {
      const pts = [...r.coords];
      if (pts.length === 0) {
        report.errors.push(`${label}: no coordinates`);
        continue;
      }
      report.warnings.push(`${label}: ${pts.length} coordinates, using the first in sort order`);
    }
    const point = parseWktPoint([...r.coords].sort()[0] as string);
    if (!point) {
      report.errors.push(`${label}: unreadable coordinates`);
      continue;
    }
    const lines = [...new Set(known.map((c) => (parseCode(c) as { line: LineId }).line))];
    const openedOnLine: Partial<Record<LineId, string>> = {};
    for (const d of past) {
      for (const l of r.opened.get(d) ?? []) {
        const line = lineFromLabel(l);
        if (line && lines.includes(line) && !openedOnLine[line]) openedOnLine[line] = d;
      }
    }
    const station: Station = {
      id: slugify(r.name),
      name: r.name,
      codes: known,
      lines,
      lat: round(point.lat, 6),
      lon: round(point.lon, 6),
      opened: past[0] as string,
      wikidata: r.qid,
    };
    if (Object.keys(openedOnLine).length > 0) station.openedOnLine = openedOnLine;
    for (const c of known) {
      const other = byCode.get(c);
      if (other) report.errors.push(`code ${c} on both ${other.wikidata} and ${r.qid}`);
      byCode.set(c, station);
    }
    stations.push(station);
    byQid.set(r.qid, station);
  }

  const idCount = new Map<string, number>();
  for (const s of stations) idCount.set(s.id, (idCount.get(s.id) ?? 0) + 1);
  for (const s of stations) if ((idCount.get(s.id) ?? 0) > 1) s.id = `${s.id}-${(s.codes[0] as string).toLowerCase()}`;

  // 3. Links from code numbering.
  const codeLinks = new Map<string, { a: Station; b: Station; line: LineId }>();
  for (const line of LINES) {
    for (const prefix of line.codePrefixes) {
      const onPrefix = [...byCode.entries()]
        .filter(([c]) => parseCode(c)?.prefix === prefix && parseCode(c)?.number !== null)
        .sort(([a], [b]) => compareCodes(a, b));
      for (let i = 1; i < onPrefix.length; i++) {
        const a = (onPrefix[i - 1] as [string, Station])[1];
        const b = (onPrefix[i] as [string, Station])[1];
        if (a !== b) codeLinks.set(linkKey(a.id, b.id, line.id), { a, b, line: line.id });
      }
    }
  }

  // 4. Links from Wikidata "adjacent station" (P197).
  const adjLinks = new Map<string, { a: Station; b: Station; line: LineId }>();
  for (const r of raws.values()) {
    const a = byQid.get(r.qid);
    if (!a) continue;
    for (const [aq, labels] of r.adjacent) {
      const b = byQid.get(aq);
      if (!b || b === a) continue;
      const shared = a.lines.filter((l) => b.lines.includes(l));
      const fromLabels = [...labels].map(lineFromLabel).filter((l): l is LineId => l !== null);
      let candidates: LineId[] = fromLabels.length > 0 ? [...new Set(fromLabels)] : shared;
      // The Changi Airport branch is often tagged as the East West Line.
      candidates = candidates.map((l) =>
        l === "EWL" && (a.lines.includes("CGL") || b.lines.includes("CGL")) && !shared.includes("EWL") ? "CGL" : l,
      );
      if (candidates.length !== 1) {
        report.warnings.push(
          `adjacent ${a.name} - ${b.name}: ${candidates.length ? `ambiguous line (${candidates.join(", ")})` : "no line"}, ignored`,
        );
        continue;
      }
      const line = candidates[0] as LineId;
      adjLinks.set(linkKey(a.id, b.id, line), { a, b, line });
    }
  }

  // 5. Merge, apply overrides.
  const merged = new Map([...codeLinks, ...adjLinks]);
  const describe = (v: { a: Station; b: Station; line: LineId }) => {
    const [x, y] = [v.a, v.b].sort((p, q) => compareCodes(p.codes[0] as string, q.codes[0] as string)) as [Station, Station];
    return `${x.name} - ${y.name} (${v.line})`;
  };
  for (const [k, v] of codeLinks) if (!adjLinks.has(k)) report.unconfirmedLinks.push(describe(v));
  for (const [k, v] of adjLinks) if (!codeLinks.has(k)) report.adjacencyOnlyLinks.push(describe(v));
  report.unconfirmedLinks.sort();
  report.adjacencyOnlyLinks.sort();
  const findByCode = (code: string, what: string) => {
    const s = byCode.get(code.toUpperCase());
    if (!s) report.errors.push(`${what}: unknown station code ${code}`);
    return s;
  };
  for (const o of overrides.removeLinks ?? []) {
    if (!o.source.trim()) report.errors.push(`removeLinks ${o.from}-${o.to}: no source`);
    const a = findByCode(o.from, "removeLinks");
    const b = findByCode(o.to, "removeLinks");
    if (a && b && !merged.delete(linkKey(a.id, b.id, o.line))) report.warnings.push(`removeLinks ${o.from}-${o.to}: no such link`);
  }
  for (const o of overrides.addLinks ?? []) {
    if (!o.source.trim()) report.errors.push(`addLinks ${o.from}-${o.to}: no source`);
    const a = findByCode(o.from, "addLinks");
    const b = findByCode(o.to, "addLinks");
    if (a && b) merged.set(linkKey(a.id, b.id, o.line), { a, b, line: o.line });
  }

  const links: Link[] = [];
  for (const { a, b, line } of merged.values()) {
    for (const s of [a, b]) if (!s.lines.includes(line)) s.lines.push(line);
    const [from, to] = [a, b].sort((x, y) => compareCodes(x.codes[0] as string, y.codes[0] as string)) as [Station, Station];
    const d = distanceKm(from, to);
    links.push({ from: from.id, to: to.id, line, distanceKm: round(d, 3), minutes: estimateLinkMinutes(d, getLine(line).system) });
  }
  const lineOrder = new Map(LINES.map((l, i) => [l.id, i]));
  for (const s of stations) s.lines.sort((x, y) => (lineOrder.get(x) ?? 0) - (lineOrder.get(y) ?? 0));
  const firstCode = new Map(stations.map((s) => [s.id, s.codes[0] as string]));
  links.sort(
    (x, y) =>
      (lineOrder.get(x.line) ?? 0) - (lineOrder.get(y.line) ?? 0) ||
      compareCodes(firstCode.get(x.from) as string, firstCode.get(y.from) as string) ||
      compareCodes(firstCode.get(x.to) as string, firstCode.get(y.to) as string),
  );

  // 6. Interchanges.
  const interchanges: Interchange[] = [];
  for (const s of stations) {
    for (let i = 0; i < s.lines.length; i++) {
      for (let j = i + 1; j < s.lines.length; j++) {
        const pair: [LineId, LineId] = [s.lines[i] as LineId, s.lines[j] as LineId];
        interchanges.push({ station: s.id, lines: pair, walkMinutes: DEFAULT_TRANSFER_MINUTES, source: "estimate: default" });
      }
    }
  }
  for (const o of overrides.interchanges ?? []) {
    const s = findByCode(o.station, "interchanges");
    const hit = s && interchanges.find((i) => i.station === s.id && i.lines.includes(o.lines[0]) && i.lines.includes(o.lines[1]));
    if (!o.source.trim()) report.errors.push(`interchanges ${o.station}: no source`);
    if (!hit) report.errors.push(`interchanges ${o.station} ${o.lines.join("/")}: no such interchange`);
    else Object.assign(hit, { walkMinutes: o.walkMinutes, source: o.source });
  }

  stations.sort((a, b) => compareCodes(a.codes[0] as string, b.codes[0] as string));
  return { dataset: { stations, links, interchanges }, report };
}
