import { describe, expect, it } from "vitest";
import meta from "../data/meta.json" with { type: "json" };
import * as sgRail from "../src/index.js";
import { validateDataset } from "../src/validate.js";

const hasData = sgRail.stations.length > 0;

describe("public API", () => {
  it("exports the bundled network and helpers", () => {
    expect(Array.isArray(sgRail.stations)).toBe(true);
    expect(sgRail.LINES.map((l) => l.id)).toContain("NSL");
    expect(typeof sgRail.shortestRoute).toBe("function");
    expect(sgRail.getStation("definitely not a station")).toBeUndefined();
  });

  it("bundled data is internally consistent", () => {
    const ds = { stations: [...sgRail.stations], links: [...sgRail.links], interchanges: [...sgRail.interchanges] };
    const today = "asOf" in meta ? (meta.asOf as string) : undefined;
    expect(validateDataset(ds, today ? { today } : {})).toEqual([]);
  });
});

// These run once real data has been generated (npm run data:fetch && npm run data:build).
describe.skipIf(!hasData)("bundled data (real network)", () => {
  it("covers every line", () => {
    for (const line of sgRail.LINES) expect(sgRail.stationsOnLine(line.id).length, line.id).toBeGreaterThan(1);
  });

  it("has a plausible size", () => {
    expect(sgRail.stations.length).toBeGreaterThan(150);
  });

  it("knows well-documented interchanges", () => {
    expect(sgRail.getStation("NS24")?.codes).toEqual(expect.arrayContaining(["NS24", "NE6", "CC1"]));
    expect(sgRail.getStation("Dhoby Ghaut")?.id).toBe(sgRail.getStation("CC1")?.id);
    expect(sgRail.getStation("EW24")?.codes).toEqual(expect.arrayContaining(["NS1", "EW24"]));
  });

  it("routes across the network", () => {
    const route = sgRail.shortestRoute("Jurong East", "Pasir Ris");
    expect(route).not.toBeNull();
    expect(route!.minutes).toBeGreaterThan(30);
    expect(route!.minutes).toBeLessThan(120);
    expect(sgRail.shortestRoute("Choa Chu Kang", "Punggol")).not.toBeNull();
    expect(sgRail.nearestStation({ lat: 1.2995, lon: 103.8455 })).toBeDefined();
  });
});
