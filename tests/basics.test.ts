import { describe, expect, it } from "vitest";
import { DEFAULT_TRANSFER_MINUTES, estimateLinkMinutes, TRAVEL_MODEL } from "../src/estimate.js";
import { distanceKm, inSingapore } from "../src/geo.js";
import { MinHeap } from "../src/heap.js";
import { compareCodes, looksLikeStationCode, parseCode } from "../src/lines.js";

describe("geo", () => {
  it("measures great-circle distance", () => {
    expect(distanceKm({ lat: 1.3, lon: 103.8 }, { lat: 1.3, lon: 103.9 })).toBeCloseTo(11.12, 1);
    expect(distanceKm({ lat: 1.3, lon: 103.8 }, { lat: 1.3, lon: 103.8 })).toBe(0);
  });
  it("knows roughly where Singapore is", () => {
    expect(inSingapore({ lat: 1.35, lon: 103.82 })).toBe(true);
    expect(inSingapore({ lat: 51.5, lon: -0.1 })).toBe(false);
  });
});

describe("estimates", () => {
  it("follows the published model and rounds to half minutes", () => {
    // 1.5 km MRT: 0.5 + 1.8 / 45 * 60 = 2.9 -> 3
    expect(estimateLinkMinutes(1.5, "MRT")).toBe(3);
    // 0.6 km LRT: 0.4 + 0.72 / 25 * 60 = 2.128 -> 2
    expect(estimateLinkMinutes(0.6, "LRT")).toBe(2);
    expect(estimateLinkMinutes(0, "MRT")).toBe(TRAVEL_MODEL.roundTo);
    expect(DEFAULT_TRANSFER_MINUTES).toBeGreaterThan(0);
  });
});

describe("station codes", () => {
  it("parses codes of known lines", () => {
    expect(parseCode("NS24")).toMatchObject({ prefix: "NS", number: 24, suffix: "", line: "NSL" });
    expect(parseCode("te22a")).toMatchObject({ prefix: "TE", number: 22, suffix: "A", line: "TEL" });
    expect(parseCode("STC")).toMatchObject({ prefix: "STC", number: null, line: "SKLRT" });
    expect(parseCode("CE1")?.line).toBe("CCL");
    expect(parseCode("CG2")?.line).toBe("CGL");
    expect(parseCode("JS1")).toBeNull();
    expect(parseCode("NSX")).toBeNull();
    expect(looksLikeStationCode("JS1")).toBe(true);
    expect(looksLikeStationCode("hello world")).toBe(false);
  });
  it("orders codes numerically", () => {
    expect(["NS10", "NS2", "TE23", "TE22A", "TE22"].sort(compareCodes)).toEqual(["NS2", "NS10", "TE22", "TE22A", "TE23"]);
  });
});

describe("MinHeap", () => {
  it("pops in order", () => {
    const h = new MinHeap<number>((a, b) => a < b);
    for (const n of [5, 1, 4, 1, 9, 2, 6]) h.push(n);
    const out: number[] = [];
    while (h.size) out.push(h.pop()!);
    expect(out).toEqual([1, 1, 2, 4, 5, 6, 9]);
    expect(h.pop()).toBeUndefined();
  });
});
