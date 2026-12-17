export type Category = "action" | "puzzle" | "racing";

export type TileColor =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "cyan"
  | "blue"
  | "violet"
  | "pink";

export interface GameMeta {
  /** URL slug and localStorage key suffix. */
  id: string;
  title: string;
  tagline: string;
  category: Category;
  color: TileColor;
  /** 2 = two people share one phone, one on each side of the screen. */
  players: 1 | 2;
  /** Pixel-art thumbnail: one string per row, one palette letter per pixel. */
  icon: readonly string[];
}

/** What the arcade shell hands to every game component. */
export interface GameProps {
  game: GameMeta;
  /** Current score shown in the shell header. */
  score: number;
  /** Report a new score; the shell tracks and saves the high score. */
  setScore: (score: number) => void;
}
