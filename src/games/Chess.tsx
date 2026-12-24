import { playSound } from "./shared/sound";
import { ResultTitle, Burst } from "./shared/Celebration";
import { PixelIcon } from "./shared/PixelIcon";
import { GamePanel } from "./shared/GamePanel";
import { useEffect, useRef, useState } from "react";
import { Chess as ChessGame, type Color, type Square } from "chess.js";
import { LevelPicker } from "./shared/LevelPicker";
import type { GameProps } from "./types";
import { MAX_STRENGTH, pickMove } from "./chess/ai";
import { Piece } from "./chess/Piece";
import type { Puzzle } from "./chess/puzzles";
import {
  TRAINING_LEVELS,
  TRAINING_LIVES,
  TRAINING_POINTS,
  drawPoints,
  isAnswer,
  puzzlesFor,
  resolveMove,
  winPoints,
} from "./chess/training";

type Mode = "2p" | "cpu" | "train";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const PIECE_NAMES = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
} as const;
const SIDE = { w: "White", b: "Black" } as const;

const MODES: readonly (readonly [Mode, string])[] = [
  ["2p", "2 players"],
  ["cpu", "Computer"],
  ["train", "Training"],
];

function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
}

interface Training {
  queue: Puzzle[];
  puzzle: Puzzle;
  /** Moves the solver has made in this puzzle. */
  step: number;
  lives: number;
  state: "solving" | "solved" | "out";
}

function startTraining(level: number): Training | null {
  const queue = shuffled(puzzlesFor(level));
  const puzzle = queue.shift();
  return puzzle ? { queue, puzzle, step: 0, lives: TRAINING_LIVES, state: "solving" } : null;
}

