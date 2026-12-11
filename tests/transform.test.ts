import { describe, expect, it } from "vitest";
import { toGeoJSON } from "../src/build/geojson.js";
import { compareWithLta, extractStationCodes } from "../src/build/lta.js";
import { buildDataset, lineFromLabel, parseWktPoint, slugify, type SparqlBinding } from "../src/build/transform.js";
import { validateDataset } from "../src/validate.js";

// FICTIONAL Wikidata-shaped rows: item ids, names and places are made up.
const E = "http://www.wikidata.org/entity/";
const uri = (v: string) => ({ type: "uri", value: v });
const lit = (v: string) => ({ type: "literal", value: v });
function row(q: string, name: string, extra: Record<string, string>): SparqlBinding {
  const b: SparqlBinding = { item: uri(E + q), itemLabel: lit(name) };
  for (const [k, v] of Object.entries(extra)) b[k] = k === "adj" ? uri(E + v) : lit(v);
  return b;
}
const pt = (lat: number, lon: number) => `Point(${lon} ${lat})`;
const T = "T00:00:00Z";

const bindings: SparqlBinding[] = [
  // East-west line A1..A3 plus a branch B1 off A3 (tagged with the parent line's name), and an LRT loop.
  row("Q9000001", "Aster", { code: "EW1", coord: pt(1.3, 103.8), opened: "1990-01-01" + T }),
  row("Q9000002", "Bellflower", { code: "EW2", coord: pt(1.3, 103.81), opened: "1990-01-01" + T, adj: "Q9000001", adjLineLabel: "East–West line" }),
  row("Q9000002", "Bellflower", { code: "DT1", coord: pt(1.3, 103.81), opened: "2015-05-05" + T, openedLineLabel: "Downtown line" }),
  row("Q9000002", "Bellflower", { code: "EW2", coord: pt(1.3, 103.81), opened: "1990-01-01" + T, openedLineLabel: "East West Line" }),
  row("Q9000003", "Camellia", { code: "EW3", coord: pt(1.3, 103.82), opened: "1990-01-01" + T }),
  row("Q9000004", "Daisy", { code: "CG1", coord: pt(1.31, 103.83), opened: "2001-01-01" + T, adj: "Q9000003", adjLineLabel: "East West line" }),
  row("Q9000005", "Edelweiss", { code: "DT2", coord: pt(1.31, 103.81), opened: "2015-05-05" + T }),
  row("Q9000006", "Foxglove", { code: "BP1", coord: pt(1.32, 103.81), opened: "2000-01-01" + T, adj: "Q9000008" }),
  row("Q9000006", "Foxglove", { code: "DT3", coord: pt(1.32, 103.81), opened: "2015-05-05" + T }),
  row("Q9000007", "Gardenia", { code: "BP2", coord: pt(1.325, 103.815), opened: "2000-01-01" + T }),
  row("Q9000008", "Heather", { code: "BP3", coord: pt(1.325, 103.805), opened: "2000-01-01" + T }),
  // Closed, future, unknown-line and non-rail items are left out.
  row("Q9000009", "Iris", { code: "BP4", coord: pt(1.33, 103.8), opened: "2000-01-01" + T, closed: "2019-01-13" + T }),
  row("Q9000010", "Jasmine", { code: "EW4", coord: pt(1.3, 103.83), opened: "2099-01-01" + T }),
  row("Q9000011", "Kalanchoe", { code: "JS9", coord: pt(1.34, 103.7), opened: "2099-01-01" + T }),
  row("Q9000012", "Lavender Bus Stop", { code: "12345", coord: pt(1.3, 103.8) }),
];

const build = (overrides = {}) => buildDataset({ results: { bindings } }, overrides, "2026-12-11");

describe("helpers", () => {
  it("maps line labels", () => {
    expect(lineFromLabel("East–West line")).toBe("EWL");
    expect(lineFromLabel("North East MRT line")).toBe("NEL");
    expect(lineFromLabel("Thomson–East Coast line")).toBe("TEL");
    expect(lineFromLabel("Changi Airport branch line")).toBe("CGL");
    expect(lineFromLabel("Something else")).toBeNull();
  });
  it("parses WKT points and slugs", () => {
    expect(parseWktPoint("Point(103.8 1.3)")).toEqual({ lat: 1.3, lon: 103.8 });
    expect(parseWktPoint("nonsense")).toBeNull();
    expect(slugify("Harbour Front's Café")).toBe("harbour-fronts-cafe");
  });
});

