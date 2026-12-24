import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { configure, installAudio, playSound, silence, unlock } from "@/games/shared/sound";
import { SoundControls } from "@/games/shared/SoundControls";
import { GamePanel } from "@/games/shared/GamePanel";
import { ResultTitle } from "@/games/shared/Celebration";
import Chess from "@/games/Chess";
import { getGame } from "@/games/registry";

const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
});
const node = () => ({
  connect: vi.fn(),
  disconnect: vi.fn(),
  gain: param(),
  frequency: param(),
  start: vi.fn(),
  stop: vi.fn(),
  onended: null as null | (() => void),
});
const sources: ReturnType<typeof node>[] = [];
const buses: ReturnType<typeof node>[] = [];
let dispose: () => void;
const resume = vi.fn(async () => {});
const close = vi.fn(async () => {});
const destination = Object.freeze({ output: "default" });
class AudioMock {
  readonly destination = destination;
  state = "suspended";
  currentTime = 1;
  sampleRate = 44100;
  resume = () => {
    this.state = "running";
    return resume();
  };
  close = close;
  createGain() {
    const gain = node();
    buses.push(gain);
    return gain;
  }
  createOscillator() {
    const osc = node();
    sources.push(osc);
    return osc;
  }
  createBufferSource() {
    return this.createOscillator();
  }
  createBuffer(_channels: number, size: number) {
    return { getChannelData: () => new Float32Array(size) };
  }
  createBiquadFilter = node;
}
beforeEach(() => {
  localStorage.clear();
  configure(true, 40);
  sources.length = buses.length = 0;
  vi.stubGlobal("AudioContext", AudioMock);
  dispose = installAudio();
});
afterEach(() => {
  cleanup();
  dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
});
it("creates no context on load, unlocks on input and shares a single bus", () => {
  playSound("jump");
  expect(buses).toHaveLength(0);
  fireEvent.keyDown(window, { key: "Enter" });
  fireEvent.pointerDown(window);
  playSound("jump");
  playSound("blast");
  expect(resume).toHaveBeenCalledTimes(1);
  expect(buses[0]?.gain.value).toBe(0.4);
  expect(sources).toHaveLength(2);
});
it("fails silently without audio or with a denied device", () => {
  vi.stubGlobal("AudioContext", undefined);
  unlock();
  playSound("win");
  vi.stubGlobal(
    "AudioContext",
    class {
      constructor() {
        throw Error("denied");
      }
    },
  );
  unlock();
  playSound("jump");
  expect(sources).toHaveLength(0);
});
it("persists speaker and slider settings and mutes active sources immediately", () => {
  render(<SoundControls />);
  fireEvent.pointerDown(window);
  playSound("shoot");
  fireEvent.change(screen.getByRole("slider"), { target: { value: "62" } });
  expect(buses[0]?.gain.value).toBe(0.62);
  fireEvent.click(screen.getByRole("button", { name: "Sound" }));
  expect(sources[0]?.disconnect).toHaveBeenCalled();
  playSound("win");
  expect(sources).toHaveLength(1);
  expect(JSON.parse(localStorage.getItem("pavel-arcade:sound")!)).toEqual({
    enabled: false,
    volume: 62,
  });
});
it("restores disabled preferences before the first gesture", () => {
  dispose();
  localStorage.setItem("pavel-arcade:sound", JSON.stringify({ enabled: false, volume: 68 }));
  dispose = installAudio();
  render(<SoundControls />);
  fireEvent.keyDown(window, { key: "Enter" });
  playSound("start");
  expect(buses).toHaveLength(0);
  expect(screen.getByRole("slider")).toHaveValue("68");
  fireEvent.click(screen.getByRole("button", { name: "Sound" }));
  expect(buses[0]?.gain.value).toBe(0.68);
});
it("throttles repeated cues and releases nodes after playback", () => {
  unlock();
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  playSound("pellet");
  playSound("pellet");
  expect(sources).toHaveLength(1);
  sources[0]?.onended?.();
  expect(sources[0]?.disconnect).toHaveBeenCalledTimes(1);
  expect(buses[1]?.disconnect).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(100);
  playSound("pellet");
  expect(sources).toHaveLength(2);
});
it("caps concurrent voices, prioritizes damage and clears on tab exit", () => {
  unlock();
  for (const cue of ["tick", "climb", "shoot", "beat", "menu"] as const) playSound(cue);
  expect(sources).toHaveLength(4);
  playSound("hit");
  expect(sources[0]?.disconnect).toHaveBeenCalled();
  expect(sources).toHaveLength(5);
  fireEvent(window, new Event("pagehide"));
  expect(sources.every((src) => src.disconnect.mock.calls.length === 1)).toBe(true);
});
it("announces one shared win on a real checkmate and stops on restart", () => {
  const view = render(<Chess game={getGame("chess")!} score={0} setScore={vi.fn()} />);
  for (const square of "f2 f3 e7 e5 g2 g4 d8 h4".split(" "))
    fireEvent.click(screen.getByTestId("sq-" + square));
  const wins = () => sources.filter((s) => s.frequency.setValueAtTime.mock.calls[0]?.[0] === 255);
  expect(wins()).toHaveLength(1);
  view.rerender(<Chess game={getGame("chess")!} score={1} setScore={vi.fn()} />);
  expect(wins()).toHaveLength(1);
  fireEvent.click(screen.getByText(/play again/i));
  expect(wins()[0]?.disconnect).toHaveBeenCalled();
});
it.each(["draw", "loss"] as const)("keeps %s distinct from victory", (outcome) => {
  unlock();
  render(<ResultTitle outcome={outcome}>Result</ResultTitle>);
  expect(sources).toHaveLength(1);
  expect(sources[0]?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBe(
    outcome === "draw" ? 320 : 260,
  );
});
it("disconnects on game navigation and releases the context on app teardown", () => {
  unlock();
  const view = render(
    <GamePanel phase="playing" bindings="" enter={() => {}}>
      <span />
    </GamePanel>,
  );
  playSound("award");
  view.unmount();
  expect(sources[0]?.disconnect).toHaveBeenCalledTimes(1);
  silence();
  dispose();
  expect(close).toHaveBeenCalledTimes(1);
});
it("does not accumulate sounds when resume remains blocked", () => {
  class Blocked extends AudioMock {
    override resume = () => new Promise<void>(() => {});
  }
  vi.stubGlobal("AudioContext", Blocked);
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  unlock();
  playSound("jump");
  clock.mockReturnValue(500);
  playSound("shoot");
  expect(sources).toHaveLength(1);
  unlock();
  expect(sources[0]?.disconnect).toHaveBeenCalled();
});
it("handles storage failures and clamps volume", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("blocked storage");
  });
  configure(true, 110);
  unlock();
  expect(buses[0]?.gain.value).toBe(1);
  configure(true, -10);
  playSound("jump");
  expect(sources).toHaveLength(0);
});

