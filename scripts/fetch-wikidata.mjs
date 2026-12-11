// Downloads Singapore MRT/LRT station data from Wikidata (CC0) into data/source/wikidata-stations.json.
// Maintainer tool: needs network access to query.wikidata.org. Run: npm run data:fetch
import { writeFile } from "node:fs/promises";

const ENDPOINT = "https://query.wikidata.org/sparql";
// Wikidata asks automated clients for a descriptive User-Agent with a way to reach the maintainer.
const USER_AGENT = "sg-rail-data-builder/0.1 (https://github.com/vincentwesley/sg-rail)";

// Every item in Singapore (P17 = Q334) with a station code (P296) that looks like an MRT/LRT code.
// The builder keeps only codes of known lines and only stations open today.
export const QUERY = `
SELECT ?item ?itemLabel ?code ?coord ?opened ?openedLineLabel ?adj ?adjLineLabel ?closed WHERE {
  ?item wdt:P17 wd:Q334 ;
        wdt:P296 ?code .
  FILTER(REGEX(?code, "^[A-Z]{2,3}[0-9]*[A-Z]?$"))
  OPTIONAL { ?item wdt:P625 ?coord . }
  OPTIONAL { ?item p:P1619 ?os . ?os ps:P1619 ?opened . OPTIONAL { ?os pq:P81 ?openedLine . } }
  OPTIONAL { ?item p:P197 ?as . ?as ps:P197 ?adj . OPTIONAL { ?as pq:P81 ?adjLine . } }
  OPTIONAL { ?item wdt:P3999 ?closed . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
}`;

const res = await fetch(ENDPOINT, {
  method: "POST",
  headers: {
    "User-Agent": USER_AGENT,
    Accept: "application/sparql-results+json",
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: new URLSearchParams({ query: QUERY }),
});
if (!res.ok) {
  console.error(`Wikidata query failed: HTTP ${res.status}`);
  process.exit(1);
}
const results = await res.json();
const rows = results?.results?.bindings?.length ?? 0;
if (rows === 0) {
  console.error("Wikidata returned no rows; nothing written.");
  process.exit(1);
}
const out = {
  source: "Wikidata (https://www.wikidata.org), CC0 1.0",
  endpoint: ENDPOINT,
  fetchedAt: new Date().toISOString(),
  query: QUERY.trim(),
  results,
};
await writeFile(new URL("../data/source/wikidata-stations.json", import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
console.log(`Saved ${rows} rows to data/source/wikidata-stations.json`);
