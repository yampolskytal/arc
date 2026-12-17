import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** Paddle (2 players). Placeholder for now; the real game replaces the body of this component. */
export default function Paddle(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
