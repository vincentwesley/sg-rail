# Next session

## Status
- Status: Building
- Updated: 2026-12-11
- This session: set up the package (TypeScript, Vitest, ESLint, CI, MIT code + CC BY 4.0 data licences, SECURITY, README), the Wikidata data pipeline, routing/stops/nearest helpers, the LTA station-count check, and tests (34 passing). No station data yet: this cloud session cannot reach Wikidata, OSM, LTA or data.gov.sg.
- Next step: generate the station data (`npm run data:fetch && npm run data:build`) on a machine that can reach query.wikidata.org, review the printed link report, fix with sourced overrides, commit the data.
- Waiting on Vin: run the Windows steps below to fetch the data, check it against LTA and push it; later, publish to npm.

## Before anything
- Read `CLAUDE.md` (safety rules + project rules). Check open PRs and branches; Vin's main account may touch this repo.
- `npm ci --ignore-scripts`, then `npm run check && npm run build && node scripts/validate-data.mjs`.

## How to work here
- Data is generated, never typed by hand. `data/source/wikidata-stations.json` is the raw Wikidata snapshot (CC0); `data/source/overrides.json` holds sourced corrections.
- `npm run data:build` prints: skipped items (closed / not yet open), links found only from code numbering, links found only from Wikidata adjacency, warnings, errors. Read all of it the first time. Expect adjacency-only links for LRT loops, the Changi Airport branch (Tanah Merah - Expo) and the Circle Line extension (Promenade - Bayfront). Anything odd: fix on Wikidata or add an override with a source.
- The real-data tests in `tests/bundled-data.test.ts` are skipped until data exists; they then check every line, size, a few well-known interchanges and routing.
- Times are estimates (`docs/data.md`). Keep the labels.

## Current state
- Package API: `stations`, `links`, `interchanges`, `getStation`, `stationsOnLine`, `shortestRoute`, `stopsBetween`, `nearestStation(s)`, `createNetwork`, `validateDataset`, `LINES`, `TRAVEL_MODEL`.
- Exports plain JSON and GeoJSON under `sg-rail/data/*`.
- `prepublishOnly` refuses to publish an empty or inconsistent dataset.

## Known gaps
- No station data committed yet (blocked on network, see Status).
- The Wikidata query and transform are tested against fictional rows shaped like Wikidata's answer, not yet against the live answer. First real run may need small fixes.
- `check:lta` needs LTA's file downloaded by hand (DataMall static datasets, "Train Station Codes and Chinese Names").
- Interchange times are a flat 5-minute estimate until sourced overrides are added.

## Waiting on Vin
1. **Generate the data on your Windows PC** (blocked in cloud sessions; takes a few minutes). In PowerShell:
   1. Install Node.js 24 LTS (nodejs.org) and Git if you don't have them. Check with `node -v` (should say v24).
   2. Get the PR branch:
      `git clone https://github.com/vincentwesley/sg-rail.git` then `cd sg-rail` then `git checkout claude/project-thread-1s9rm5`
      (already cloned? `git fetch` then `git checkout claude/project-thread-1s9rm5` then `git pull`)
   3. `npm ci --ignore-scripts`
   4. `npm run data:fetch` (downloads station records from Wikidata into `data/source/`)
   5. `npm run data:build` (writes `data/*.json` and the GeoJSON). If it ends with "Not written", stop and paste the whole output to Claude.
   6. `npm test` (the real-data tests now run; all should pass)
2. **LTA check** (same window):
   1. Go to datamall.lta.gov.sg, Static Datasets, and download "Train Station Codes and Chinese Names". Unzip it somewhere outside the repo, e.g. your Downloads folder.
   2. `node scripts/check-lta.mjs "C:\Users\<you>\Downloads\<file>.xls"`
      It ends with "up to date" when sg-rail has every station LTA lists. If it says "behind", paste the output to Claude instead of committing.
3. **Commit and push the data** (only after steps 1 and 2 pass):
   1. `git config user.name vincentwesley`
   2. `git config user.email 221810966+vincentwesley@users.noreply.github.com`
   3. `git add data` then `git commit -m "Generate station data from Wikidata"` then `git push`
   CI then runs on PR #1 with the real data. Don't commit the LTA file.
4. **Publish to npm** (your token, your yes; after 1 and 2 pass):
   1. `npm login` (account with 2FA on).
   2. `npm view sg-rail` should still say 404 (name was free on 2026-12-11).
   3. `npm publish --access public` from a clean checkout of `main` (runs checks and data validation first).
5. **Data licence default:** I picked CC BY 4.0 for `data/` (credits Vin's Atelier; Wikidata input is CC0, so this is allowed). Say if you'd rather use CC0.
