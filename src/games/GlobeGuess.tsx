import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** Globe Guess. Placeholder for now; the real game replaces the body of this component. */
export default function GlobeGuess(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
