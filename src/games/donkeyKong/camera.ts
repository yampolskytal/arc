import { H, W } from "./engine";

// Keep the entire girder visible and at least four floors of warning above the player.
export function viewHeight(width: number, height: number) {
  if (!width || !height) return H;
  const scale = Math.min(width / W, height < 400 ? 2 : 3);
  return Math.min(H, Math.max(150, Math.ceil(height / scale)));
}

export function cameraTop(feet: number, height: number) {
  return Math.max(0, Math.min(H - height, Math.round(feet - height * 0.72)));
}
