// Builds data/*.json and data/sg-rail.geojson from data/source/. Run: npm run data:build
import { readFile, writeFile } from "node:fs/promises";
import { buildDataset } from "../dist/src/build/transform.js";
import { toGeoJSON } from "../dist/src/build/geojson.js";
import { LINES } from "../dist/src/lines.js";
import { TRAVEL_MODEL, DEFAULT_TRANSFER_MINUTES } from "../dist/src/estimate.js";
import { validateDataset } from "../dist/src/validate.js";

const file = (p) => new URL(`../${p}`, import.meta.url);
const readJson = async (p) => JSON.parse(await readFile(file(p), "utf8"));
const writeJson = (p, v) => writeFile(file(p), `${JSON.stringify(v, null, 2)}\n`);

let source;
try {
  source = await readJson("data/source/wikidata-stations.json");
} catch {
  console.error("data/source/wikidata-stations.json is missing. Run npm run data:fetch first.");
  process.exit(1);
}
const overrides = await readJson("data/source/overrides.json");
// Judge "open today" by the fetch date, so rebuilding an old snapshot gives the same result.
const asOf = source.fetchedAt.slice(0, 10);
const { dataset, report } = buildDataset(source.results, overrides, asOf);

const section = (title, list) => {
  if (list.length === 0) return;
  console.log(`\n${title} (${list.length}):`);
  for (const line of list) console.log(`  - ${line}`);
};
section("Skipped Wikidata items", report.skipped);
section("Links from code numbering only (check these)", report.unconfirmedLinks);
section("Links from Wikidata adjacency only (check these)", report.adjacencyOnlyLinks);
section("Warnings", report.warnings);
const problems = [...report.errors, ...validateDataset(dataset, { requireData: true, today: asOf })];
section("Errors", problems);
if (problems.length > 0) {
  console.error("\nNot written: fix the errors above (data/source/overrides.json, or upstream on Wikidata).");
  process.exit(1);
}

await writeJson("data/stations.json", dataset.stations);
await writeJson("data/links.json", dataset.links);
await writeJson("data/interchanges.json", dataset.interchanges);
await writeJson("data/lines.json", LINES);
await writeJson("data/sg-rail.geojson", toGeoJSON(dataset));
await writeJson("data/meta.json", {
  status: "generated",
  asOf,
  stations: dataset.stations.length,
  links: dataset.links.length,
  interchanges: dataset.interchanges.length,
  sources: [{ name: "Wikidata", url: "https://www.wikidata.org", licence: "CC0-1.0", fetchedAt: source.fetchedAt }],
  estimates: {
    note: "Link minutes and interchange minutes are model estimates, not timetable data. See docs/data.md.",
    travelModel: TRAVEL_MODEL,
    defaultTransferMinutes: DEFAULT_TRANSFER_MINUTES,
  },
  licence: "CC-BY-4.0 (see data/LICENSE.md)",
});
console.log(`\nWrote ${dataset.stations.length} stations, ${dataset.links.length} links, ${dataset.interchanges.length} interchanges (as of ${asOf}).`);