/** Chess: two players on one phone, a computer opponent, or checkmate training. */
export default function Chess({ game: meta, score, setScore }: GameProps) {
  const [mode, setMode] = useState<Mode>("2p");
  const [level, setLevel] = useState(1);
  const gameRef = useRef<ChessGame | null>(null);
  if (gameRef.current === null) gameRef.current = new ChessGame();
  const game = gameRef.current;
  const [, redraw] = useState(0);
  const [selected, setSelected] = useState<Square | null>(null);
  const [last, setLast] = useState<{
    from: string;
    to: string;
    capture?: string | undefined;
    promotion: boolean;
    ply: number;
  } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [training, setTraining] = useState<Training | null>(null);
  const [note, setNote] = useState("");
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const refresh = () => redraw((n) => n + 1);

  const reset = (nextMode: Mode, nextLevel: number, keepScore = false) => {
    window.clearTimeout(timer.current);
    setMode(nextMode);
    setLevel(nextLevel);
    setSelected(null);
    setLast(null);
    setThinking(false);
    setNote("");
    if (!keepScore) setScore(0);
    if (nextMode === "train") {
      const run = startTraining(nextLevel);
      setTraining(run);
      gameRef.current = new ChessGame(run?.puzzle.fen);
    } else {
      setTraining(null);
      gameRef.current = new ChessGame();
    }
    refresh();
  };

  const turn = game.turn();
  const over = game.isGameOver();
  const winner: Color | null = game.isCheckmate() ? (turn === "w" ? "b" : "w") : null;
  // In training the side to move sits at the bottom.
  const bottom: Color =
    mode === "train" && training ? (training.puzzle.fen.includes(" b ") ? "b" : "w") : "w";
  const locked =
    thinking ||
    over ||
    (mode === "cpu" && turn === "b") ||
    (mode === "train" && training?.state !== "solving");

  const targets = selected
    ? new Set(game.moves({ square: selected, verbose: true }).map((move) => move.to as string))
    : new Set<string>();

  const play = (move: { from: string; to: string; promotion?: string }) => {
    const played = game.move(move);
    if (!game.isGameOver())
      playSound(
        played.promotion ? "power" : game.isCheck() ? "check" : played.captured ? "brick" : "lock",
      );
    const capture = played.isEnPassant()
      ? played.to[0]! + played.from[1]!
      : played.captured
        ? played.to
        : undefined;
    setLast({
      from: played.from,
      to: played.to,
      capture,
      promotion: !!played.promotion,
      ply: game.moveNumber(),
    });
    setSelected(null);
    refresh();
  };

  const computerReply = () => {
    setThinking(true);
    timer.current = window.setTimeout(() => {
      const reply = pickMove(game, level);
      if (reply) play(reply);
      setThinking(false);
      if (game.isCheckmate()) {
        setNote("Checkmate. The computer wins.");
      } else if (game.isDraw()) {
        setScore(scoreRef.current + drawPoints(level));
        setNote(`Draw! +${drawPoints(level)}`);
      }
    }, 350);
  };

  const trainingMove = (from: Square, to: Square) => {
    if (!training) return;
    const move = resolveMove(game, from, to, training.puzzle);
    if (!move) return;
    if (!isAnswer(game, training.puzzle, training.step, move)) {
      const lives = training.lives - 1;
      setSelected(null);
      if (lives <= 0) {
        const answer = training.puzzle.move;
        setTraining({ ...training, lives, state: "out" });
        setNote(
          training.step === 0
            ? `Out of lives. The move was ${answer.slice(0, 2)} to ${answer.slice(2, 4)}.`
            : "Out of lives.",
        );
      } else {
        setTraining({ ...training, lives });
        setNote(`Not that one. ${lives} ${lives === 1 ? "life" : "lives"} left.`);
      }
      return;
    }
    play(move);
    if (game.isCheckmate()) {
      const points = TRAINING_POINTS[training.puzzle.mateIn];
      setScore(scoreRef.current + points);
      setTraining({ ...training, state: "solved" });
      setNote(`Checkmate! +${points}`);
      return;
    }
    // Mate in two: the other side answers, then the solver finishes it.
    setTraining({ ...training, step: training.step + 1 });
    setNote("Good! Now finish it.");
    setThinking(true);
    timer.current = window.setTimeout(() => {
      const replies = game.moves({ verbose: true });
      const reply = replies[Math.floor(Math.random() * replies.length)];
      if (reply) play(reply);
      setThinking(false);
    }, 450);
  };

  const nextPuzzle = () => {
    if (!training) return;
    const queue = training.queue.length > 0 ? [...training.queue] : shuffled(puzzlesFor(level));
    const puzzle = queue.shift();
    if (!puzzle) return;
    gameRef.current = new ChessGame(puzzle.fen);
    setTraining({ ...training, queue, puzzle, step: 0, state: "solving" });
    setSelected(null);
    setLast(null);
    setNote("");
    refresh();
  };

  const tap = (square: Square) => {
    if (locked) return;
    if (selected && targets.has(square)) {
      if (mode === "train") {
        trainingMove(selected, square);
        return;
      }
      const move = resolveMove(game, selected, square);
      if (!move) return;
      play(move);
      setNote("");
      if (mode === "cpu") {
        if (game.isCheckmate()) {
          setScore(scoreRef.current + winPoints(level));
          setNote(`Checkmate! You win +${winPoints(level)}`);
        } else if (game.isDraw()) {
          setScore(scoreRef.current + drawPoints(level));
          setNote(`Draw! +${drawPoints(level)}`);
        } else {
          computerReply();
        }
      }
      return;
    }
    const piece = game.get(square);
    setSelected(piece && piece.color === turn && square !== selected ? square : null);
  };

  const undo = () => {
    if (mode === "train" || thinking || game.history().length === 0) return;
    game.undo();
    if (mode === "cpu" && game.turn() === "b") game.undo();
    setSelected(null);
    setLast(null);
    setNote("");
    refresh();
  };

  const sideNote = (side: Color): string => {
    if (winner) return winner === side ? "YOU WIN!" : "CHECKMATE";
    if (over) return "DRAW";
    if (turn !== side) return "";
    return game.isCheck() ? "CHECK! YOUR MOVE" : "YOUR MOVE";
  };

  let status = note;
  if (!status) {
    if (mode === "cpu") {
      status = thinking ? "Computer is thinking..." : "Your move";
    } else if (mode === "train" && training) {
      status = `Mate in ${training.puzzle.mateIn}: ${SIDE[bottom]} to move`;
    }
  }

  const strip = (side: Color) => (
    <div
      className={`flex h-7 items-center justify-between px-1 ${side === "b" ? "rotate-180" : ""}`}
      data-testid={`chess-side-${side}`}
    >
      <span className="font-pixel text-[9px] text-muted-foreground">
        {SIDE[side].toUpperCase()}
      </span>
      <span role="status" className="font-term text-xl leading-none text-neon-yellow">
        {sideNote(side)}
      </span>
    </div>
  );

  const rows = bottom === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files = bottom === "w" ? FILES : [...FILES].reverse();
  const checked = game.isCheck() ? turn : null;
  const gameEnded = mode !== "train" && over;

  return (
    <GamePanel
      instructions={
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          {mode === "2p" &&
            "White sits at the bottom, Black at the top with their pieces turned to face them. Tap a piece, then a marked square. Pawns become queens."}
          {mode === "cpu" &&
            "You play White. Tap a piece, then a marked square. A win scores 500 times the level, a draw 100; keep winning to build your score. Use − and + for a stronger computer."}
          {mode === "train" &&
            "Find the checkmate. Level 1 is mate in one move (100 points), level 2 is mate in two (250). A wrong move costs a life."}
        </p>
      }
      columns={8}
      bindings={`Tap / arrows + SPACE select · Mode 1/2/3 · ${mode === "train" ? "Level −/+" : mode === "cpu" ? "U undo · N new · Level −/+" : "Take turns · U undo · N new"}`}
      enterAction={training?.state === "solved" ? "play next puzzle" : undefined}
      phase={
        training?.state === "solved" || training?.state === "out" || gameEnded
          ? "over"
          : last
            ? "playing"
            : "idle"
      }
      enter={() => {
        if (training?.state === "solved") nextPuzzle();
        else if (gameEnded || training?.state === "out")
          reset(mode, level, mode === "cpu" && over && winner !== "b");
      }}
      className="pixel-panel flex w-full flex-1 flex-col items-center gap-2 px-2 py-4 sm:px-6"
      style={{ borderColor: `var(--neon-${meta.color})` }}
    >
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5" role="group" aria-label="Mode">
          {MODES.map(([id, label], index) => (
            <button
              key={id}
              data-key={index + 1}
              type="button"
              className="pixel-btn px-2 py-2 text-[8px]"
              style={{ ["--btn" as string]: mode === id ? "var(--neon-green)" : "var(--px-gray)" }}
              aria-pressed={mode === id}
              onClick={() => reset(id, 1)}
            >
              {label}
            </button>
          ))}
        </div>
        {mode !== "2p" && (
          <div className="flex w-full items-center justify-between gap-2 font-term text-xl leading-none">
            <LevelPicker
              level={level}
              max={mode === "cpu" ? MAX_STRENGTH : TRAINING_LEVELS}
              onPick={(next) => reset(mode, next)}
              testId="chess-level"
            />
            {mode === "train" && training && (
              <span
                className="text-neon-red"
                aria-label={`${training.lives} lives`}
                data-testid="chess-lives"
              >
                {"♥".repeat(Math.max(0, training.lives)) || "-"}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="game-stage">
        <div
          className="flex flex-col gap-1"
          style={{ width: `min(100%, calc(100cqh - ${mode === "2p" ? 56 : 0}px))` }}
        >
          {mode === "2p" && strip("b")}
          <div
            role="grid"
            aria-label="Chess board"
            className="relative grid aspect-square w-full grid-cols-8 border-[3px] border-border select-none"
          >
            {rows.map((rank) =>
              files.map((file) => {
                const square = `${file}${rank}` as Square;
                const piece = game.get(square);
                const dark = (FILES.indexOf(file) + rank) % 2 === 1;
                const isSelected = square === selected;
                const isTarget = targets.has(square);
                const isLast = last !== null && (last.from === square || last.to === square);
                const inCheck = piece?.type === "k" && piece.color === checked;
                return (
                  <button
                    key={square}
                    type="button"
                    tabIndex={-1}
                    data-testid={`sq-${square}`}
                    aria-label={`${square}, ${piece ? `${SIDE[piece.color].toLowerCase()} ${PIECE_NAMES[piece.type]}` : "empty"}${isTarget ? ", can move here" : ""}`}
                    aria-pressed={isSelected}
                    className="relative flex aspect-square touch-manipulation items-center justify-center"
                    style={{
                      backgroundColor: inCheck
                        ? "var(--neon-red)"
                        : isSelected
                          ? "var(--neon-yellow)"
                          : isLast
                            ? `color-mix(in oklab, var(--neon-green) 45%, ${dark ? "var(--ink)" : "var(--px-gray)"})`
                            : dark
                              ? "color-mix(in oklab, var(--neon-blue) 50%, var(--ink))"
                              : "color-mix(in oklab, var(--neon-blue) 30%, var(--px-white))",
                    }}
                    onClick={() => tap(square)}
                  >
                    {last &&
                      (last.capture === square || (last.promotion && last.to === square)) && (
                        <span
                          key={last.ply + last.from + last.to}
                          className="arc-square"
                          data-event={last.promotion ? "promotion" : "capture"}
                        >
                          <Burst small />
                        </span>
                      )}
                    {piece && (
                      <Piece
                        type={piece.type}
                        color={piece.color}
                        flipped={mode === "2p" && piece.color === "b"}
                      />
                    )}
                    {isTarget && (
                      <span
                        className={`pointer-events-none absolute ${
                          piece
                            ? "inset-0.5 border-[3px] border-neon-yellow"
                            : "h-[28%] w-[28%] bg-neon-yellow"
                        }`}
                      />
                    )}
                  </button>
                );
              }),
            )}
          </div>
          {mode === "2p" && strip("w")}
        </div>
      </div>

      {over ? (
        <ResultTitle
          outcome={!winner ? "draw" : mode === "cpu" && winner === "b" ? "loss" : "win"}
          detail={
            <>
              {winner
                ? `${SIDE[winner].toUpperCase()} WINS! · ${winner === "w" ? "1–0" : "0–1"}`
                : "½ – ½"}
              {note && (
                <span className="block" data-testid="chess-status">
                  {note}
                </span>
              )}
            </>
          }
        >
          {winner ? (
            <>
              <PixelIcon
                grid={["y..y..y", "yy.y.yy", "yyyyyyy", ".yyyyy.", ".yyyyy."]}
                className="inline-block h-5 w-5 mr-1 align-middle"
              />
              CHECKMATE!
            </>
          ) : (
            "DRAW!"
          )}
        </ResultTitle>
      ) : training?.state === "out" ? (
        <ResultTitle outcome="loss" detail={note}>
          OUT OF LIVES
        </ResultTitle>
      ) : (
        mode !== "2p" && (
          <p
            role="status"
            data-testid="chess-status"
            className="min-h-6 text-center font-term text-xl leading-none text-neon-yellow"
          >
            {checked ? "CHECK! " : ""}
            {status}
          </p>
        )
      )}

      <div className="flex flex-wrap justify-center gap-3">
        {mode === "train" ? (
          <>
            {training?.state === "solved" && (
              <button
                type="button"
                className="pixel-btn"
                style={{ ["--btn" as string]: "var(--neon-green)" }}
                onClick={nextPuzzle}
              >
                Next puzzle
              </button>
            )}
            {training?.state === "out" && (
              <button
                type="button"
                className="pixel-btn"
                style={{ ["--btn" as string]: "var(--neon-green)" }}
                onClick={() => reset("train", level)}
              >
                New run
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              className="pixel-btn"
              style={{ ["--btn" as string]: gameEnded ? "var(--neon-green)" : "var(--px-gray)" }}
              // Beating or drawing the computer keeps the score for the next game; losing starts over.
              data-key="n"
              onClick={() => reset(mode, level, mode === "cpu" && over && winner !== "b")}
            >
              {over ? "Play again" : "New game"}
            </button>
            <button
              type="button"
              className="pixel-btn"
              style={{ ["--btn" as string]: "var(--px-gray)" }}
              disabled={over || thinking || game.history().length === 0}
              data-key="u"
              onClick={undo}
            >
              Undo
            </button>
          </>
        )}
      </div>
    </GamePanel>
  );
}
