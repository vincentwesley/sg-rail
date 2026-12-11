import { distanceKm, inSingapore } from "./geo.js";
import { isLineId, parseCode } from "./lines.js";
import type { Dataset } from "./types.js";

export interface ValidateOptions {
  /** Fail when the dataset is empty (used before publishing). */
  requireData?: boolean;
  /** Dates after this are rejected as not yet open (default: today). ISO date. */
  today?: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns a list of problems; an empty list means the dataset is consistent. */
export function validateDataset(ds: Dataset, options: ValidateOptions = {}): string[] {
  const errors: string[] = [];
  const today = options.today ?? new Date().toISOString().slice(0, 10);

  if (ds.stations.length === 0) {
    if (options.requireData) errors.push("dataset has no stations (run npm run data:fetch && npm run data:build)");
    if (ds.links.length > 0 || ds.interchanges.length > 0) errors.push("links or interchanges without stations");
    return errors;
  }

  const ids = new Set<string>();
  const codes = new Map<string, string>();
  for (const s of ds.stations) {
    const where = `station ${s.id || "(no id)"}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) errors.push(`${where}: bad id`);
    if (ids.has(s.id)) errors.push(`${where}: duplicate id`);
    ids.add(s.id);
    if (!s.name.trim()) errors.push(`${where}: empty name`);
    if (s.codes.length === 0) errors.push(`${where}: no codes`);
    for (const c of s.codes) {
      const parsed = parseCode(c);
      if (!parsed) errors.push(`${where}: unknown code ${c}`);
      else if (!s.lines.includes(parsed.line)) errors.push(`${where}: code ${c} but not on ${parsed.line}`);
      const other = codes.get(c);
      if (other) errors.push(`${where}: code ${c} also used by ${other}`);
      codes.set(c, s.id);
    }
    if (s.lines.length === 0) errors.push(`${where}: no lines`);
    for (const l of s.lines) if (!isLineId(l)) errors.push(`${where}: unknown line ${l}`);
    if (new Set(s.lines).size !== s.lines.length) errors.push(`${where}: duplicate lines`);
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon) || !inSingapore(s)) {
      errors.push(`${where}: coordinates outside Singapore (${s.lat}, ${s.lon})`);
    }
    if (!ISO_DATE.test(s.opened)) errors.push(`${where}: bad opening date ${s.opened}`);
    else if (s.opened > today) errors.push(`${where}: opening date ${s.opened} is in the future`);
    for (const [line, date] of Object.entries(s.openedOnLine ?? {})) {
      if (!ISO_DATE.test(date) || date < s.opened) errors.push(`${where}: bad opening date ${date} on ${line}`);
    }
  }

  const byId = new Map(ds.stations.map((s) => [s.id, s]));
  const linked = new Set<string>();
  const adjacency = new Map<string, string[]>();
  const seenLinks = new Set<string>();
  for (const l of ds.links) {
    const where = `link ${l.from}-${l.to} (${l.line})`;
    const a = byId.get(l.from);
    const b = byId.get(l.to);
    if (!a || !b) {
      errors.push(`${where}: unknown station`);
      continue;
    }
    if (l.from === l.to) errors.push(`${where}: links a station to itself`);
    if (!a.lines.includes(l.line) || !b.lines.includes(l.line)) errors.push(`${where}: station not on that line`);
    const key = [l.from, l.to].sort().join("|") + `|${l.line}`;
    if (seenLinks.has(key)) errors.push(`${where}: duplicate link`);
    seenLinks.add(key);
    if (!(l.minutes > 0)) errors.push(`${where}: minutes must be positive`);
    if (Math.abs(distanceKm(a, b) - l.distanceKm) > 0.01) errors.push(`${where}: distanceKm does not match coordinates`);
    linked.add(l.from);
    linked.add(l.to);
    adjacency.set(l.from, [...(adjacency.get(l.from) ?? []), l.to]);
    adjacency.set(l.to, [...(adjacency.get(l.to) ?? []), l.from]);
  }
  for (const s of ds.stations) {
    if (!linked.has(s.id)) errors.push(`station ${s.id}: has no links`);
    for (const line of s.lines) {
      if (!ds.links.some((l) => l.line === line && (l.from === s.id || l.to === s.id))) {
        errors.push(`station ${s.id}: on ${line} but has no ${line} link`);
      }
    }
  }

  const first = ds.stations[0];
  if (first) {
    const reached = new Set([first.id]);
    const queue = [first.id];
    while (queue.length > 0) {
      const id = queue.pop() as string;
      for (const n of adjacency.get(id) ?? []) {
        if (!reached.has(n)) {
          reached.add(n);
          queue.push(n);
        }
      }
    }
    const unreached = ds.stations.filter((s) => !reached.has(s.id)).map((s) => s.id);
    if (unreached.length > 0) errors.push(`network is not connected; cut off: ${unreached.join(", ")}`);
  }

  for (const i of ds.interchanges) {
    const where = `interchange ${i.station} ${i.lines.join("/")}`;
    const s = byId.get(i.station);
    if (!s) errors.push(`${where}: unknown station`);
    else if (!i.lines.every((l) => s.lines.includes(l)) || i.lines[0] === i.lines[1]) errors.push(`${where}: bad lines`);
    if (!(i.walkMinutes >= 0)) errors.push(`${where}: walkMinutes must be zero or more`);
    if (!i.source.trim()) errors.push(`${where}: no source`);
  }
  return errors;
}
