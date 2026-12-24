import { cameraTop, viewHeight } from "@/games/donkeyKong/camera";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { filterGames, GAMES } from "@/games/registry";
import { GamePanel } from "@/games/shared/GamePanel";
import { LevelPicker } from "@/games/shared/LevelPicker";
import PixelMines from "@/games/PixelMines";
import { CHAIR, MAN } from "@/games/shared/sprites";

afterEach(cleanup);

it("filters by player count across categories without changing game IDs", () => {
  expect(filterGames("2p")).toEqual(GAMES.filter((game) => game.players === 2));
  expect(
    filterGames("2p")
      .map((game) => game.id)
      .sort(),
  ).toEqual(["chess", "paddle", "turbo-lane", "twist-contest"]);
  expect(filterGames("racing").every((game) => game.category === "racing")).toBe(true);
  expect(filterGames()).toBe(GAMES);
  expect(GAMES.find((g) => g.id === "donkey-kong")?.title).toBe("Chair Hopper");
  expect(GAMES.find((g) => g.id === "star-defenders")?.title).toBe("Star Wars");
});

it("starts or restarts once and leaves ordinary play to the game", () => {
  const enter = vi.fn(),
    down = vi.fn(),
    release = vi.fn();
  const controls = { current: { down, release } };
  const view = (phase: string) => (
    <GamePanel phase={phase} bindings="Jump SPACE" controls={controls} enter={enter} />
  );
  const { rerender } = render(view("ready"));
  expect(screen.getByText("Press ENTER to start")).toBeVisible();
  fireEvent.keyDown(document.activeElement!, { key: "Enter" });
  fireEvent.keyDown(document.activeElement!, { key: "Enter", repeat: true });
  expect(enter).toHaveBeenCalledTimes(1);
  rerender(view("playing"));
  const legend = screen.getByRole("group", { name: "Controls" });
  expect(legend).toBeVisible();
  expect(legend).toHaveTextContent("Jump SPACE");
  fireEvent.keyDown(document.activeElement!, { key: "Enter" });
  expect(down).toHaveBeenCalledTimes(1);
  fireEvent.blur(window);
  expect(release).toHaveBeenCalledOnce();
  rerender(view("over"));
  expect(screen.getByText("Press ENTER to restart")).toBeVisible();
  fireEvent.keyDown(document.activeElement!, { key: "Enter" });
  expect(enter).toHaveBeenCalledTimes(2);
});

it("respects editors, dialogs, shortcuts and outside focus", () => {
  const enter = vi.fn(),
    down = vi.fn(),
    pick = vi.fn();
  const { container } = render(
    <GamePanel bindings="Move" phase="ready" enter={enter} controls={{ current: { down } }}>
      <input />
      <textarea />
      <div contentEditable />
      <select />
      <LevelPicker level={2} max={3} onPick={pick} />
    </GamePanel>,
  );
  const root = container.firstElementChild!;
  for (const node of [
    ...container.querySelectorAll("input,textarea,select,[contenteditable]"),
    document.body,
  ]) {
    for (const key of ["Enter", " ", "ArrowUp"])
      expect(fireEvent.keyDown(node, { key })).toBe(true);
  }
  fireEvent.keyDown(root, { key: "Enter", ctrlKey: true });
  fireEvent.keyDown(root, { key: "+" });
  expect(pick).toHaveBeenCalledWith(3);
  const dialog = document.createElement("dialog");
  dialog.open = true;
  document.body.append(dialog);
  fireEvent.keyDown(root, { key: "Enter" });
  fireEvent.keyDown(root, { key: "ArrowLeft" });
  dialog.remove();
  expect(down).not.toHaveBeenCalled();
  expect(enter).not.toHaveBeenCalled();
});

it("navigates and flags a mine cell entirely by keyboard", () => {
  render(
    <PixelMines game={GAMES.find((g) => g.id === "pixel-mines")!} score={0} setScore={vi.fn()} />,
  );
  const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  press("Enter");
  press("ArrowRight");
  const cell = screen.getByTestId("mine-cell-1");
  expect(cell).toHaveFocus();
  const label = cell.getAttribute("aria-label");
  press("f");
  expect(cell.getAttribute("aria-label")).not.toBe(label);
  press("f");
  press(" ");
  expect(cell.getAttribute("aria-label")).not.toBe(label);
});

it("keeps the hero and chair centered on their logical footprints", () => {
  for (const sprite of [MAN, CHAIR]) expect(sprite.every((row) => row.length === 10)).toBe(true);
  expect(CHAIR.length).toBeLessThan(MAN.length);
});

it("frames the full chair stage when possible and follows the climb on short screens", () => {
  expect(viewHeight(560, 740)).toBe(240);
  expect(viewHeight(550, 520)).toBe(174);
  const height = viewHeight(300, 240);
  expect(height).toBe(150);
  expect(cameraTop(226, height)).toBe(240 - height);
  expect(cameraTop(26, height)).toBe(0);
  expect(cameraTop(155, height)).toBeGreaterThan(0);
});
