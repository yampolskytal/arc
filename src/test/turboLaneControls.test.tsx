import { computerDriver } from "@/games/turboLane/computer";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import TurboLane from "@/games/TurboLane";
import { getGame } from "@/games/registry";
import * as engine from "@/games/turboLane/engine";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("runs on active time, preserves touch steering and resets on Enter", () => {
  const roads = vi.spyOn(engine, "createRoad");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("PointerEvent", MouseEvent);
  let frame: FrameRequestCallback;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    frame = fn;
    return 1;
  });
  let now = performance.now();
  const tick = (ms: number) => act(() => frame((now += ms)));
  const key = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  const score = vi.fn();
  render(<TurboLane game={getGame("turbo-lane")!} score={0} setScore={score} />);
  tick(10000);
  expect(roads.mock.results[0]!.value.distance).toBe(0);
  key("Enter");
  const [a, b] = roads.mock.results.slice(-2).map((r) => r.value as engine.Road) as [
    engine.Road,
    engine.Road,
  ];
  const initial = a.speed;
  a.nextIn = b.nextIn = Infinity;
  tick(16);
  tick(12000);
  expect(a.speed).toBeGreaterThan(initial);
  expect(a.speed).toBe(b.speed);
  expect(screen.getByTestId("lane-speed")).toHaveTextContent("14 m/s");
  const speed = a.speed;
  const dialog = document.querySelector("dialog")!;
  dialog.open = true;
  tick(30000);
  expect(a.speed).toBe(speed);
  dialog.open = false;
  tick(16);
  expect(a.speed).toBe(speed);
  key("+");
  expect(roads).toHaveBeenCalledTimes(4);
  for (const name of ["P1", "P2"]) {
    const road = screen.getByTestId("lane-road-" + name);
    vi.spyOn(road, "getBoundingClientRect").mockReturnValue({ left: 0, width: 100 } as DOMRect);
    fireEvent.pointerDown(road, { pointerType: "touch", clientX: 90 });
    if (name === "P1") expect(b.lane).toBe(1);
  }
  tick(150);
  expect(a.carX).toBe(engine.laneX(2));
  expect(b.carX).toBe(engine.laneX(0));
  for (const road of [a, b])
    road.traffic.push({ id: 1, lane: road.lane, y: engine.CAR_Y, paint: 0 });
  tick(50);
  expect(screen.getByText("Rematch")).toBeVisible();
  const stopped = a.speed;
  tick(5000);
  expect(a.speed).toBe(stopped);
  key("Enter");
  tick(16);
  expect(roads.mock.results.at(-1)?.value).toMatchObject({
    speed: initial,
    distance: 0,
    crashed: false,
  });
  expect(screen.getByTestId("lane-speed")).toHaveTextContent("11 m/s");
});

