import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import BrickBlaster from "@/games/BrickBlaster";
import { getGame } from "@/games/registry";
import * as engine from "@/games/brickBlaster/engine";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("enables FIRE and Space for a caught laser and caps extra lives", () => {
  const worlds = vi.spyOn(engine, "createWorld");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillText: vi.fn(),
    fillRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  let frame: FrameRequestCallback;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    frame = fn;
    return 1;
  });
  let now = performance.now();
  const tick = () => act(() => frame((now += 50)));
  const key = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  render(<BrickBlaster game={getGame("brick-blaster")!} score={0} setScore={vi.fn()} />);
  key("Enter");
  tick();
  const w = worlds.mock.results.at(-1)!.value as engine.World;
  engine.launch(w);
  for (const kind of ["laser", "life", "life", "life"] as const)
    w.drops.push({ kind, x: w.paddleX, y: engine.PADDLE_Y });
  tick();
  expect(screen.getByTestId("blaster-lives")).toHaveTextContent("♥♥♥♥♥");
  key(" ");
  expect(w.lasers).toHaveLength(1);
  for (let i = 0; i < 7; i++) tick();
  fireEvent.click(screen.getByText("FIRE"));
  expect(w.lasers).toHaveLength(2);
  key("+");
  tick();
  expect(screen.queryByText("FIRE")).toBeNull();
});
