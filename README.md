# 🎮 Pavel's Arcade

**A retro-inspired web arcade featuring 15 playable mini-games,
pixel-art visuals, responsive controls, and browser-based audio.**

[**Play the arcade**](https://pavels-arcade.yampolskytal.workers.dev) ·
[**Source code**](https://github.com/yampolskytal/arcade)

## Preview

<table>
  <tr>
    <td width="70%" align="center" valign="top">
      <img src="screenshots/arcade-home.png" alt="Pavel's Arcade Homepage" width="100%">
    </td>
    <td width="30%" align="center" valign="top">
      <img src="screenshots/diner-twist.png" alt="Diner Twist Gameplay" width="100%">
      <img src="screenshots/turbo-lane.png" alt="Turbo Lane Gameplay" width="100%">
    </td>
  </tr>
</table>


## Overview

Pavel's Arcade is a collection of classic arcade and puzzle experiences
brought together in a single browser-based application. The project
combines nostalgic pixel-art styling with modern frontend tooling,
responsive layouts, keyboard-driven gameplay, and lightweight audio
effects.

## Features

-   **15 mini-games** spanning arcade action, racing, rhythm, puzzles,
    and strategy.
-   **Retro pixel-art interface** with game-specific visuals and cover
    artwork.
-   **Responsive gameplay** designed for desktop and mobile screens.
-   **Keyboard controls** with in-game instructions and touch
    interactions where supported.
-   **Audio feedback** using browser audio capabilities, with global
    mute and volume preferences.
-   **Achievements and end-game feedback**, including score displays,
    milestones, and victory animations.
-   **Single- and two-player experiences** in supported games.

## Games

  Game            Genre / concept
  --------------- -------------------------------------------
  Diner Twist     Two-player rhythm and dance challenge
  Word Guess      Word puzzle
  Star Wars       Space shooter
  Paddle          Classic paddle arcade game
  Pac-Man         Maze chase
  Chair Hopper    Platforming and obstacle avoidance
  Brick Blaster   Brick-breaking arcade game with power-ups
  Coin Runner     Collect-and-avoid platform game
  Turbo Lane      Two-player driving and spotting challenge
  Tetris          Falling-block puzzle
  Pixel Mines     Minesweeper-style logic puzzle
  2048 Neon       Number-merging puzzle
  Road Hopper     Road-crossing arcade game
  Chess           Strategy board game
  Globe Guess     Geography guessing game

## Tech Stack

  -----------------------------------------------------------------------
  Technology                          Purpose
  ----------------------------------- -----------------------------------
  **React 19**                        Component-based UI

  **TypeScript**                      Type-safe application development

  **Vite**                            Frontend development and build
                                      tooling

  **TanStack Start / Router**         Application routing and framework
                                      integration

  **Tailwind CSS 4**                  Styling and responsive layouts

  **Web Audio API**                   Browser-based sound effects and
                                      audio playback

  **Bun**                             Package management and local
                                      development

  **Vitest**                          Automated testing

  **Cloudflare Workers**              Hosting and deployment
  -----------------------------------------------------------------------

## Getting Started

### Prerequisites

-   [Bun](https://bun.sh/) installed
-   Git

### Local development

``` bash
git clone https://github.com/yampolskytal/arcade.git
cd arcade
bun install
bun run dev
```

Open the local URL printed by the development server (typically
`http://localhost:8080`).

### Build and test

``` bash
bun run build
bun run test
```

> Scripts and local ports are subject to the repository's current
> configuration. Check `package.json` if your checkout differs.

## Controls and Audio

Each game displays its own controls and instructions. Some games support
two players on one keyboard, while others offer a single-player
experience. Supported mobile interactions depend on the individual game.

Audio is managed in the browser and is subject to the device's
output-volume settings. Browser restrictions may require an initial tap
or keypress before playback starts. Use the in-app mute and volume
settings to adjust the arcade audio independently.

## Deployment

The arcade is hosted on **Cloudflare Workers** and connected to the
GitHub repository for deployment from the main branch.

**Live:** https://pavels-arcade.yampolskytal.workers.dev

## Project Structure

This is a React/TypeScript application. Game-specific components and
logic are organized within the source tree, with shared UI and utilities
supporting the overall arcade experience. Refer to the repository for
the current directory layout.

## Development Notes

-   Preserve existing game mechanics and keyboard mappings when changing
    presentation.
-   Keep game artwork and homepage cover art visually consistent.
-   Favor lightweight animations and audio to maintain smooth gameplay.
-   Validate changes with automated tests and a production build before
    deployment.

------------------------------------------------------------------------

*Built for the browser. Inspired by the arcade.*
