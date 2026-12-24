import type { State } from "./engine";

const PAC_OPEN = ["..xxx..", ".xxxxx.", "xxxx...", "xxx....", "xxxx...", ".xxxxx.", "..xxx.."];
const PAC_NARROW = ["..xxx..", ".xxxxx.", "xxxxxxx", "xxxx...", "xxxxxxx", ".xxxxx.", "..xxx.."];
export function mouth(pac: State["pac"], clock: number) {
  const open = pac.dir >= 0 && Math.floor(clock * 10) % 2 === 0;
  return { rows: open ? PAC_OPEN : PAC_NARROW, face: pac.face };
}
