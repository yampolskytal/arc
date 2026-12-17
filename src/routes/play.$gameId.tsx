import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { GameShell } from "@/components/arcade/GameShell";
import { getGame } from "@/games/registry";

export const Route = createFileRoute("/play/$gameId")({
  loader: ({ params }) => {
    if (!getGame(params.gameId)) throw notFound();
    return null;
  },
  head: ({ params }) => {
    const game = getGame(params.gameId);
    const title = game ? `${game.title} — Pavel's Arcade` : "Game not found — Pavel's Arcade";
    const description = game ? game.tagline : "This game is not in the arcade.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(game ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: PlayPage,
  notFoundComponent: GameMissing,
  errorComponent: GameError,
});

function PlayPage() {
  const { gameId } = Route.useParams();
  const game = getGame(gameId);
  if (!game) return <GameMissing />;
  return <GameShell key={game.id} game={game} />;
}

function Notice({ heading, text }: { heading: string; text: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="font-pixel text-lg text-neon-red">{heading}</h1>
      <p className="font-term text-2xl text-muted-foreground">{text}</p>
      <Link to="/" className="pixel-btn">
        <span className="font-sans text-lg font-bold leading-none">←</span> Back to Arcade
      </Link>
    </div>
  );
}

function GameMissing() {
  return <Notice heading="GAME NOT FOUND" text="That cabinet isn't in this arcade." />;
}

function GameError({ error }: ErrorComponentProps) {
  console.error(error);
  return <Notice heading="GAME CRASHED" text="Something went wrong loading this game." />;
}
