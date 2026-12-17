import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** Word Guess. Placeholder for now; the real game replaces the body of this component. */
export default function WordGuess(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
