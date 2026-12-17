export type BlockColor = "c" | "p" | "y" | "v";

export interface Level {
  /** Colour the ball starts with. */
  color: BlockColor;
  /**
   * One string per row of bricks. `.` empty, `#` unbreakable wall,
   * `c p y v` bricks, `C P Y V` paint bricks that recolour the ball.
   */
  rows: readonly string[];
}

export const COLS = 11;

export const LEVELS: readonly Level[] = [
  {
    color: "c",
    rows: ["...........", ".ccccccccc.", ".ccccccccc.", ".ccccccccc.", ".ccccccccc."],
  },
  {
    color: "c",
    rows: [
      "...........",
      ".cccc.pppp.",
      ".cccc.pppp.",
      ".cccc.pppp.",
      "...........",
      "...........",
      "P.........C",
    ],
  },
  {
    color: "c",
    rows: [
      "...........",
      ".yy.ccc.yy.",
      ".yy.ccc.yy.",
      ".pp.....pp.",
      ".pp.#P#.pp.",
      "...........",
      "Y.........C",
    ],
  },
  {
    color: "p",
    rows: [
      "...........",
      ".cpcpcpcpc.",
      ".pcpcpcpcp.",
      ".cpcpcpcpc.",
      ".pcpcpcpcp.",
      "...........",
      "...........",
      "C....#....P",
    ],
  },
  {
    color: "c",
    rows: [
      "...........",
      "cc.pp.yy.vv",
      "cc.pp.yy.vv",
      "cc.pp.yy.vv",
      "...........",
      ".#.......#.",
      "C..P...Y..V",
    ],
  },
  {
    color: "y",
    rows: [
      "...........",
      ".yyyy.yyyy.",
      ".y..y.y..y.",
      ".y.cy.yc.y.",
      ".yyyy.yyyy.",
      "...........",
      ".ppp...ppp.",
      "...........",
      "Y..C.#.P..Y",
    ],
  },
  {
    color: "c",
    rows: [
      "...........",
      "#.ccccccc.#",
      "..ppppppp..",
      "#.yyyyyyy.#",
      "..vvvvvvv..",
      "#.ccccccc.#",
      "...........",
      "...........",
      "P.Y.....V.C",
    ],
  },
  {
    color: "v",
    rows: [
      "...........",
      ".....v.....",
      "....vpv....",
      "...vpcpv...",
      "..vpcycpv..",
      "...vpcpv...",
      "....vpv....",
      ".....v.....",
      "...........",
      "V.P.....C.Y",
    ],
  },
];
