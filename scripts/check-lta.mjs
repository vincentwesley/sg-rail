// Flags when this dataset falls behind LTA's list of station codes.
// Usage: npm run check:lta -- <path to LTA's "Train Station Codes and Chinese Names" file (.xls, .csv or .txt)>
// Download the file yourself from LTA DataMall's static datasets; it is not redistributed here.
import { readFile } from "node:fs/promises";
import { compareWithLta, extractStationCodes } from "../dist/src/build/lta.js";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run check:lta -- <LTA station code file>");
  process.exit(2);
}
const { known, unknownLines } = extractStationCodes(await readFile(path));
if (known.length === 0) {
  console.error("No station codes found in that file. If it is .xlsx, save it as .csv first.");
  process.exit(2);
}
const stations = JSON.parse(await readFile(new URL("../data/stations.json", import.meta.url), "utf8"));
const cmp = compareWithLta(stations.flatMap((s) => s.codes), known);

console.log(`LTA lists ${cmp.ltaCount} codes; sg-rail has ${cmp.ourCount} codes across ${stations.length} stations.`);
if (unknownLines.length > 0) console.log(`LTA lists codes of lines sg-rail does not know yet: ${unknownLines.join(", ")}`);
if (cmp.extra.length > 0) console.log(`In sg-rail but not in LTA's list: ${cmp.extra.join(", ")}`);
if (cmp.missing.length > 0 || unknownLines.length > 0) {
  console.error(`sg-rail is behind LTA. Missing: ${cmp.missing.join(", ") || "(none)"}`);
  process.exit(1);
}
console.log("sg-rail is up to date with LTA's list.");
