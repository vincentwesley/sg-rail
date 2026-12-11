import { describe, expect, it } from "vitest";
import { createNetwork } from "../src/network.js";
import { fixtureDataset } from "./fixtures/network.js";

const net = createNetwork(fixtureDataset());
const ids = (list: { id: string }[]) => list.map((s) => s.id);

describe("getStation", () => {
  it("finds by id, code and name, ignoring case and punctuation", () => {
    expect(net.getStation("cedar")?.id).toBe("cedar");
    expect(net.getStation("ew2")?.id).toBe("cedar");
    expect(net.getStation("NS3")?.id).toBe("cedar");
    expect(net.getStation("  CEDAR ")?.id).toBe("cedar");
    expect(net.getStation("nowhere")).toBeUndefined();
  });
});

describe("shortestRoute", () => {
  it("rides one line without transfers", () => {
    const r = net.shortestRoute("alder", "dogwood");
    expect(r).not.toBeNull();
    expect(ids(r!.stations)).toEqual(["alder", "birch", "cedar", "dogwood"]);
    expect(r!.legs).toHaveLength(1);
    expect(r!.legs[0]!.line).toBe("NSL");
    expect(r!.transfers).toEqual([]);
    expect(r!.minutes).toBe(6);
    expect(r!.stops).toBe(3);
    expect(r!.estimate).toBe(true);
  });

  it("changes lines and counts the walk", () => {
    const r = net.shortestRoute("alder", "fir")!;
    expect(ids(r.stations)).toEqual(["alder", "birch", "cedar", "fir"]);
    expect(r.legs.map((l) => l.line)).toEqual(["NSL", "EWL"]);
    expect(ids(r.legs[0]!.stations)).toEqual(["alder", "birch", "cedar"]);
    expect(ids(r.legs[1]!.stations)).toEqual(["cedar", "fir"]);
    expect(r.transfers).toHaveLength(1);
    expect(r.transfers[0]).toMatchObject({ fromLine: "NSL", toLine: "EWL", walkMinutes: 3 });
    expect(r.transfers[0]!.station.id).toBe("cedar");
    expect(r.minutes).toBe(2 + 2 + 3 + 2);
    expect(r.legs.reduce((t, l) => t + l.minutes, 0) + 3).toBe(r.minutes);
  });

  it("weighs transfer time against in-train time", () => {
    // Birch -> Hazel: CCL direct is 1 minute; via Cedar is 2 + 3 + 2.
    expect(ids(net.shortestRoute("birch", "hazel")!.stations)).toEqual(["birch", "hazel"]);
    // Alder -> Hazel: NSL then CCL at Birch = 2 + 4 + 1 = 7; via Cedar = 4 + 3 + 2 = 9.
    const r = net.shortestRoute("alder", "hazel")!;
    expect(ids(r.stations)).toEqual(["alder", "birch", "hazel"]);
    expect(r.minutes).toBe(7);
    // With a 10-minute change everywhere both need one change; via Birch is still faster (2+10+1 vs 4+10+2).
    expect(net.shortestRoute("alder", "hazel", { transferMinutes: 10 })!.minutes).toBe(13);
  });

  it("can avoid lines", () => {
    const r = net.shortestRoute("alder", "hazel", { avoidLines: ["CCL"] })!;
    expect(ids(r.stations)).toEqual(["alder", "birch", "cedar", "hazel"]);
    expect(net.shortestRoute("alder", "ivy", { avoidLines: ["BPLRT"] })).toBeNull();
  });

  it("uses a loop in the shorter direction", () => {
    expect(ids(net.shortestRoute("elm", "juniper")!.stations)).toEqual(["elm", "juniper"]);
  });

  it("handles the same station and unknown stations", () => {
    const r = net.shortestRoute("cedar", "EW2")!;
    expect(r.minutes).toBe(0);
    expect(r.legs).toEqual([]);
    expect(ids(r.stations)).toEqual(["cedar"]);
    expect(() => net.shortestRoute("cedar", "atlantis")).toThrow(/Unknown station/);
  });

  it("returns null when stations are not connected", () => {
    const ds = fixtureDataset();
    ds.links = ds.links.filter((l) => l.line !== "BPLRT" || l.from === "ivy");
    const cut = createNetwork(ds);
    expect(cut.shortestRoute("alder", "ivy")).toBeNull();
  });
});

describe("stopsBetween", () => {
  it("lists intermediate stations only", () => {
    expect(ids(net.stopsBetween("alder", "elm"))).toEqual(["birch", "cedar", "dogwood"]);
    expect(net.stopsBetween("alder", "birch")).toEqual([]);
    expect(net.stopsBetween("alder", "alder")).toEqual([]);
  });
});

describe("stationsOnLine", () => {
  it("orders stations by code", () => {
    expect(ids(net.stationsOnLine("NSL"))).toEqual(["alder", "birch", "cedar", "dogwood", "elm"]);
    expect(ids(net.stationsOnLine("EWL"))).toEqual(["fir", "cedar", "hazel"]);
  });
});

describe("nearestStations", () => {
  it("sorts by distance and respects filters", () => {
    expect(net.nearestStation({ lat: 1.3201, lon: 103.8001 })?.station.id).toBe("cedar");
    const three = net.nearestStations({ lat: 1.32, lon: 103.8 }, { limit: 3 });
    expect(three).toHaveLength(3);
    expect(three[0]!.distanceKm).toBeCloseTo(0, 5);
    expect(three[1]!.distanceKm).toBeLessThanOrEqual(three[2]!.distanceKm);
    expect(net.nearestStation({ lat: 1.32, lon: 103.8 }, { line: "BPLRT" })?.station.id).toBe("elm");
    expect(net.nearestStation({ lat: 1.3, lon: 103.8 }, { system: "LRT" })?.station.id).toBe("elm");
    expect(net.nearestStations({ lat: 1.3, lon: 103.8 }, { limit: 0 })).toEqual([]);
  });
});
