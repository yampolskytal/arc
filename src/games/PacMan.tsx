import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** Pac Man. Placeholder for now; the real game replaces the body of this component. */
export default function PacMan(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
