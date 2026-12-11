import { DEFAULT_TRANSFER_MINUTES } from "./estimate.js";
import { distanceKm } from "./geo.js";
import { MinHeap } from "./heap.js";
import { compareCodes, getLine, LINES, parseCode } from "./lines.js";
import type {
  Dataset,
  Interchange,
  LatLon,
  Line,
  LineId,
  Link,
  NearestOptions,
  NearestResult,
  Route,
  RouteLeg,
  RouteOptions,
  RouteTransfer,
  Station,
} from "./types.js";

export interface Network {
  readonly stations: readonly Station[];
  readonly links: readonly Link[];
  readonly interchanges: readonly Interchange[];
  readonly lines: readonly Line[];
  /** Finds a station by id ("dhoby-ghaut"), code ("NS24", any case) or name ("Dhoby Ghaut", any case). */
  getStation(query: string): Station | undefined;
  /** Stations on a line, in station-code order. */
  stationsOnLine(line: LineId): Station[];
  /** Fastest route by estimated minutes; ties go to fewer transfers. Null when no route exists. */
  shortestRoute(from: string, to: string, options?: RouteOptions): Route | null;
  /** Stations strictly between two stations along the shortest route. */
  stopsBetween(from: string, to: string, options?: RouteOptions): Station[];
  /** Stations closest to a point, nearest first, by straight-line distance. */
  nearestStations(point: LatLon, options?: NearestOptions): NearestResult[];
  /** The single closest station, or undefined when none matches the filters. */
  nearestStation(point: LatLon, options?: Omit<NearestOptions, "limit">): NearestResult | undefined;
}

interface Edge {
  to: string;
  minutes: number;
  /** Present for transfer edges. */
  transfer?: { fromLine: LineId; toLine: LineId };
  line: LineId;
}

const SEP = "\u0000";
const nodeKey = (station: string, line: LineId) => `${station}${SEP}${line}`;
const normalise = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

