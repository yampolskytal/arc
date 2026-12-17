import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** Turbo Lane (2 players). Placeholder for now; the real game replaces the body of this component. */
export default function TurboLane(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
