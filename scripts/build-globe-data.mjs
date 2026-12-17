// Regenerates the Globe Guess country list and flags:
//   NODE_PATH=<dir>/node_modules bun scripts/build-globe-data.mjs
// Needs these packages somewhere on NODE_PATH (they are not app dependencies):
//   world-atlas topojson-client d3-geo world-countries flag-icons
// Outlines come from Natural Earth (via world-atlas), names from world-countries, flags from flag-icons.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const topojson = require("topojson-client");
const d3 = require("d3-geo");
const countries = require("world-countries");
const atlas = require("world-atlas/countries-50m.json");
const flagDir = join(dirname(require.resolve("flag-icons/package.json")), "flags", "4x3");

const SIZE = 1000;
const PAD = 30;
const EARTH_KM2 = 6371 ** 2;

/** Countries most people can place; the first level only uses these. */
const FAMOUS = new Set(
  `US CA MX BR AR CL PE CO CU GB IE FR ES PT IT DE NL BE CH AT SE NO FI DK PL GR TR RU UA EG ZA NG KE MA
   SA IR IQ IL IN PK CN JP KR TH VN ID PH AU NZ IS MG`.split(/\s+/),
);

/** Names people actually type that the source list does not carry. */
const EXTRA_NAMES = {
  US: ["USA", "America", "United States of America"],
  GB: ["UK", "Great Britain", "Britain", "England"],
  AE: ["UAE", "Emirates"],
  CD: ["Democratic Republic of the Congo", "Congo Kinshasa", "DRC"],
  CG: ["Congo", "Congo Brazzaville"],
  CI: ["Cote d'Ivoire", "Ivory Coast"],
  CZ: ["Czech Republic"],
  MM: ["Burma"],
  NL: ["Holland"],
  TR: ["Turkey", "Turkiye"],
  SZ: ["Swaziland"],
  MK: ["Macedonia"],
  TL: ["East Timor"],
  CV: ["Cabo Verde"],
  KR: ["Korea"],
  VA: ["Vatican"],
  BA: ["Bosnia"],
};

const DISPLAY = { CD: "DR Congo", CG: "Republic of the Congo" };

const byNumeric = new Map(countries.map((c) => [c.ccn3, c]));
const features = topojson.feature(atlas, atlas.objects.countries).features;

function polygonsOf(geometry) {
  return geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
}

/** Drops far-away territories (French Guiana, Hawaii...) so the outline shows the country itself. */
function homeland(geometry) {
  const parts = polygonsOf(geometry).map((coordinates) => {
    const polygon = { type: "Polygon", coordinates };
    return { coordinates, area: d3.geoArea(polygon), centre: d3.geoCentroid(polygon) };
  });
  parts.sort((a, b) => b.area - a.area);
  const main = parts[0];
  const reach = Math.max(0.12, 3.5 * Math.sqrt(main.area / Math.PI));
  const kept = parts.filter(
    (part) => part.area >= main.area * 0.2 || d3.geoDistance(part.centre, main.centre) < reach,
  );
  return { type: "MultiPolygon", coordinates: kept.map((part) => part.coordinates) };
}

/** Rounds to whole pixels and drops points and islands too small to see. */
function simplify(path) {
  const rings = path
    .split("M")
    .filter(Boolean)
    .map((ring) =>
      ring
        .replace(/Z/g, "")
        .split("L")
        .map((pair) => pair.split(",").map((n) => Math.round(Number(n)))),
    );
  const out = [];
  for (const ring of rings) {
    const points = [];
    for (const [x, y] of ring) {
      const last = points[points.length - 1];
      if (!last || Math.hypot(x - last[0], y - last[1]) >= 3) points.push([x, y]);
    }
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (points.length >= 3 && span >= 6) out.push(points);
  }
  if (out.length === 0 && rings.length > 0) out.push(rings.sort((a, b) => b.length - a.length)[0]);
  return out.map((points) => `M${points.map((p) => p.join(" ")).join("L")}Z`).join("");
}

const rows = [];
const seen = new Set();
// Biggest first, so a stray reef sharing a country's id never replaces the country.
features.sort((a, b) => d3.geoArea(b) - d3.geoArea(a));
for (const feature of features) {
  const country = byNumeric.get(feature.id);
  if (!country || !country.independent || seen.has(country.cca2)) continue;
  seen.add(country.cca2);
  const code = country.cca2;
  let flag;
  try {
    flag = readFileSync(join(flagDir, `${code.toLowerCase()}.svg`));
  } catch {
    continue;
  }
  const shape = homeland(feature.geometry);
  const [lon, lat] = d3.geoCentroid(shape);
  const projection = d3
    .geoAzimuthalEqualArea()
    .rotate([-lon, -lat])
    .fitExtent(
      [
        [PAD, PAD],
        [SIZE - PAD, SIZE - PAD],
      ],
      shape,
    );
  const path = simplify(d3.geoPath(projection)(shape));
  const areaKm2 = d3.geoArea(shape) * EARTH_KM2;
  const level = FAMOUS.has(code) ? 1 : areaKm2 >= 100_000 ? 2 : 3;
  const name = DISPLAY[code] ?? country.name.common;
  const also = [
    ...new Set([country.name.official, ...country.altSpellings.slice(1), ...(EXTRA_NAMES[code] ?? [])]),
  ].filter((alias) => alias !== name && /^[\x20-\x7e]+$/.test(alias));
  rows.push({ code, name, also, lat: +lat.toFixed(1), lon: +lon.toFixed(1), level, path, flag });
}
rows.sort((a, b) => a.name.localeCompare(b.name));

rmSync("public/flags", { recursive: true, force: true });
mkdirSync("public/flags", { recursive: true });
for (const row of rows) {
  copyFileSync(join(flagDir, `${row.code.toLowerCase()}.svg`), `public/flags/${row.code.toLowerCase()}.svg`);
}

const body = rows
  .map(
    ({ code, name, also, lat, lon, level, path }) =>
      `  { code: ${JSON.stringify(code)}, name: ${JSON.stringify(name)}, also: ${JSON.stringify(also)}, lat: ${lat}, lon: ${lon}, level: ${level}, path: ${JSON.stringify(path)} },`,
  )
  .join("\n");
writeFileSync(
  "src/games/globeGuess/countries.ts",
  `// Generated by scripts/build-globe-data.mjs. Do not edit by hand.
export interface Country {
  /** Two-letter ISO code; also the flag file name in /flags. */
  code: string;
  name: string;
  /** Other names a player may type. */
  also: readonly string[];
  /** Centre of the country, in degrees. */
  lat: number;
  lon: number;
  /** 1 = well known, 2 = large, 3 = everything else. */
  level: 1 | 2 | 3;
  /** Outline as an SVG path in a ${SIZE}x${SIZE} box. */
  path: string;
}

export const SHAPE_SIZE = ${SIZE};

export const COUNTRIES: readonly Country[] = [
${body}
];
`,
);
const counts = [1, 2, 3].map((level) => rows.filter((row) => row.level === level).length);
console.log(`${rows.length} countries (levels: ${counts.join(", ")})`);
