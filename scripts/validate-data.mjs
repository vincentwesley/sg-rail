// Checks the bundled data for consistency. Pass --require-data to fail on an empty dataset (used before publishing).
import { readFile } from "node:fs/promises";
import { validateDataset } from "../dist/src/validate.js";

const readJson = async (p) => JSON.parse(await readFile(new URL(`../${p}`, import.meta.url), "utf8"));
const dataset = {
  stations: await readJson("data/stations.json"),
  links: await readJson("data/links.json"),
  interchanges: await readJson("data/interchanges.json"),
};
const meta = await readJson("data/meta.json");
const errors = validateDataset(dataset, { requireData: process.argv.includes("--require-data"), today: meta.asOf });
if (errors.length > 0) {
  console.error(`Data problems (${errors.length}):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`Data OK: ${dataset.stations.length} stations, ${dataset.links.length} links, ${dataset.interchanges.length} interchanges.`);
