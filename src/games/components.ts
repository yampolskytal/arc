import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { GameProps } from "./types";

type GameComponent = LazyExoticComponent<ComponentType<GameProps>>;

/** Game id -> its component, loaded only when that game is opened. */
export const GAME_COMPONENTS: Record<string, GameComponent> = {
  "word-guess": lazy(() => import("./WordGuess")),
  "star-defenders": lazy(() => import("./StarDefenders")),
  paddle: lazy(() => import("./Paddle")),
  "pac-man": lazy(() => import("./PacMan")),
  "donkey-kong": lazy(() => import("./DonkeyKong")),
  "brick-blaster": lazy(() => import("./BrickBlaster")),
  "coin-runner": lazy(() => import("./CoinRunner")),
  "turbo-lane": lazy(() => import("./TurboLane")),
  tetris: lazy(() => import("./Tetris")),
  "pixel-mines": lazy(() => import("./PixelMines")),
  "2048-neon": lazy(() => import("./Neon2048")),
  "road-hopper": lazy(() => import("./RoadHopper")),
  chess: lazy(() => import("./Chess")),
  "globe-guess": lazy(() => import("./GlobeGuess")),
  "twist-contest": lazy(() => import("./TwistContest")),
};
