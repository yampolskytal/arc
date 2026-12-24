import { SoundControls } from "@/games/shared/SoundControls";
import { playSound } from "@/games/shared/sound";
import { createFileRoute, Link } from "@tanstack/react-router";
import dinerCover from "@/games/twistContest/cover.png";
import { PixelIcon } from "@/games/shared/PixelIcon";
import { useAllHighScores } from "@/games/highScore";
import { CATEGORIES, GAMES, isCategory, filterGames, type GameFilter } from "@/games/registry";

const GAME_IDS = GAMES.map((g) => g.id);

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { cat?: GameFilter } => {
    const cat = search["cat"];
    return cat === "2p" || isCategory(cat) ? { cat } : {};
  },
  head: () => ({
    meta: [
      { title: "Pavel's Arcade — Retro pixel games in your browser" },
      {
        name: "description",
        content:
          "A retro pixel-art arcade: word puzzles, invaders, paddle duels, racing, chess and more. Pick a tile and play.",
      },
      { property: "og:title", content: "Pavel's Arcade — Retro pixel games in your browser" },
      {
        property: "og:description",
        content: "Pick a tile and play: puzzles, action and racing games with saved high scores.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FILTER_TONES: Record<"all" | GameFilter, string> = {
  "2p": "var(--neon-pink)",
  all: "var(--neon-cyan)",
  action: "var(--neon-red)",
  puzzle: "var(--neon-green)",
  racing: "var(--neon-yellow)",
};

function Index() {
  const { cat } = Route.useSearch();
  const highScores = useAllHighScores(GAME_IDS);
  const games = filterGames(cat);
  const filters: { id: "all" | GameFilter; label: string }[] = [
    { id: "all", label: "All" },
    ...CATEGORIES,
    { id: "2p", label: "2 Players" },
  ];

  return (
    <div className="mx-auto min-h-dvh w-full max-w-5xl px-3 pb-16 pt-8 sm:px-6 sm:pt-12">
      <header className="relative flex flex-col items-center gap-6 text-center">
        <div className="absolute right-0 -top-3">
          <SoundControls compact />
        </div>
        <p className="font-term text-xl tracking-widest text-neon-yellow">
          <span className="blink">▶</span> INSERT COIN
        </p>
        <h1 className="arcade-title text-2xl leading-snug sm:text-4xl md:text-5xl">
          PAVEL'S ARCADE
        </h1>
        <nav aria-label="Filter games" className="flex flex-wrap justify-center gap-3">
          {filters.map((f) => {
            const active = f.id === "all" ? !cat : cat === f.id;
            return (
              <Link
                onClick={() => playSound("menu")}
                key={f.id}
                to="/"
                activeOptions={{ exact: true }}
                search={f.id === "all" ? {} : { cat: f.id }}
                className="pixel-btn"
                data-active={active}
                aria-current={active ? "page" : undefined}
                style={{ ["--btn" as string]: FILTER_TONES[f.id] }}
              >
                {f.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mt-10">
        <ul className="grid grid-cols-3 gap-3 sm:gap-4 md:grid-cols-5">
          {games.map((game) => {
            const high = highScores[game.id];
            return (
              <li key={game.id}>
                <Link
                  to="/play/$gameId"
                  params={{ gameId: game.id }}
                  className="arcade-tile"
                  onClick={() => playSound("menu")}
                  style={{ ["--tile" as string]: `var(--neon-${game.color})` }}
                >
                  {game.players === 2 && (
                    <span className="absolute left-0 top-0 bg-neon-yellow px-1.5 py-1 font-pixel text-[8px] text-ink">
                      2P
                    </span>
                  )}
                  {high && high.score > 0 && (
                    <span className="absolute right-0 top-0 max-w-[80%] truncate bg-ink/80 px-1.5 font-term text-base leading-tight text-neon-yellow">
                      {high.name || "HI"} {high.score}
                    </span>
                  )}
                  <span className="flex min-h-0 flex-1 items-center justify-center p-[14%] pb-[6%]">
                    {game.id === "twist-contest" ? (
                      <img
                        src={dinerCover}
                        alt=""
                        className="tile-icon h-full w-full object-contain"
                        style={{ imageRendering: "pixelated" }}
                      />
                    ) : (
                      <PixelIcon grid={game.icon} className="tile-icon h-full w-full" />
                    )}
                  </span>
                  <span className="block truncate bg-ink/75 px-1 py-0.5 text-center font-term text-base leading-tight text-foreground sm:text-xl">
                    {game.title}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-10 text-center font-term text-lg text-muted-foreground">
          {games.length} {games.length === 1 ? "game" : "games"} · high scores are saved on this
          device
        </p>
      </main>
    </div>
  );
}
