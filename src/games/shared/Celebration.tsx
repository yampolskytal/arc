import type { ReactNode } from "react";
import "./celebration.css";

export function Burst({ small = false }: { small?: boolean }) {
  return (
    <span aria-hidden="true" className={small ? "arc-burst tiny" : "arc-burst"}>
      {Array.from({ length: small ? 6 : 14 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37 + 4) % 98}%`, animationDelay: `${(i % 4) * 35}ms` }} />
      ))}
    </span>
  );
}

type Outcome = "win" | "loss" | "draw" | "clear";
export function ResultTitle({
  outcome,
  children,
  detail,
}: {
  outcome: Outcome;
  children: ReactNode;
  detail?: ReactNode;
}) {
  const success = outcome === "win" || outcome === "clear";
  return (
    <span role="status" className="arc-result" data-outcome={outcome}>
      {success && <Burst small={outcome === "clear"} />}
      <strong>{children}</strong>
      {detail != null && <span className="arc-detail">{detail}</span>}
    </span>
  );
}

/** Key by the achievement, never by the animation frame or running score. */
export function Milestone({ children, quick = false }: { children: ReactNode; quick?: boolean }) {
  return (
    <span role="status" className={quick ? "arc-toast quick" : "arc-toast"}>
      <Burst small />
      {children}
    </span>
  );
}
