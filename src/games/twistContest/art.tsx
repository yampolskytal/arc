import { PixelIcon } from "../shared/PixelIcon";

// Original dancers: June in a cyan bowling shirt, Kit in a coral swing outfit.
const JUNE = [
  "....nnnn....", "...nnnnnn...", "...nyyyyn...", "...yyyyky...", "....yyyy....",
  ".....yy.....", "...cccccc...", "..yccwwccy..", ".yyccccccyy.", "yy.cccccc.yy",
  "...cccccc...", "....bbbb....", "...bb..bb...", "..bb....bb..", ".ww......ww.",
];
const KIT = [
  "....rrrr....", "...rrrrrr...", "...ryyyyr...", "...yyyyky...", "....yyyy....",
  ".....yy.....", "...pppppp...", "..yppwwppy..", ".yyppppppyy.", "yy.pppppp.yy",
  "..pppppppp..", "...pppppp...", "....y..y....", "...yy..yy...", "..ww....ww..",
];
export function Diner({ dancing = false }: { dancing?: boolean }) {
  return (
    <div className="twist-diner relative h-24 overflow-hidden border-2 border-neon-red sm:h-40" role="img" aria-label="June and Kit twisting face to face on a checkerboard diner floor">
      <div className="absolute inset-x-0 top-2 text-center font-term text-xl text-neon-pink" style={{ textShadow: "0 0 8px var(--neon-red)" }}>THE CHERRY SPIN · EST. 1956</div>
      <div className="twist-booth absolute left-3 top-10 h-7 w-1/4" />
      <div className="twist-booth absolute right-3 top-10 h-7 w-1/4" />
      <div className="twist-floor absolute inset-x-0 bottom-0 h-14 sm:h-20" />
      <div className={`absolute bottom-2 left-[30%] ${dancing ? "twist-dance" : ""}`}>
        <PixelIcon grid={JUNE} className="h-20 w-16 sm:h-24 sm:w-20" />
      </div>
      <div className={`absolute bottom-2 right-[30%] ${dancing ? "twist-dance twist-partner" : ""}`} style={{ transform: "scaleX(-1)" }}>
        <PixelIcon grid={KIT} className="h-20 w-16 sm:h-24 sm:w-20" />
      </div>
    </div>
  );
}
export function GoldenTrophy() {
  return <PixelIcon className="h-16 w-16" title="Golden Trophy" grid={[
    "..yyyyyyyy..", "yyywwyyyyyyy", "y.yyyyyyyy.y", "y.yyyyyyyy.y", "yyyoyyyyoyyy",
    "..oyyyyyyo..", "...oyyyyo...", ".....yy.....", ".....yy.....", "....yyyy....", "..oooooooo..",
  ]} />;
}