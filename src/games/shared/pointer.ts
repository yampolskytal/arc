import type { PointerEvent } from "react";

/** Keeps a held button "down" while the finger slides off it. Safe when capture is refused. */
export function capturePointer(event: PointerEvent<Element>): void {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // The pointer is already gone; the press still counts.
  }
}
