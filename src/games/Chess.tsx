import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** Chess (2 players). Placeholder for now; the real game replaces the body of this component. */
export default function Chess(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
