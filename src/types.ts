/** Line ids used across the dataset. */
export type LineId = "NSL" | "EWL" | "CGL" | "NEL" | "CCL" | "DTL" | "TEL" | "BPLRT" | "SKLRT" | "PGLRT";

export type RailSystem = "MRT" | "LRT";

export interface Line {
  id: LineId;
  name: string;
  system: RailSystem;
  /** Station code prefixes that belong to this line, e.g. ["CC", "CE"] for the Circle Line. */
  codePrefixes: readonly string[];
}

export interface Station {
  /** Stable slug of the station name, e.g. "dhoby-ghaut". */
  id: string;
  name: string;
  /** Official station codes, e.g. ["NS24", "NE6", "CC1"]. */
  codes: string[];
  /** Lines that stop here. A line can serve a station without a code of its own (e.g. a branch junction). */
  lines: LineId[];
  /** WGS84 latitude. */
  lat: number;
  /** WGS84 longitude. */
  lon: number;
  /** Earliest opening date of the station, ISO 8601 (YYYY-MM-DD). */
  opened: string;
  /** Opening date per line where the source gives one. */
  openedOnLine?: Partial<Record<LineId, string>>;
  /** Wikidata item id the record was built from, e.g. "Q123". */
  wikidata?: string;
}

/** Two neighbouring stations on one line. Links are undirected. */
export interface Link {
  from: string;
  to: string;
  line: LineId;
  /** Straight-line distance between the two stations in km. */
  distanceKm: number;
  /** Estimated in-train minutes, from a simple model (see `TRAVEL_MODEL`). Not timetable data. */
  minutes: number;
}

/** Changing between two lines at one station. */
export interface Interchange {
  station: string;
  lines: [LineId, LineId];
  /** Estimated minutes to change lines, including walking. */
  walkMinutes: number;
  /** Where the figure comes from ("estimate: default" when no better source is recorded). */
  source: string;
}

export interface Dataset {
  stations: Station[];
  links: Link[];
  interchanges: Interchange[];
}

export interface LatLon {
  lat: number;
  lon: number;
}

export interface RouteLeg {
  line: LineId;
  /** Stations on this leg, from boarding to alighting, inclusive. */
  stations: Station[];
  minutes: number;
}

export interface RouteTransfer {
  station: Station;
  fromLine: LineId;
  toLine: LineId;
  walkMinutes: number;
}

export interface Route {
  from: Station;
  to: Station;
  /** Every station passed through, in order, including both ends. */
  stations: Station[];
  legs: RouteLeg[];
  transfers: RouteTransfer[];
  /** Estimated total minutes (in-train plus transfers). */
  minutes: number;
  /** Number of stops travelled (stations after the first). */
  stops: number;
  /** Always true: times are model estimates, not timetable data. */
  estimate: true;
}

export interface RouteOptions {
  /** Use this many minutes for every line change instead of the dataset's per-interchange estimates. */
  transferMinutes?: number;
  /** Lines the route must not use. */
  avoidLines?: LineId[];
}

export interface NearestOptions {
  /** How many stations to return (default 1). */
  limit?: number;
  /** Only stations on this line. */
  line?: LineId;
  /** Only MRT or only LRT stations. */
  system?: RailSystem;
}

export interface NearestResult {
  station: Station;
  distanceKm: number;
}