export function createNetwork(dataset: Dataset): Network {
  const stations = dataset.stations;
  const byId = new Map<string, Station>();
  const lookup = new Map<string, Station>();
  for (const s of stations) {
    byId.set(s.id, s);
    lookup.set(normalise(s.id), s);
    lookup.set(normalise(s.name), s);
    for (const c of s.codes) lookup.set(normalise(c), s);
  }

  const walkMinutes = new Map<string, number>();
  for (const i of dataset.interchanges) {
    const [a, b] = i.lines;
    walkMinutes.set(`${i.station}${SEP}${a}${SEP}${b}`, i.walkMinutes);
    walkMinutes.set(`${i.station}${SEP}${b}${SEP}${a}`, i.walkMinutes);
  }

  function require(query: string): Station {
    const s = getStation(query);
    if (!s) throw new Error(`Unknown station: ${JSON.stringify(query)}`);
    return s;
  }

  function getStation(query: string): Station | undefined {
    return byId.get(query) ?? lookup.get(normalise(query));
  }

  function buildGraph(options: RouteOptions): Map<string, Edge[]> {
    const avoid = new Set(options.avoidLines ?? []);
    const graph = new Map<string, Edge[]>();
    const add = (from: string, edge: Edge) => {
      const list = graph.get(from);
      if (list) list.push(edge);
      else graph.set(from, [edge]);
    };
    for (const l of dataset.links) {
      if (avoid.has(l.line)) continue;
      add(nodeKey(l.from, l.line), { to: nodeKey(l.to, l.line), minutes: l.minutes, line: l.line });
      add(nodeKey(l.to, l.line), { to: nodeKey(l.from, l.line), minutes: l.minutes, line: l.line });
    }
    for (const s of stations) {
      const lines = s.lines.filter((l) => !avoid.has(l));
      for (const a of lines) {
        for (const b of lines) {
          if (a === b) continue;
          const minutes =
            options.transferMinutes ?? walkMinutes.get(`${s.id}${SEP}${a}${SEP}${b}`) ?? DEFAULT_TRANSFER_MINUTES;
          add(nodeKey(s.id, a), { to: nodeKey(s.id, b), minutes, line: b, transfer: { fromLine: a, toLine: b } });
        }
      }
    }
    return graph;
  }

  function shortestRoute(fromQuery: string, toQuery: string, options: RouteOptions = {}): Route | null {
    const from = require(fromQuery);
    const to = require(toQuery);
    if (from.id === to.id) {
      return { from, to, stations: [from], legs: [], transfers: [], minutes: 0, stops: 0, estimate: true };
    }
    const avoid = new Set(options.avoidLines ?? []);
    const graph = buildGraph(options);

    type Entry = { minutes: number; transfers: number; key: string };
    const best = new Map<string, { minutes: number; transfers: number }>();
    const prev = new Map<string, { key: string; edge: Edge }>();
    const heap = new MinHeap<Entry>((a, b) =>
      a.minutes !== b.minutes ? a.minutes < b.minutes : a.transfers < b.transfers,
    );
    for (const line of from.lines) {
      if (avoid.has(line)) continue;
      const key = nodeKey(from.id, line);
      best.set(key, { minutes: 0, transfers: 0 });
      heap.push({ minutes: 0, transfers: 0, key });
    }

    let goal: string | undefined;
    while (heap.size > 0) {
      const cur = heap.pop() as Entry;
      const known = best.get(cur.key);
      if (known && (known.minutes < cur.minutes || (known.minutes === cur.minutes && known.transfers < cur.transfers)))
        continue;
      if (cur.key.startsWith(`${to.id}${SEP}`)) {
        goal = cur.key;
        break;
      }
      for (const edge of graph.get(cur.key) ?? []) {
        const minutes = cur.minutes + edge.minutes;
        const transfers = cur.transfers + (edge.transfer ? 1 : 0);
        const seen = best.get(edge.to);
        if (seen && (seen.minutes < minutes || (seen.minutes === minutes && seen.transfers <= transfers))) continue;
        best.set(edge.to, { minutes, transfers });
        prev.set(edge.to, { key: cur.key, edge });
        heap.push({ minutes, transfers, key: edge.to });
      }
    }
    if (!goal) return null;

    const path: { key: string; edge?: Edge }[] = [{ key: goal }];
    for (let p = prev.get(goal); p; p = prev.get(p.key)) {
      (path[0] as { edge?: Edge }).edge = p.edge;
      path.unshift({ key: p.key });
    }

    const stationOf = (key: string) => byId.get(key.slice(0, key.indexOf(SEP))) as Station;
    const lineOf = (key: string) => key.slice(key.indexOf(SEP) + 1) as LineId;

    const legs: RouteLeg[] = [];
    const transfers: RouteTransfer[] = [];
    let leg: RouteLeg | undefined;
    for (let i = 0; i < path.length; i++) {
      const step = path[i] as { key: string; edge?: Edge };
      const station = stationOf(step.key);
      const line = lineOf(step.key);
      if (!step.edge) {
        // First node: a leg starts here only if we ride from it.
        continue;
      }
      if (step.edge.transfer) {
        if (leg) leg = undefined;
        transfers.push({
          station,
          fromLine: step.edge.transfer.fromLine,
          toLine: step.edge.transfer.toLine,
          walkMinutes: step.edge.minutes,
        });
        continue;
      }
      if (!leg) {
        const board = stationOf((path[i - 1] as { key: string }).key);
        leg = { line, stations: [board], minutes: 0 };
        legs.push(leg);
      }
      leg.stations.push(station);
      leg.minutes += step.edge.minutes;
    }

    const routeStations: Station[] = [from];
    for (const l of legs) for (const s of l.stations.slice(1)) routeStations.push(s);
    const minutes = (best.get(goal) as { minutes: number }).minutes;
    return {
      from,
      to,
      stations: routeStations,
      legs,
      transfers,
      minutes,
      stops: routeStations.length - 1,
      estimate: true,
    };
  }

  function stationsOnLine(line: LineId): Station[] {
    getLine(line);
    const codeFor = (s: Station) => s.codes.find((c) => parseCode(c)?.line === line);
    return stations
      .filter((s) => s.lines.includes(line))
      .sort((a, b) => {
        const ca = codeFor(a);
        const cb = codeFor(b);
        if (ca && cb) return compareCodes(ca, cb);
        if (ca) return 1;
        if (cb) return -1;
        return a.name.localeCompare(b.name);
      });
  }

  function nearestStations(point: LatLon, options: NearestOptions = {}): NearestResult[] {
    const limit = Math.max(0, Math.floor(options.limit ?? 1));
    return stations
      .filter((s) => (options.line ? s.lines.includes(options.line) : true))
      .filter((s) => (options.system ? s.lines.some((l) => getLine(l).system === options.system) : true))
      .map((station) => ({ station, distanceKm: distanceKm(point, station) }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, limit);
  }

  return {
    stations,
    links: dataset.links,
    interchanges: dataset.interchanges,
    lines: LINES,
    getStation,
    stationsOnLine,
    shortestRoute,
    stopsBetween(from, to, options) {
      const route = shortestRoute(from, to, options);
      return route ? route.stations.slice(1, -1) : [];
    },
    nearestStations,
    nearestStation(point, options = {}) {
      return nearestStations(point, { ...options, limit: 1 })[0];
    },
  };
}