it("routes simultaneous spotting, repeats, touch, final totals and rematch independently", () => {
  const roads = vi.spyOn(engine, "createRoad");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("PointerEvent", MouseEvent);
  let frame: FrameRequestCallback;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    frame = fn;
    return 1;
  });
  let now = performance.now();
  const tick = () => act(() => frame((now += 16)));
  const key = (key: string, repeat = false) =>
    fireEvent.keyDown(document.activeElement!, { key, repeat });
  const score = vi.fn();
  render(<TurboLane game={getGame("turbo-lane")!} score={0} setScore={score} />);
  const button = (player: string) =>
    screen.getByRole("button", { name: new RegExp(player + " spot yellow") });
  expect(button("P1")).toBeDisabled();
  expect(button("P1")).toHaveTextContent("ENTER");
  expect(button("P2")).toHaveTextContent("2");
  expect(screen.getByText("See yellow on your road? Press Enter!")).toBeVisible();
  expect(screen.getByText("See yellow on your road? Press 2!")).toBeVisible();
  key("Enter");
  tick();
  const [a, b] = roads.mock.results.slice(-2).map((r) => r.value as engine.Road) as [
    engine.Road,
    engine.Road,
  ];
  for (const r of [a, b]) r.traffic.push({ id: 1, lane: 0, y: 40, paint: 0 });
  expect(key(" ")).toBe(false);
  expect([a.bonus, b.bonus]).toEqual([0, 0]);
  fireEvent.keyDown(document.activeElement!, { key: "2", code: "Numpad2" });
  expect(b.bonus).toBe(0);
  expect(fireEvent.keyDown(document.activeElement!, { key: "2", code: "Digit2" })).toBe(false);
  expect([a.bonus, b.bonus]).toEqual([0, 100]);
  expect(key("Enter")).toBe(false);
  expect(roads).toHaveBeenCalledTimes(4);
  key("2", true);
  key("Enter", true);
  tick();
  expect(screen.getAllByText("+100! YELLOW CAR SPOTTED")).toHaveLength(2);
  expect([a.bonus, b.bonus]).toEqual([100, 100]);
  fireEvent.pointerDown(button("P1"), { button: 0 });
  fireEvent.click(button("P1"), { detail: 1 });
  tick();
  expect(screen.getByText("-50! NO NEW YELLOW CAR")).toBeVisible();
  expect([a.bonus, b.bonus]).toEqual([50, 100]);
  fireEvent.click(button("P2"));
  expect(b.bonus).toBe(50);
  key("Enter");
  key("Enter");
  a.crashed = b.crashed = true;
  tick();
  expect(screen.getByText("P2 WINS!")).toBeVisible();
  expect(screen.getAllByText("-50")).toHaveLength(2);
  expect(score).not.toHaveBeenCalledWith(100);
  key("Enter");
  tick();
  for (const r of roads.mock.results.slice(-2)) {
    expect(r.value.bonus).toBe(0);
    expect(r.value.spotted.size).toBe(0);
  }
  fireEvent.click(screen.getByText("1 player"));
  tick();
  expect(screen.queryByRole("button", { name: /spot yellow/ })).toBeNull();
  expect(screen.queryByText(/YELLOW CAR CHALLENGE/)).toBeNull();
  key("Enter");
  tick();
  key(" ");
  key("Enter");
  expect(roads.mock.results.at(-1)?.value.bonus).toBe(0);
});

it("lets only the computer steer and spot on its own road", () => {
  const roads = vi.spyOn(engine, "createRoad");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  let frame: FrameRequestCallback;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    frame = fn;
    return 1;
  });
  let now = performance.now();
  const tick = (ms: number) => act(() => frame((now += ms)));
  const key = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  const score = vi.fn();
  render(<TurboLane game={getGame("turbo-lane")!} score={0} setScore={score} />);
  fireEvent.click(screen.getByText("vs CPU"));
  tick(16);
  key("Enter");
  tick(16);
  const [human, cpu] = roads.mock.results.slice(-2).map((r) => r.value as engine.Road) as [
    engine.Road,
    engine.Road,
  ];
  expect(screen.getAllByRole("button", { name: /spot yellow/ })).toHaveLength(1);
  cpu.traffic.push({ id: 1, lane: 1, y: 5, paint: 0 });
  key("2");
  key("d");
  fireEvent.pointerDown(screen.getByTestId("lane-road-CPU"));
  expect(cpu.lane).toBe(1);
  expect(cpu.bonus).toBe(0);
  tick(420);
  expect(cpu.lane).not.toBe(1);
  expect(human.lane).toBe(1);
  key("Enter");
  expect(human.bonus).toBe(-50);
  cpu.distance = 2000;
  tick(16);
  expect(score).toHaveBeenLastCalledWith(engine.metres(human));
});

it("gives the CPU a reaction delay and a separate repeatable spotting stream", () => {
  let successes = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const road = engine.createRoad(seed);
    const drive = computerDriver(seed);
    road.traffic.push({ id: 1, lane: 1, y: 5, paint: 0 });
    expect(drive(road, 0.1)).toBe(0);
    expect(road.lane).toBe(1);
    successes += drive(road, 0.3) / 100;
    expect(drive(road, 0.4)).toBe(0);
    expect(road.rng()).toEqual(engine.createRoad(seed).rng());
    road.crashed = true;
    expect(drive(road, 1)).toBe(0);
  }
  expect(successes).toBeGreaterThan(0);
  expect(successes).toBeLessThan(40);
});
