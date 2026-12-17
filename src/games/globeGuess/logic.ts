import { COUNTRIES, type Country } from "./countries";

export const MAX_GUESSES = 6;
/** The second clue (flag or outline) appears after this many wrong guesses. */
export const HINT_AFTER = 3;
export const MAX_LEVEL = 3;

/** Lower-case letters and digits only, with accents removed, for forgiving matching. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const INDEX = COUNTRIES.map((country) => ({
  country,
  name: normalize(country.name),
  also: country.also.map(normalize),
}));

/** Countries whose name (or another name for them) contains what was typed, best matches first. */
export function search(query: string, limit = 5, skip: ReadonlySet<string> = new Set()): Country[] {
  const q = normalize(query);
  if (!q) return [];
  const ranked: { country: Country; rank: number }[] = [];
  for (const entry of INDEX) {
    if (skip.has(entry.country.code)) continue;
    let rank = -1;
    if (entry.name === q) rank = 0;
    else if (entry.also.includes(q)) rank = 1;
    else if (entry.name.startsWith(q)) rank = 2;
    else if (entry.also.some((alias) => alias.startsWith(q))) rank = 3;
    else if (entry.name.includes(q)) rank = 4;
    else if (q.length >= 3 && entry.also.some((alias) => alias.includes(q))) rank = 5;
    if (rank >= 0) ranked.push({ country: entry.country, rank });
  }
  ranked.sort((a, b) => a.rank - b.rank || a.country.name.localeCompare(b.country.name));
  return ranked.slice(0, limit).map((r) => r.country);
}

/** The country typed in full, by its name or another name for it. */
export function findExact(query: string): Country | undefined {
  const q = normalize(query);
  if (!q) return undefined;
  return (
    INDEX.find((entry) => entry.name === q)?.country ??
    INDEX.find((entry) => entry.also.includes(q))?.country
  );
}

const RAD = Math.PI / 180;

type Place = Pick<Country, "lat" | "lon">;

/** Distance between two country centres, to the nearest kilometre. */
export function distanceKm(a: Place, b: Place): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h))));
}

export const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Compass = (typeof COMPASS)[number];

/** Which way to travel from `from` to reach `to`. */
export function direction(from: Place, to: Place): Compass {
  const dLon = (to.lon - from.lon) * RAD;
  const y = Math.sin(dLon) * Math.cos(to.lat * RAD);
  const x =
    Math.cos(from.lat * RAD) * Math.sin(to.lat * RAD) -
    Math.sin(from.lat * RAD) * Math.cos(to.lat * RAD) * Math.cos(dLon);
  const bearing = (Math.atan2(y, x) / RAD + 360) % 360;
  return COMPASS[Math.round(bearing / 45) % 8] ?? "N";
}

/** 100% is the right country; 0% is the far side of the world. */
export function proximity(km: number): number {
  return Math.max(0, Math.min(100, Math.round((1 - km / 20000) * 100)));
}

/** Fewer guesses, more points: 600 for the first guess down to 100 for the sixth. */
export function pointsForWin(guesses: number): number {
  return (MAX_GUESSES + 1 - guesses) * 100;
}

/** Level 1 is well-known countries, level 2 adds the large ones, level 3 is every country. */
export function poolFor(level: number): Country[] {
  return COUNTRIES.filter((country) => country.level <= Math.max(1, Math.min(MAX_LEVEL, level)));
}

/** A random country for the level, avoiding ones already played while any are left. */
export function pickCountry(level: number, played: ReadonlySet<string>, rng: () => number): Country {
  const pool = poolFor(level);
  const fresh = pool.filter((country) => !played.has(country.code));
  const from = fresh.length > 0 ? fresh : pool;
  const pick = from[Math.floor(rng() * from.length)] ?? COUNTRIES[0];
  if (!pick) throw new Error("Globe Guess has no countries");
  return pick;
}
