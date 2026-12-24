import { memo, useEffect, useRef, useState } from "react";
import { PixelIcon } from "../shared/PixelIcon";
import { dancer, scenery } from "./pixels";
import type { Pose } from "./engine";
import "./diner.css";

export const Diner = memo(
  function Diner({ one, two }: { one: Pose; two: Pose }) {
    const scene = useRef<HTMLCanvasElement>(null);
    const figures = useRef<HTMLCanvasElement>(null);
    const [dimensions, resize] = useState({ width: 112, height: 70 });
    useEffect(() => {
      const canvas = scene.current;
      if (!canvas || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        const { clientWidth: w, clientHeight: h } = canvas;
        if (!w || !h) return;
        const sideways = window.matchMedia(
          "(orientation:landscape) and (max-height:560px)",
        ).matches;
        const scale = Math.min(w / (sideways ? 232 : 102), h / 70);
        resize({ width: Math.round(w / scale), height: Math.round(h / scale) });
      });
      observer.observe(canvas);
      return () => observer.disconnect();
    }, []);
    useEffect(() => {
      const ctx = scene.current?.getContext("2d");
      if (ctx) scenery(ctx);
    }, [dimensions]);
    useEffect(() => {
      const ctx = figures.current?.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, dimensions.width, dimensions.height);
      dancer(ctx, 0, one);
      dancer(ctx, 1, two);
    }, [dimensions, one, two]);
    return (
      <div
        className="twist-stage"
        role="img"
        aria-label="Twist contest. Player one on the left, player two on the right."
      >
        <canvas ref={scene} {...dimensions} />
        <canvas ref={figures} {...dimensions} />
      </div>
    );
  },
  (a, b) =>
    a.one.step === b.one.step &&
    a.one.reach === b.one.reach &&
    a.two.step === b.two.step &&
    a.two.reach === b.two.reach,
);

export function GoldenTrophy() {
  return (
    <PixelIcon
      className="h-16 w-16"
      title="Golden Trophy"
      grid={[
        "..yyyyyyyy..",
        "yyywwyyyyyyy",
        "y.yyyyyyyy.y",
        "y.yyyyyyyy.y",
        "yyyoyyyyoyyy",
        "..oyyyyyyo..",
        "...oyyyyo...",
        ".....yy.....",
        ".....yy.....",
        "....yyyy....",
        "..oooooooo..",
      ]}
    />
  );
}
