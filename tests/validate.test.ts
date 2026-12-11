import { describe, expect, it } from "vitest";
import { validateDataset } from "../src/validate.js";
import { fixtureDataset } from "./fixtures/network.js";

describe("validateDataset", () => {
  it("accepts a consistent dataset", () => {
    expect(validateDataset(fixtureDataset())).toEqual([]);
  });

  it("only fails an empty dataset when data is required", () => {
    const empty = { stations: [], links: [], interchanges: [] };
    expect(validateDataset(empty)).toEqual([]);
    expect(validateDataset(empty, { requireData: true })[0]).toMatch(/no stations/);
  });

  it("catches broken records", () => {
    const ds = fixtureDataset();
    ds.stations[0]!.lat = 51.5;
    ds.stations[1]!.codes.push("NS1");
    ds.stations[2]!.opened = "2999-01-01";
    ds.links.push({ from: "alder", to: "atlantis", line: "NSL", distanceKm: 1, minutes: 1 });
    ds.interchanges.push({ station: "alder", lines: ["NSL", "EWL"], walkMinutes: 3, source: "x" });
    const errors = validateDataset(ds, { today: "2026-12-11" }).join("\n");
    expect(errors).toMatch(/alder: coordinates outside Singapore/);
    expect(errors).toMatch(/code NS1 also used by alder/);
    expect(errors).toMatch(/cedar: opening date 2999-01-01 is in the future/);
    expect(errors).toMatch(/alder-atlantis.*unknown station/);
    expect(errors).toMatch(/interchange alder NSL\/EWL: bad lines/);
  });

  it("catches a network that falls apart", () => {
    const ds = fixtureDataset();
    ds.links = ds.links.filter((l) => l.line !== "BPLRT");
    const errors = validateDataset(ds).join("\n");
    expect(errors).toMatch(/not connected; cut off: .*ivy/);
    expect(errors).toMatch(/elm: on BPLRT but has no BPLRT link/);
  });
});
