import { SoundControls } from "./SoundControls";
import { playSound, silence } from "./sound";
import {
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";

export type Controls = {
  down: (event: KeyboardEvent) => void;
  up?: (event: KeyboardEvent) => void;
  release?: () => void;
};

type Props = HTMLAttributes<HTMLDivElement> & {
  controls?: RefObject<Controls | null>;
  phase: string;
  startCue?: "start" | "rev" | "boss";
  enter: () => void;
  bindings: string;
  enterAction?: string | undefined;
  instructions?: ReactNode;
  columns?: number;
  flagCell?: (index: number) => void;
};

export function GamePanel({
  instructions,
  controls,
  phase,
  startCue = "start",
  enter,
  bindings,
  enterAction,
  columns,
  flagCell,
  children,
  ...props
}: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [engaged, setEngaged] = useState(false);
  const ready = phase === "ready" || (phase === "idle" && !engaged);
  const ended = ["over", "won", "lost", "clear"].includes(phase);
  const previousPhase = useRef(phase);
  useEffect(() => silence, []);
  useEffect(() => {
    const prev = previousPhase.current;
    previousPhase.current = phase;
    if (prev === phase) return;
    const active = phase === "playing" || phase === "serve";
    if (
      phase === "ready" ||
      phase === "idle" ||
      (["won", "lost", "clear", "over"].includes(prev) && active)
    )
      silence();
    if ((prev === "ready" || prev === "over") && active) playSound(startCue);
  }, [phase, startCue]);
  const focus = () => panel.current?.focus({ preventScroll: true });
  useEffect(() => {
    if (
      document.activeElement === document.body ||
      (ended && panel.current?.contains(document.activeElement))
    )
      focus();
  }, [ended]);
  useEffect(() => {
    const release = () => controls?.current?.release?.();
    window.addEventListener("blur", release);
    return () => window.removeEventListener("blur", release);
  }, [controls]);

  function handle(event: KeyboardEvent) {
    const target = event.target;
    const root = panel.current;
    if (
      !root ||
      !(target instanceof HTMLElement) ||
      !root.contains(target) ||
      target.closest('input, textarea, select, [contenteditable], [role="textbox"], a') ||
      document.querySelector('dialog[open], [role="dialog"]:not([hidden]), [aria-modal="true"]') ||
      event.defaultPrevented ||
      event.isComposing
    )
      return;
    if (event.type === "keyup") {
      controls?.current?.up?.(event);
      return;
    }
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.key;
    if (key === "?" && instructions && !event.repeat) {
      controls?.current?.release?.();
      root.querySelector("dialog")?.showModal();
      return;
    }
    if (event.repeat) {
      if (/^(Enter| |Arrow.*|Backspace|[+\-=])$/.test(key)) event.preventDefault();
      return;
    }
    if (
      target.closest("button") &&
      !target.closest('[role="grid"]') &&
      (key === "Enter" || key === " ")
    )
      return;
    if (/^[a-z0-9]$/i.test(key)) {
      const shortcut = root.querySelector<HTMLButtonElement>(`[data-key="${key.toLowerCase()}"]`);
      if (shortcut) {
        event.preventDefault();
        shortcut.click();
        return;
      }
    }
    if (["+", "=", "-"].includes(key)) {
      const picker = root.querySelectorAll<HTMLButtonElement>("[data-level] button");
      picker[key === "-" ? 0 : 1]?.click();
      return;
    }
    if (key === "Enter" && (ready || ended)) {
      event.preventDefault();
      setEngaged(true);
      enter();
      if (columns && ready) root.querySelector<HTMLButtonElement>('[role="grid"] button')?.focus();
      return;
    }
    if (ended) return;
    if (columns) {
      const cells = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="grid"] button'));
      const index = Math.max(0, cells.indexOf(target as HTMLButtonElement));
      const delta: Record<string, number> = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -columns,
        ArrowDown: columns,
      };
      if (
        Object.hasOwn(delta, key) ||
        key === " " ||
        key === "Enter" ||
        (flagCell && key.toLowerCase() === "f")
      ) {
        event.preventDefault();
        setEngaged(true);
        if (Object.hasOwn(delta, key)) {
          const next = index + delta[key]!;
          const wrap =
            Math.abs(delta[key]!) === 1 &&
            Math.floor(next / columns) !== Math.floor(index / columns);
          (wrap ? cells[index] : (cells[next] ?? cells[index]))?.focus({ preventScroll: true });
        } else if (key.toLowerCase() === "f") flagCell?.(index);
        else cells[index]?.click();
      }
      return;
    }
    controls?.current?.down(event);
    if (event.defaultPrevented || /^[a-z]$/i.test(key)) setEngaged(true);
  }

  return (
    <div
      {...props}
      ref={panel}
      tabIndex={0}
      onKeyDown={(e) => handle(e.nativeEvent)}
      onKeyUp={(e) => handle(e.nativeEvent)}
      onBlur={(e) => {
        if (
          !e.currentTarget.contains(e.relatedTarget) ||
          (e.relatedTarget as Element)?.closest?.("input,textarea,select,[contenteditable]")
        )
          controls?.current?.release?.();
      }}
      onPointerDownCapture={(e) => {
        if (!(e.target as Element).closest("input,textarea,select,[contenteditable],dialog"))
          focus();
      }}
      onClick={(e) => {
        const button = (e.target as Element).closest("button");
        if (
          button &&
          !button.closest('[role="grid"],dialog') &&
          !e.currentTarget.querySelector("input:focus")
        )
          focus();
      }}
    >
      {children}
      {instructions && (
        <dialog
          id="how-to-play"
          className="m-auto max-w-[90vw] border-2 border-neon-cyan bg-card p-4 text-center text-foreground backdrop:bg-black/70"
          onClose={focus}
        >
          <h2 className="mb-3 font-pixel text-xs text-neon-yellow">How to play</h2>
          {instructions}
          <p className="my-3 max-w-sm font-term text-xl leading-none text-neon-cyan">{bindings}</p>
          <SoundControls />
          <form method="dialog">
            <button className="pixel-btn">Close · ESC</button>
          </form>
        </dialog>
      )}
      <div className="game-keys" role="group" aria-label="Controls">
        <strong>CONTROLS</strong>
        {(ready || ended) && (
          <strong>Press ENTER to {enterAction ?? (ready ? "start" : "restart")}</strong>
        )}
        <span>{bindings}</span>
      </div>
    </div>
  );
}
