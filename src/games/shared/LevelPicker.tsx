/** Shows the current level and lets the player jump straight to another one. */
export function LevelPicker({
  label = "LEVEL",
  level,
  max,
  onPick,
  testId,
}: {
  label?: string;
  level: number;
  /** Highest level that can be jumped to. */
  max: number;
  onPick: (level: number) => void;
  testId?: string;
}) {
  const name = label.toLowerCase();
  return (
    <div data-level className="flex items-center gap-2" role="group" aria-label={`Choose ${name}`}>
      <button
        type="button"
        className="pixel-btn h-8 w-8 p-0"
        aria-label={`Previous ${name}`}
        disabled={level <= 1}
        onClick={() => onPick(Math.min(level - 1, max))}
      >
        <span className="font-sans text-base font-bold">−</span>
      </button>
      <span className="min-w-20 text-center font-term text-xl leading-none" data-testid={testId}>
        {label} {level}
      </span>
      <button
        type="button"
        className="pixel-btn h-8 w-8 p-0"
        aria-label={`Next ${name}`}
        disabled={level >= max}
        onClick={() => onPick(level + 1)}
      >
        <span className="font-sans text-base font-bold">+</span>
      </button>
    </div>
  );
}
