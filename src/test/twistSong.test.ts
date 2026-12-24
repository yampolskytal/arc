import { afterEach, expect, it, vi } from "vitest";
import { SongClock } from "@/games/twistContest/song";
import { BEAT, LEAD_IN, LOOP_BEATS, createState } from "@/games/twistContest/engine";
import { arcadeOutput } from "@/games/shared/sound";
vi.mock("@/games/shared/sound", () => ({ arcadeOutput: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
function rig() {
  const sources: ReturnType<typeof source>[] = [];
  function source() {
    return {
      start: vi.fn(),
      stop: vi.fn(),
      disconnect: vi.fn(),
      connect: vi.fn(),
      loop: false,
      loopEnd: 0,
    };
  }
  const mix = {
    gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const ctx = {
    currentTime: 100,
    baseLatency: 0.01,
    outputLatency: 0.03,
    createGain: () => mix,
    createBufferSource() {
      const node = source();
      sources.push(node);
      return node;
    },
    decodeAudioData: vi.fn(async () => ({ duration: 30 })),
  };
  const bus = { context: ctx } as unknown as GainNode;
  vi.mocked(arcadeOutput).mockReturnValue(bus);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })),
  );
  const clock = new SongClock();
  clock.preload();
  return { clock, ctx, sources, bus, mix };
}
it.each([1, 2, 3])("places all singles and linked steps on the music grid at level %i", (level) => {
  const notes = createState(level).notes;
  expect(notes[0]?.time).toBe(LEAD_IN);
  for (const note of notes) expect(Number.isInteger((note.time - LEAD_IN) / BEAT)).toBe(true);
});
it("schedules one latency-compensated loop, stays on beat for ten minutes and cleans up", async () => {
  const { clock, ctx, sources, bus, mix } = rig();
  expect(sources).toHaveLength(0);
  clock.start();
  await vi.waitFor(() => {
    clock.read();
    expect(sources).toHaveLength(1);
  });
  expect(mix.connect).toHaveBeenCalledWith(bus);
  const first = sources[0]!;
  expect(first.loop).toBe(true);
  expect(first.loopEnd).toBe(LOOP_BEATS * BEAT);
  expect(first.start.mock.calls[0]![0]).toBeCloseTo(101.96);
  expect(first.start.mock.calls[0]![1]).toBe(0);
  for (let i = 0; i < 1280; i++) {
    ctx.currentTime = 102 + i * BEAT;
    expect(clock.read()).toBeCloseTo(LEAD_IN + i * BEAT, 8);
  }
  expect(sources).toHaveLength(1);
  clock.stop();
  clock.read();
  expect(first.stop).toHaveBeenCalledOnce();
  expect(first.disconnect).toHaveBeenCalledOnce();
  expect(sources).toHaveLength(1);
});
it("pauses without advancing, rejoins at the audible offset and restarts from zero", async () => {
  const { clock, ctx, sources } = rig();
  clock.start();
  await vi.waitFor(() => {
    clock.read();
    expect(sources).toHaveLength(1);
  });
  ctx.currentTime += 34;
  clock.pause();
  ctx.currentTime += 20;
  expect(clock.read()).toBeCloseTo(34);
  clock.resume();
  clock.resume();
  expect(sources[0]?.stop).toHaveBeenCalledOnce();
  expect(sources[1]?.start.mock.calls[0]?.[1]).toBeCloseTo(2.065);
  clock.start();
  expect(sources[1]?.stop).toHaveBeenCalledOnce();
  expect(sources[2]?.start.mock.calls[0]?.[1]).toBe(0);
  expect(clock.read()).toBeCloseTo(0);
});
it("plays silently until unlock and skips missed audio when joining late", async () => {
  const { clock, bus, sources } = rig();
  vi.mocked(arcadeOutput).mockReturnValue(undefined);
  const now = vi.spyOn(performance, "now").mockReturnValue(0);
  clock.start();
  now.mockReturnValue(4500);
  expect(clock.read()).toBe(4.5);
  vi.mocked(arcadeOutput).mockReturnValue(bus);
  await vi.waitFor(() => {
    clock.read();
    expect(sources).toHaveLength(1);
  });
  expect(sources[0]?.start.mock.calls[0]?.[1]).toBeCloseTo(2.565);
});
