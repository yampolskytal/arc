import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** Tetris. Placeholder for now; the real game replaces the body of this component. */
export default function Tetris(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
