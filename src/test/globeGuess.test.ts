import { describe, expect, it } from "vitest";
import { COUNTRIES } from "@/games/globeGuess/countries";
import {
  direction,
  distanceKm,
  findExact,
  pickCountry,
  pointsForWin,
  poolFor,
  proximity,
  search,
} from "@/games/globeGuess/logic";

const byCode = (code: string) => {
  const country = COUNTRIES.find((c) => c.code === code);
  if (!country) throw new Error(`No country ${code}`);
  return country;
};

describe("Globe Guess countries", () => {
  it("has an outline, a place and a unique code for every country", () => {
    expect(COUNTRIES.length).toBeGreaterThan(180);
    expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length);
    for (const country of COUNTRIES) {
      expect(country.path.startsWith("M")).toBe(true);
      expect(Math.abs(country.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(country.lon)).toBeLessThanOrEqual(180);
    }
  });

  it("can be answered by typing any country's name", () => {
    for (const country of COUNTRIES) expect(findExact(country.name)?.code).toBe(country.code);
  });

  it("grows the pool with each level", () => {
    expect(poolFor(1).length).toBeGreaterThan(40);
    expect(poolFor(2).length).toBeGreaterThan(poolFor(1).length);
    expect(poolFor(3)).toHaveLength(COUNTRIES.length);
    expect(poolFor(1).map((c) => c.code)).toContain("FR");
  });
});

describe("Globe Guess guessing", () => {
  it("finds countries by everyday names and ignores accents and case", () => {
    expect(findExact("usa")?.code).toBe("US");
    expect(findExact("United Kingdom")?.code).toBe("GB");
    expect(findExact("turkey")?.code).toBe("TR");
    expect(findExact("Ivory Coast")?.code).toBe("CI");
    expect(findExact("sao tome and principe")?.code).toBe("ST");
    expect(findExact("fra")).toBeUndefined();
  });

  it("suggests matches as you type, best first, without ones already guessed", () => {
    expect(search("fra")[0]?.code).toBe("FR");
    expect(search("guinea").map((c) => c.name)).toContain("Guinea-Bissau");
    expect(search("guinea")[0]?.code).toBe("GN");
    expect(search("fra", 5, new Set(["FR"])).map((c) => c.code)).not.toContain("FR");
    expect(search("")).toEqual([]);
    expect(search("united", 3)).toHaveLength(3);
  });

  it("measures distance and direction between countries", () => {
    const france = byCode("FR");
    const germany = byCode("DE");
    const km = distanceKm(france, germany);
    expect(km).toBeGreaterThan(500);
    expect(km).toBeLessThan(1100);
    expect(distanceKm(germany, france)).toBe(km);
    expect(distanceKm(france, france)).toBe(0);
    expect(direction(france, germany)).toBe("NE");
    expect(direction(byCode("BR"), byCode("CA"))).toMatch(/^N/);
    expect(direction(byCode("FR"), byCode("ES"))).toBe("SW");
    expect(distanceKm(byCode("NZ"), byCode("ES"))).toBeGreaterThan(18000);
  });

  it("turns distance into a closeness percentage", () => {
    expect(proximity(0)).toBe(100);
    expect(proximity(5000)).toBe(75);
    expect(proximity(20000)).toBe(0);
    expect(proximity(25000)).toBe(0);
  });

  it("scores 600 for a first-guess win down to 100 on the sixth", () => {
    expect([1, 2, 3, 4, 5, 6].map(pointsForWin)).toEqual([600, 500, 400, 300, 200, 100]);
  });

  it("does not repeat a country until the level runs out", () => {
    const played = new Set<string>();
    const pool = poolFor(1);
    for (let i = 0; i < pool.length; i += 1) {
      const pick = pickCountry(1, played, () => 0);
      expect(played.has(pick.code)).toBe(false);
      expect(pick.level).toBe(1);
      played.add(pick.code);
    }
    expect(pickCountry(1, played, () => 0).level).toBe(1);
  });
});
