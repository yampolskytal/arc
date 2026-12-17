# Pavel’s Pixel Arcade

Build a retro pixel-art digital arcade website inspired by the classic Friv game grid layout.

Visual Style:

Crisp pixel-art arcade aesthetic (dark navy/charcoal background with subtle CRT scanline texture, bright neon/retro accent colors, pixel font like Press Start 2P or VT323 paired with a clean readable UI font).

Top header with a glowing arcade title: PAVEL’S ARCADE and a small filter bar (All, Action, Puzzle, Racing).

A Friv-style responsive grid of square, colorful game tiles with custom pixel-art SVG icons/thumbnails, subtle hover glow & scale animation, and the game title on hover/below.

Game Tiles to include:

Word Guess (Wordle-style) — Puzzle
Krillion — Puzzle
Star Defenders (Space Invaders-style) — Action
Retro Paddle (Pong-style) — Action
Chomp Maze (Pac-Man-style) — Action
Barrel Climb (Donkey Kong-style) — Action
Brick Blaster (Breakout-style) — Action
Coin Runner (Endless jumper / Dino-style) — Action
Turbo Lane (Top-down car racing) — Racing
Block Drop (Tetris-style) — Puzzle
Pixel Mines (Minesweeper-style) — Puzzle
2048 Neon — Puzzle
Road Hopper (Frogger-style) — Action
chess (with games and training) - Puzzle
Flag/country guesser based on how the country looks like on the map and all (like worldle) - Puzzle

Architecture & Functionality:

Clicking any tile opens a dedicated full-screen game view (clean centered container with a ← Back to Arcade button, current score, high score saved in localStorage, and a Restart button).

Organize each game as its own isolated React component inside a src/games/ folder so we can build and polish them one at a time.

for the games that can be 2 player games (like the retro puzzle) make them two player games so two ppl on one phone, one on each side

For this first step, build the full Friv-style hub, navigation, high score tracker, and placeholder screens inside each game view. We will implement the actual games one by one next.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/025ff909-904f-4a24-8448-ab5fa02b6945).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