it("routes oscillator and noise effects through one master to the default browser output", () => {
  const filter = node();
  vi.stubGlobal(
    "AudioContext",
    class extends AudioMock {
      override createBiquadFilter = () => filter;
    },
  );
  unlock();
  playSound("jump");
  playSound("blast");
  const [master, jump, blast] = buses;
  expect(sources[0]?.connect.mock.calls).toEqual([[jump]]);
  expect(sources[1]?.connect.mock.calls).toEqual([[filter]]);
  expect(filter.connect.mock.calls).toEqual([[blast]]);
  expect(jump?.connect.mock.calls).toEqual([[master]]);
  expect(blast?.connect.mock.calls).toEqual([[master]]);
  expect(master?.connect.mock.calls).toEqual([[destination]]);
});
it("only attenuates the master and keeps the selected level when muted or resumed", () => {
  unlock();
  const master = buses[0]!;
  for (const [enabled, level, expected] of [
    [true, 100, 1],
    [true, 0, 0],
    [true, 23, 0.23],
    [false, 23, 0],
    [true, 23, 0.23],
  ] as const) {
    configure(enabled, level);
    fireEvent.pointerDown(window);
    expect(master.gain.value).toBe(expected);
    expect(JSON.parse(localStorage.getItem("pavel-arcade:sound")!)).toEqual({
      enabled,
      volume: level,
    });
  }
  expect(master.connect.mock.calls).toEqual([[destination]]);
});
