# sg-rail

Singapore's MRT and LRT network as one small, typed, tested package: every station with its codes, lines, coordinates and opening date, the links between stations with estimated travel times, interchange times, and helpers for the shortest route, the stops between two stations and the nearest station to a point. Ships as an npm package and as plain JSON and GeoJSON.

By Vin, [Vin's Atelier](https://vwesley.dev).

> **Status:** the code, tests and data pipeline are ready; the station data has not been generated yet and the package is not on npm yet. See `docs/next-session.md`.

## Install

```sh
npm install sg-rail
```

Node 20.10 or later (ES modules). No runtime dependencies, no network calls.

## Usage

```js
import { shortestRoute, stopsBetween, nearestStation, getStation, stationsOnLine } from "sg-rail";

const route = shortestRoute("Jurong East", "Pasir Ris");
console.log(`${route.minutes} min (estimate), ${route.stops} stops, ${route.transfers.length} changes`);
for (const leg of route.legs) {
  console.log(`${leg.line}: ${leg.stations[0].name} -> ${leg.stations.at(-1).name}`);
}

stopsBetween("NS1", "NS4").map((s) => s.name); // stations strictly between, along the shortest route
nearestStation({ lat: 1.2995, lon: 103.8455 }); // { station, distanceKm }
getStation("cc1"); // by code, id ("dhoby-ghaut") or name, any case
stationsOnLine("DTL"); // in station-code order
shortestRoute("Bishan", "Expo", { avoidLines: ["TEL"], transferMinutes: 3 });
```

Plain data, without the helpers:

```js
import stations from "sg-rail/data/stations.json" with { type: "json" };
```

| File | Contents |
| --- | --- |
| `data/stations.json` | `{ id, name, codes, lines, lat, lon, opened, openedOnLine?, wikidata }` |
| `data/links.json` | `{ from, to, line, distanceKm, minutes }`, undirected, one per neighbouring pair per line |
| `data/interchanges.json` | `{ station, lines, walkMinutes, source }` |
| `data/lines.json` | line ids, names, MRT/LRT, code prefixes |
| `data/sg-rail.geojson` | stations as Points, links as straight LineStrings (not track geometry) |
| `data/meta.json` | when the data was built, from what, and the estimate model |

Lines: `NSL`, `EWL`, `CGL` (East West Line, Changi Airport branch), `NEL`, `CCL`, `DTL`, `TEL`, `BPLRT`, `SKLRT`, `PGLRT`.

## Travel times are estimates

Link and interchange minutes come from a simple model, not from timetables: in-train time is
`dwell + (straight-line km x 1.2) / average speed` (MRT 45 km/h with 0.5 min dwell, LRT 25 km/h with 0.4 min dwell), and every line change defaults to 5 minutes unless `data/source/overrides.json` records a sourced figure. Routes carry `estimate: true`. Use them to compare routes, not to promise arrival times. Details: `docs/data.md`.

## Data sources and licences

- **Code:** MIT (`LICENSE`).
- **Data** (`data/`): CC BY 4.0, credit "sg-rail by Vin's Atelier" (`data/LICENSE.md`). Built from [Wikidata](https://www.wikidata.org) (CC0 1.0). No OpenStreetMap data is used, so no ODbL terms apply.
- The station-count check (`npm run check:lta`) reads LTA's station-code list, which you download yourself from LTA DataMall. That file is not included or redistributed.

Not affiliated with or endorsed by the Land Transport Authority, SMRT or SBS Transit. Line names and station codes are used only to identify stations.

## Maintaining the data

```sh
npm run data:fetch   # downloads Wikidata's station records into data/source/ (needs network)
npm run data:build   # builds data/*.json and GeoJSON; prints links to review; fails on any inconsistency
npm run check:lta -- path/to/lta-station-codes.xls   # exits 1 if LTA lists codes sg-rail lacks
```

Corrections go in `data/source/overrides.json`, each with a source. Fix upstream on Wikidata where you can.

## Secrets and network

None needed. The package makes no network calls. Only the maintainer script `data:fetch` contacts `query.wikidata.org`.

## Warranty

Provided as is, no warranty. Check official sources before relying on this data for anything that matters.
