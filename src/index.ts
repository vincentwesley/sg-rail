import interchangesJson from "../data/interchanges.json" with { type: "json" };
import linksJson from "../data/links.json" with { type: "json" };
import stationsJson from "../data/stations.json" with { type: "json" };
import { createNetwork } from "./network.js";
import type { Interchange, LatLon, LineId, Link, NearestOptions, RouteOptions, Station } from "./types.js";

export { createNetwork } from "./network.js";
export type { Network } from "./network.js";
export { LINES, getLine, parseCode, compareCodes } from "./lines.js";
export { distanceKm } from "./geo.js";
export { TRAVEL_MODEL, DEFAULT_TRANSFER_MINUTES, estimateLinkMinutes } from "./estimate.js";
export { validateDataset } from "./validate.js";
export type * from "./types.js";

/** The bundled network (stations, links with estimated times, interchanges). */
export const network = createNetwork({
  stations: stationsJson as unknown as Station[],
  links: linksJson as unknown as Link[],
  interchanges: interchangesJson as unknown as Interchange[],
});

export const stations: readonly Station[] = network.stations;
export const links: readonly Link[] = network.links;
export const interchanges: readonly Interchange[] = network.interchanges;

export const getStation = (query: string) => network.getStation(query);
export const stationsOnLine = (line: LineId) => network.stationsOnLine(line);
export const shortestRoute = (from: string, to: string, options?: RouteOptions) => network.shortestRoute(from, to, options);
export const stopsBetween = (from: string, to: string, options?: RouteOptions) => network.stopsBetween(from, to, options);
export const nearestStations = (point: LatLon, options?: NearestOptions) => network.nearestStations(point, options);
export const nearestStation = (point: LatLon, options?: Omit<NearestOptions, "limit">) =>
  network.nearestStation(point, options);
