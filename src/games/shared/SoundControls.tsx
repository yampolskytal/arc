import { configure, toggleSound, useSound } from "./sound";
export function SoundControls({ compact = false }: { compact?: boolean }) {
  const { enabled, volume } = useSound();
  const slider = (
    <label className="flex items-center gap-2 font-term text-xl text-neon-yellow">
      Volume{" "}
      <input
        className="w-24 accent-neon-cyan"
        type="range"
        aria-label="Master volume"
        min={0}
        max={100}
        value={volume}
        aria-valuetext={volume + "%"}
        onChange={(e) => configure(enabled, e.currentTarget.valueAsNumber)}
      />
      <span className="w-10">{volume}%</span>
    </label>
  );
  return (
    <div className="relative flex items-center justify-center gap-1">
      <button
        type="button"
        className="pixel-btn min-h-10 min-w-10 !p-1"
        aria-label="Sound"
        title={enabled ? "Mute sound" : "Enable sound"}
        aria-pressed={enabled}
        onClick={toggleSound}
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 16 16"
          fill="currentColor"
          className={enabled && volume ? "text-neon-yellow" : "text-neon-red"}
        >
          <path d="M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1Z" />
          <path
            d={
              enabled && volume
                ? "M10 6h1v4h-1zM12 4h1v2h-1zM13 6h1v4h-1zM12 10h1v2h-1z"
                : "M10 5h2v2h1V5h2v2h-2v2h2v2h-2V9h-1v2h-2V9h2V7h-2Z"
            }
          />
        </svg>
      </button>
      {compact ? (
        <details
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.currentTarget.open = false;
              e.currentTarget.querySelector("summary")?.focus();
            }
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
          }}
        >
          <summary
            className="pixel-btn min-h-10 min-w-10 cursor-pointer list-none !p-1 font-term !text-base"
            aria-label="Volume settings"
          >
            {volume}%
          </summary>
          <div className="absolute right-0 top-full z-20 mt-2 border-2 border-neon-cyan bg-ink p-3">
            {slider}
          </div>
        </details>
      ) : (
        slider
      )}
    </div>
  );
}
