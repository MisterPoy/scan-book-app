import { memo } from "react";

/** Teintes des dos : celles des couvertures composées, un seul dos rouge. */
const SPINES = ["#1f1d1a", "#1f3a33", "#e6dfcf", "#1e2b45", "#8a6420", "#5a2330", "#3d5a2a", "#2f4f5f", "#d8cfbd"];
const RED = "#9e2c17";
const LIGHT_SPINES = new Set(["#e6dfcf", "#d8cfbd"]);

interface Spine {
  x: number;
  w: number;
  h: number;
  fill: string;
  bands: number;
  foot: boolean;
  leaning: boolean;
}

/** Dos de livres d'une étagère, toujours le même tirage (pseudo-aléatoire fixe). */
function buildSpines(width: number, base: number): Spine[] {
  let seed = 7;
  const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const spines: Spine[] = [];
  let x = 4;
  let index = 0;
  while (x < width - 30) {
    const w = 9 + Math.round(rand() * 12);
    const h = 30 + Math.round(rand() * 26);
    const fill = index === 5 ? RED : SPINES[Math.floor(rand() * SPINES.length)];
    const bands = rand() > 0.35 ? 2 : 0;
    const foot = rand() > 0.6;
    const leaning = index === 9;
    spines.push({ x, w, h: Math.min(h, base - 4), fill, bands, foot, leaning });
    x += w + (leaning ? 9 : rand() > 0.85 ? 3 : 1);
    index += 1;
  }
  return spines;
}

const WIDTH = 340;
const BASE = 62;
const SPINE_LIST = buildSpines(WIDTH, BASE);

/**
 * Étagère de dos de livres (habillage validé le 02/12/2026, variante A) :
 * posée sous le titre de l'accueil et de la Collection, elle prolonge le
 * logo. Purement décorative.
 */
function BookShelf({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} 70`}
      className={`k-shelf block h-auto w-full max-w-[420px] ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      {SPINE_LIST.map((spine, index) => {
        const band = LIGHT_SPINES.has(spine.fill) ? "rgb(18 17 16 / 35%)" : "rgb(255 255 255 / 55%)";
        const body = (
          <>
            <rect x={spine.x} y={BASE - spine.h} width={spine.w} height={spine.h} rx="1.8" fill={spine.fill} className="k-shelf-spine" />
            {spine.bands > 0 && (
              <>
                <rect x={spine.x + 2} y={BASE - spine.h + 6} width={spine.w - 4} height="1.6" fill={band} />
                <rect x={spine.x + 2} y={BASE - spine.h + 9.5} width={spine.w - 4} height="1.6" fill={band} />
              </>
            )}
            {spine.foot && <rect x={spine.x + 2} y={BASE - 11} width={spine.w - 4} height="1.6" fill={band} />}
          </>
        );
        return spine.leaning ? (
          <g key={index} transform={`rotate(-13 ${spine.x} ${BASE})`}>
            {body}
          </g>
        ) : (
          <g key={index}>{body}</g>
        );
      })}
      <rect x="0" y={BASE} width={WIDTH} height="3.5" rx="1.75" className="fill-ink" />
    </svg>
  );
}

export default memo(BookShelf);
