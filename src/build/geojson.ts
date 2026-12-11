import type { Dataset } from "../types.js";

/** GeoJSON FeatureCollection: one Point per station, one straight LineString per link (not track geometry). */
export function toGeoJSON(ds: Dataset) {
  const byId = new Map(ds.stations.map((s) => [s.id, s]));
  return {
    type: "FeatureCollection" as const,
    features: [
      ...ds.stations.map((s) => ({
        type: "Feature" as const,
        id: s.id,
        geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
        properties: { kind: "station", id: s.id, name: s.name, codes: s.codes, lines: s.lines, opened: s.opened },
      })),
      ...ds.links.map((l) => {
        const a = byId.get(l.from);
        const b = byId.get(l.to);
        if (!a || !b) throw new Error(`link ${l.from}-${l.to}: unknown station`);
        return {
          type: "Feature" as const,
          id: `${l.from}--${l.to}--${l.line}`,
          geometry: {
            type: "LineString" as const,
            coordinates: [
              [a.lon, a.lat],
              [b.lon, b.lat],
            ],
          },
          properties: { kind: "link", from: l.from, to: l.to, line: l.line, distanceKm: l.distanceKm, minutes: l.minutes, minutesAreEstimates: true },
        };
      }),
    ],
  };
}
