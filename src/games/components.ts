import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { GameProps } from "./types";

type GameComponent = LazyExoticComponent<ComponentType<GameProps>>;

/** Game id -> its component, loaded only when that game is opened. */
export const GAME_COMPONENTS: Record<string, GameComponent> = {
  "word-guess": lazy(() => import("./WordGuess")),
  krillion: lazy(() => import("./Krillion")),
  "star-defenders": lazy(() => import("./StarDefenders")),
  "retro-paddle": lazy(() => import("./RetroPaddle")),
  "chomp-maze": lazy(() => import("./ChompMaze")),
  "barrel-climb": lazy(() => import("./BarrelClimb")),
  "brick-blaster": lazy(() => import("./BrickBlaster")),
  "coin-runner": lazy(() => import("./CoinRunner")),
  "turbo-lane": lazy(() => import("./TurboLane")),
  "block-drop": lazy(() => import("./BlockDrop")),
  "pixel-mines": lazy(() => import("./PixelMines")),
  "2048-neon": lazy(() => import("./Neon2048")),
  "road-hopper": lazy(() => import("./RoadHopper")),
  "pixel-chess": lazy(() => import("./PixelChess")),
  "globe-guess": lazy(() => import("./GlobeGuess")),
};
