import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import * as sound from "@/games/shared/sound";
import Chess from "@/games/Chess";
import Neon2048 from "@/games/Neon2048";
import Tetris from "@/games/Tetris";
import { getGame } from "@/games/registry";
import * as blocks from "@/games/tetris/engine";
import * as tiles from "@/games/neon2048/engine";
import { mergeEffects } from "@/games/neon2048/celebration";
import { ResultTitle } from "@/games/shared/Celebration";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const props = (id: string) => ({ game: getGame(id)!, score: 0, setScore: vi.fn() });

it.each(["LINE CLEAR!", "DOUBLE!", "TRIPLE!", "TETRIS!"])(
  "shows one %s for the rows removed by a hard drop",
  (label) => {
    const count = ["LINE CLEAR!", "DOUBLE!", "TRIPLE!", "TETRIS!"].indexOf(label) + 1;
    const cue = vi.spyOn(sound, "playSound");
    const state = blocks.createState();
    for (const row of state.board.slice(-count)) {
      row.fill(1);
      row[4] = 0;
    }
    state.piece = { type: "I", shape: [[true], [true], [true], [true]], x: 4, y: 0 };
    vi.spyOn(blocks, "createState").mockReturnValue(state);
    let tick: FrameRequestCallback;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
      tick = fn;
      return 1;
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const { container } = render(<Tetris {...props("tetris")} />);
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    fireEvent.keyDown(document.activeElement!, { key: " " });
    act(() => tick(performance.now() + 16));
    expect(container.querySelectorAll(".arc-clear-row")).toHaveLength(count);
    const toast = screen.getByText(label);
    act(() => tick(performance.now() + 32));
    expect(screen.getByText(label)).toBe(toast);
    const expected = count === 4 ? "award" : count > 1 ? "clear" : "power";
    expect(cue.mock.calls.filter(([id]) => id === expected)).toHaveLength(1);
  },
);

it.each([
  [128, "NICE!"],
  [256, "GREAT!"],
  [512, "AWESOME!"],
  [1024, "SO CLOSE!"],
] as const)("celebrates a new %i peak", (peak, label) => {
  const before = tiles.createState();
  before.board.fill(0);
  before.board[3] = before.board[11] = peak / 2;
  const effect = mergeEffects(before, tiles.move(before, "down"), "down");
  expect(effect?.sources.get(15)).toEqual([11, 3]);
  expect(effect?.message).toBe(label);
  before.board[0] = peak;
  expect(mergeEffects(before, tiles.move(before, "down"), "down")?.message).toBeUndefined();
});
it("animates a merge and lets the winner continue without repeating the win", () => {
  const before = tiles.createState();
  before.board.fill(0);
  before.board[0] = before.board[2] = 1024;
  vi.spyOn(tiles, "createState").mockReturnValueOnce(before);
  const { container } = render(<Neon2048 {...props("2048-neon")} />);
  fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
  expect(container.querySelectorAll(".arc-merge .arc-source")).toHaveLength(2);
  expect(screen.getByText("2048 REACHED!")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /keep playing/i }));
  expect(container.querySelector(".arc-result")).toBeNull();
});
function play(sequence: string) {
  for (const s of sequence.split(" ")) fireEvent.click(screen.getByTestId("sq-" + s));
}
it("marks a check and a capture only on the relevant moves", () => {
  render(<Chess {...props("chess")} />);
  play("e2 e4 d7 d5 f1 b5");
  expect(screen.getByText(/CHECK!/)).toBeTruthy();
  play("c7 c6 b5 c6");
  expect(screen.getByTestId("sq-c6").querySelector("[data-event=capture]")).toBeTruthy();
});
it("celebrates promotion on the destination", () => {
  render(<Chess {...props("chess")} />);
  play("a2 a4 h7 h5 a4 a5 h5 h4 a5 a6 h4 h3 a6 b7 h3 g2 b7 a8");
  expect(screen.getByTestId("sq-a8").querySelector("[data-event=promotion]")).toBeTruthy();
});
it("announces the mating side and removes the celebration on replay", () => {
  const { container } = render(<Chess {...props("chess")} />);
  play("f2 f3 e7 e5 g2 g4 d8 h4");
  expect(screen.getByText("CHECKMATE!")).toBeTruthy();
  expect(screen.getByText(/BLACK WINS!/)).toBeTruthy();
  expect(container.querySelectorAll(".arc-result .arc-burst")).toHaveLength(1);
  fireEvent.click(screen.getByText(/play again/i));
  expect(container.querySelector(".arc-result")).toBeNull();
});
it("keeps a repetition draw quiet", () => {
  const { container } = render(<Chess {...props("chess")} />);
  for (let i = 0; i < 2; i++) play("g1 f3 g8 f6 f3 g1 f6 g8");
  expect(screen.getByText("DRAW!")).toBeTruthy();
  expect(container.querySelector(".arc-burst")).toBeNull();
});
it("never celebrates a loss with confetti", () => {
  const { container } = render(<ResultTitle outcome="loss">GAME OVER</ResultTitle>);
  expect(container.querySelector(".arc-burst")).toBeNull();
});
