import type { LatLon } from "./types.js";

const EARTH_RADIUS_KM = 6371.0088;

/** Great-circle distance in km. */
export function distanceKm(a: LatLon, b: LatLon): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rough bounding box of Singapore, used to sanity-check coordinates. */
export const SINGAPORE_BOUNDS = { minLat: 1.15, maxLat: 1.48, minLon: 103.6, maxLon: 104.1 } as const;

export function inSingapore(p: LatLon): boolean {
  const b = SINGAPORE_BOUNDS;
  return p.lat >= b.minLat && p.lat <= b.maxLat && p.lon >= b.minLon && p.lon <= b.maxLon;
}
