# How the data is made

## Pipeline
1. `npm run data:fetch` runs one SPARQL query against Wikidata (`scripts/fetch-wikidata.mjs`) for every item in Singapore with a station code (P296), with its coordinates (P625), opening dates (P1619, with the line qualifier P81 when present), adjacent stations (P197, with P81) and closing date (P3999). The raw answer is saved to `data/source/wikidata-stations.json` (CC0) so builds are reproducible.
2. `npm run data:build` (`src/build/transform.ts`) keeps codes of known lines, drops stations that are closed or not open yet as of the fetch date, and builds:
   - **stations**: one per Wikidata item; `opened` is the earliest past opening date.
   - **links**: consecutive codes on each prefix (NS1-NS2, TE22-TE22A-TE23...) plus Wikidata's adjacent-station links, which add loops and branch junctions (Bukit Panjang, Sengkang and Punggol LRT loops, the Changi Airport branch, the Circle Line extension). The build prints links found by only one of the two methods so a person can check them.
   - **interchanges**: every pair of lines at a station.
   - Hand corrections from `data/source/overrides.json`, each with a source.
3. The result is validated (unique codes, coordinates inside Singapore, no future opening dates, every station linked, the whole network connected) and written only if it passes.

## Estimates
Times are not timetable data.

- In-train minutes per link: `dwell + (straight-line km x 1.2) / speed x 60`, rounded to 0.5 min (minimum 0.5). MRT: 45 km/h, 0.5 min dwell. LRT: 25 km/h, 0.4 min dwell. The 1.2 factor allows for track that is not straight. Constants: `TRAVEL_MODEL` in `src/estimate.ts`.
- Line changes: 5 minutes (`DEFAULT_TRANSFER_MINUTES`) unless an override with a source gives a better figure.
- Routing picks the lowest estimated total, then the fewest changes. Links are treated as two-way, including LRT loops.

These are assumptions chosen for this package, not figures published by LTA or the operators. Better sourced figures are welcome as overrides.

## Keeping up with LTA
`npm run check:lta -- <file>` compares our codes with LTA's station-code list (download "Train Station Codes and Chinese Names" from LTA DataMall's static datasets; `.xls` or `.csv`). It exits with an error when LTA lists codes we lack, including codes of lines this package does not know yet (for example a newly opened line).