describe("buildDataset", () => {
  const { dataset, report } = build();
  const st = (id: string) => dataset.stations.find((s) => s.id === id);

  it("keeps open stations of known lines and says why others were left out", () => {
    expect(dataset.stations.map((s) => s.id).sort()).toEqual(
      ["aster", "bellflower", "camellia", "daisy", "edelweiss", "foxglove", "gardenia", "heather"].sort(),
    );
    expect(report.skipped.join("\n")).toMatch(/Iris.*closed/);
    expect(report.skipped.join("\n")).toMatch(/Jasmine.*opens 2099-01-01/);
    expect(report.warnings.join("\n")).toMatch(/Kalanchoe: codes of unknown lines ignored: JS9/);
    expect(report.errors).toEqual([]);
  });

  it("merges rows per station and records opening dates", () => {
    const b = st("bellflower")!;
    expect(b.codes).toEqual(["DT1", "EW2"]);
    expect(b.lines).toEqual(["EWL", "DTL"]);
    expect(b.opened).toBe("1990-01-01");
    expect(b.openedOnLine).toEqual({ EWL: "1990-01-01", DTL: "2015-05-05" });
    expect(b).toMatchObject({ lat: 1.3, lon: 103.81, wikidata: "Q9000002" });
  });

  it("links stations by code order and by Wikidata adjacency", () => {
    const has = (a: string, b: string, line: string) =>
      dataset.links.some((l) => l.line === line && [l.from, l.to].sort().join() === [a, b].sort().join());
    expect(has("aster", "bellflower", "EWL")).toBe(true);
    expect(has("bellflower", "camellia", "EWL")).toBe(true);
    // Branch tagged "East West line" becomes the Changi branch line, and the junction joins it.
    expect(has("camellia", "daisy", "CGL")).toBe(true);
    expect(st("camellia")!.lines).toEqual(["EWL", "CGL"]);
    // Loop closure only from adjacency.
    expect(has("foxglove", "heather", "BPLRT")).toBe(true);
    expect(report.adjacencyOnlyLinks).toEqual(expect.arrayContaining(["Daisy - Camellia (CGL)", "Foxglove - Heather (BPLRT)"]));
    expect(report.unconfirmedLinks).toContain("Bellflower - Camellia (EWL)");
    for (const l of dataset.links) expect(l.minutes).toBeGreaterThan(0);
  });

  it("produces data that passes validation", () => {
    expect(validateDataset(dataset, { requireData: true, today: "2026-12-11" })).toEqual([]);
    expect(dataset.interchanges.find((i) => i.station === "camellia")).toMatchObject({
      lines: ["EWL", "CGL"],
      source: "estimate: default",
    });
  });

  it("applies sourced overrides and rejects unsourced ones", () => {
    const ok = build({
      removeLinks: [{ from: "BP1", to: "BP3", line: "BPLRT", source: "test" }],
      addLinks: [{ from: "BP3", to: "DT3", line: "BPLRT", source: "test" }],
      interchanges: [{ station: "EW3", lines: ["EWL", "CGL"], walkMinutes: 1, source: "test: same platform" }],
    });
    expect(ok.report.errors).toEqual([]);
    expect(ok.dataset.interchanges.find((i) => i.station === "camellia")).toMatchObject({ walkMinutes: 1 });
    expect(ok.report.warnings.join("\n")).not.toMatch(/no such link/);
    const bad = build({ addLinks: [{ from: "EW1", to: "ZZ9", line: "EWL", source: "" }] });
    expect(bad.report.errors.join("\n")).toMatch(/no source/);
    expect(bad.report.errors.join("\n")).toMatch(/unknown station code ZZ9/);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(build().dataset)).toBe(JSON.stringify(dataset));
  });

  it("exports GeoJSON points and lines", () => {
    const gj = toGeoJSON(dataset);
    expect(gj.features.filter((f) => f.geometry.type === "Point")).toHaveLength(dataset.stations.length);
    expect(gj.features.filter((f) => f.geometry.type === "LineString")).toHaveLength(dataset.links.length);
    const p = gj.features[0]!;
    expect(p.geometry.coordinates).toEqual([dataset.stations[0]!.lon, dataset.stations[0]!.lat]);
  });
});

describe("LTA check", () => {
  it("reads codes from CSV and from UTF-16 text", () => {
    const csv = Buffer.from("stn_code,mrt_station_english\nNS1,Somewhere\nTE22A,X\nSTC,Y\nJS1,Future\n", "utf8");
    expect(extractStationCodes(csv)).toEqual({ known: ["NS1", "TE22A", "STC"], unknownLines: ["JS1"] });
    const u16 = Buffer.from("EW12\tCE2", "utf16le");
    expect(extractStationCodes(u16).known.sort()).toEqual(["CE2", "EW12"]);
  });
  it("flags codes LTA has and we lack", () => {
    expect(compareWithLta(["NS1", "NS2"], ["NS1", "NS3"])).toEqual({ missing: ["NS3"], extra: ["NS2"], ltaCount: 2, ourCount: 2 });
  });
});
