/**
 * A small FICTIONAL network for tests. Names, codes and coordinates are made up and are not real stations.
 *
 *   NSL:  Alder NS1 - Birch NS2 - Cedar NS3 - Dogwood NS4 - Elm NS5
 *   EWL:  Fir EW1 - Cedar EW2 - Hazel EW3
 *   CCL:  Birch CC1 - Hazel CC2            (a shortcut that needs two changes)
 *   BPLRT loop: Elm BP1 - Ivy BP2 - Juniper BP3 - Elm BP1
 */
import { distanceKm } from "../../src/geo.js";
import type { Dataset, Interchange, LineId, Link, Station } from "../../src/types.js";

const st = (id: string, name: string, codes: string[], lines: LineId[], lat: number, lon: number): Station => ({
  id,
  name,
  codes,
  lines,
  lat,
  lon,
  opened: "2000-01-01",
});

export const fixtureStations: Station[] = [
  st("alder", "Alder", ["NS1"], ["NSL"], 1.3, 103.8),
  st("birch", "Birch", ["NS2", "CC1"], ["NSL", "CCL"], 1.31, 103.8),
  st("cedar", "Cedar", ["NS3", "EW2"], ["NSL", "EWL"], 1.32, 103.8),
  st("dogwood", "Dogwood", ["NS4"], ["NSL"], 1.33, 103.8),
  st("elm", "Elm", ["NS5", "BP1"], ["NSL", "BPLRT"], 1.34, 103.8),
  st("fir", "Fir", ["EW1"], ["EWL"], 1.32, 103.79),
  st("hazel", "Hazel", ["EW3", "CC2"], ["EWL", "CCL"], 1.32, 103.81),
  st("ivy", "Ivy", ["BP2"], ["BPLRT"], 1.345, 103.805),
  st("juniper", "Juniper", ["BP3"], ["BPLRT"], 1.345, 103.795),
];

const byId = new Map(fixtureStations.map((s) => [s.id, s]));
const link = (from: string, to: string, line: LineId, minutes: number): Link => ({
  from,
  to,
  line,
  minutes,
  distanceKm: Math.round(distanceKm(byId.get(from) as Station, byId.get(to) as Station) * 1000) / 1000,
});

export const fixtureLinks: Link[] = [
  link("alder", "birch", "NSL", 2),
  link("birch", "cedar", "NSL", 2),
  link("cedar", "dogwood", "NSL", 2),
  link("dogwood", "elm", "NSL", 2),
  link("fir", "cedar", "EWL", 2),
  link("cedar", "hazel", "EWL", 2),
  link("birch", "hazel", "CCL", 1),
  link("elm", "ivy", "BPLRT", 1),
  link("ivy", "juniper", "BPLRT", 1),
  link("juniper", "elm", "BPLRT", 1),
];

const ic = (station: string, a: LineId, b: LineId, walkMinutes: number): Interchange => ({
  station,
  lines: [a, b],
  walkMinutes,
  source: "test fixture",
});

export const fixtureInterchanges: Interchange[] = [
  ic("birch", "NSL", "CCL", 4),
  ic("cedar", "NSL", "EWL", 3),
  ic("elm", "NSL", "BPLRT", 2),
  ic("hazel", "EWL", "CCL", 4),
];

export const fixtureDataset = (): Dataset => structuredClone({
  stations: fixtureStations,
  links: fixtureLinks,
  interchanges: fixtureInterchanges,
});
