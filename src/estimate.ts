import type { RailSystem } from "./types.js";

/**
 * The model behind every travel time in this package. These are estimates, not timetable data:
 * minutes = dwell + (straight-line km x detourFactor) / speed, rounded to the nearest roundTo.
 * The speeds are assumed averages between stations (including acceleration and braking);
 * the dwell covers the stop at the departure station.
 */
export const TRAVEL_MODEL = {
  MRT: { speedKmh: 45, dwellMinutes: 0.5 },
  LRT: { speedKmh: 25, dwellMinutes: 0.4 },
  detourFactor: 1.2,
  roundTo: 0.5,
} as const;

/** Minutes assumed for a line change when no better figure is recorded for that interchange. */
export const DEFAULT_TRANSFER_MINUTES = 5;

export function estimateLinkMinutes(distanceKm: number, system: RailSystem): number {
  const { speedKmh, dwellMinutes } = TRAVEL_MODEL[system];
  const raw = dwellMinutes + ((distanceKm * TRAVEL_MODEL.detourFactor) / speedKmh) * 60;
  const step = TRAVEL_MODEL.roundTo;
  return Math.max(step, Math.round(raw / step) * step);
}
