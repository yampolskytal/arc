import { GamePlaceholder } from "./shared/GamePlaceholder";
import type { GameProps } from "./types";

/** 2048 Neon. Placeholder for now; the real game replaces the body of this component. */
export default function Neon2048(props: GameProps) {
  return <GamePlaceholder {...props} />;
}
