import React from 'react';
import type {
  CrestCrown,
  CrestEmblem,
  CrestPattern,
  CrestShape,
  CrestStars,
} from '../types/game';

/**
 * Shape geometry in a normalized [0..100, 0..100] primary crest coordinate system.
 * `outerPath` is the primary shield outline (and clip boundary).
 * `innerPath` is the inset stroke used when `doubleBorder` is enabled.
 * `hasBuiltInLaurel` / `hasBuiltInWings` / `hasBuiltInRibbon` prevent ornament duplication.
 */
export interface CrestShapeGeometry {
  outerPath: string;
  innerPath: string;
  pointedBottom?: boolean;
  needsWideViewBox?: boolean;
  hasBuiltInLaurel?: boolean;
  hasBuiltInWings?: boolean;
  hasBuiltInRibbon?: boolean;
  topAnchorY: number;
  centerY?: number;
}

export const CREST_SHAPE_GEOMETRY: Record<CrestShape, CrestShapeGeometry> = {
  // 01 Clásico — Classic gently arched heater shield
  classic: {
    outerPath: 'M 14 14 Q 50 5 86 14 L 86 48 C 86 73 69 88 50 96 C 31 88 14 73 14 48 Z',
    innerPath: 'M 19 18.5 Q 50 11 81 18.5 L 81 48 C 81 69.5 66 82.5 50 89.5 C 34 82.5 19 69.5 19 48 Z',
    topAnchorY: 9,
  },
  // 02 Español — Scalloped 3-peak top & flared lower hips (SOL)
  spanish: {
    outerPath:
      'M 16 11 Q 29 17 40 12 Q 50 6 60 12 Q 71 17 84 11 L 87 19 Q 81 30 82 42 Q 89 52 87 58 C 84 78 68 89 50 96 C 32 89 16 78 13 58 Q 11 52 18 42 Q 19 30 13 19 Z',
    innerPath:
      'M 20 16.5 Q 31 21 41 16.5 Q 50 12 59 16.5 Q 69 21 80 16.5 L 81.5 22 Q 76.5 31 77.5 43 Q 82.5 51 81.5 57 C 79 74 65.5 83.5 50 89.5 C 34.5 83.5 21 74 18.5 57 Q 17.5 51 22.5 43 Q 23.5 31 18.5 22 Z',
    topAnchorY: 9,
  },
  // 03 Barroco — Ornate scrolled crest with notched upper/lower curves
  baroque: {
    outerPath:
      'M 50 6 Q 60 11 66 10 Q 75 16 84 22 Q 79 31 81 39 Q 88 47 84 56 Q 79 65 81 74 Q 70 84 58 88 L 50 96 L 42 88 Q 30 84 19 74 Q 21 65 16 56 Q 12 47 19 39 Q 21 31 16 22 Q 25 16 34 10 Q 40 11 50 6 Z',
    innerPath:
      'M 50 12 Q 59 16 64.5 15.5 Q 72 20 78.5 25 Q 74.5 33 76 40 Q 81.5 47 78.5 55 Q 74 63 75.5 71 Q 66.5 79.5 56 83 L 50 89 L 44 83 Q 33.5 79.5 24.5 71 Q 26 63 21.5 55 Q 18.5 47 24 40 Q 25.5 33 21.5 25 Q 28 20 35.5 15.5 Q 41 16 50 12 Z',
    topAnchorY: 8,
  },
  // 04 Inglés — Classic notched upper shoulders & ogee base
  english: {
    outerPath:
      'M 22 9 L 78 9 Q 79 19 88 23 L 84 44 C 89 64 82 81 64 87 Q 55 90 50 96 Q 45 90 36 87 C 18 81 11 64 16 44 L 12 23 Q 21 19 22 9 Z',
    innerPath:
      'M 26 14 L 74 14 Q 75.5 22.5 82 26 L 78.5 44 C 82.5 61.5 77 76 62 81.5 Q 54 84 50 89 Q 46 84 38 81.5 C 23 76 17.5 61.5 21.5 44 L 18 26 Q 24.5 22.5 26 14 Z',
    topAnchorY: 9,
  },
  // 05 Medallón — Perfect circular crest (COR)
  medallion: {
    outerPath: 'M 50 6 A 44 44 0 1 1 49.99 6 Z',
    innerPath: 'M 50 12 A 38 38 0 1 1 49.99 12 Z',
    topAnchorY: 6,
  },
  // 06 Italiano — Vertical oval crest (REY)
  italian: {
    outerPath: 'M 50 4 A 37 46 0 1 1 49.99 4 Z',
    innerPath: 'M 50 10 A 31.5 40 0 1 1 49.99 10 Z',
    topAnchorY: 5,
  },
  // 07 Hexágono — Crisp pointy-top hexagon (FOR)
  hexagon: {
    outerPath: 'M 50 4 L 89 27 L 89 73 L 50 96 L 11 73 L 11 27 Z',
    innerPath: 'M 50 10.5 L 83.5 30 L 83.5 70 L 50 89.5 L 16.5 70 L 16.5 30 Z',
    topAnchorY: 6,
  },
  // 08 Diamante — Tall athletic diamond
  diamond: {
    outerPath: 'M 50 4 L 84 50 L 50 96 L 16 50 Z',
    innerPath: 'M 50 12 L 78 50 L 50 88 L 22 50 Z',
    pointedBottom: true,
    topAnchorY: 6,
  },
  // 09 Estandarte — Flat-top banner with V bottom
  banner: {
    outerPath: 'M 14 8 L 86 8 L 86 73 L 50 96 L 14 73 Z',
    innerPath: 'M 19.5 13.5 L 80.5 13.5 L 80.5 70 L 50 89.5 L 19.5 70 Z',
    topAnchorY: 8,
  },
  // 10 Gótico — Pointed gothic arch with flat base
  gothic: {
    outerPath: 'M 50 5 C 71 14 84 32 84 54 L 84 91 L 16 91 L 16 54 C 16 32 29 14 50 5 Z',
    innerPath: 'M 50 11.5 C 67 19.5 78.5 35 78.5 54 L 78.5 85.5 L 21.5 85.5 L 21.5 54 C 21.5 35 33 19.5 50 11.5 Z',
    topAnchorY: 6,
    centerY: 54,
  },
  // 11 Alado — Shield with integrated heraldic side wings
  winged: {
    outerPath:
      'M 24 18 L 50 10 L 76 18 L 76 23 L 114 23 L 107 34 L 100 35 L 95 45 L 88 47 L 83 55 L 77 56 C 75 74 64 87 50 95 C 36 87 25 74 23 56 L 17 55 L 12 47 L 5 45 L 0 35 L -7 34 L -14 23 L 24 23 Z',
    innerPath:
      'M 28 22 L 50 15.5 L 72 22 L 72 55 C 70 71 61 82 50 89 C 39 82 30 71 28 55 Z',
    needsWideViewBox: true,
    hasBuiltInWings: true,
    topAnchorY: 10,
  },
  // 12 Octógono — Crisp balanced octagon (NOR)
  octagon: {
    outerPath: 'M 30 8 L 70 8 L 92 30 L 92 70 L 70 92 L 30 92 L 8 70 L 8 30 Z',
    innerPath: 'M 32.5 13.5 L 67.5 13.5 L 86.5 32.5 L 86.5 67.5 L 67.5 86.5 L 32.5 86.5 L 13.5 67.5 L 13.5 32.5 Z',
    topAnchorY: 8,
  },
  // 13 Águila — Broad-shouldered contoured crest
  eagle: {
    outerPath:
      'M 18 11 Q 33 19 50 9 Q 67 19 82 11 L 90 22 Q 82 33 82 47 C 87 64 84 82 65 88 Q 55 90 50 96 Q 45 90 35 88 C 16 82 13 64 18 47 Q 18 33 10 22 Z',
    innerPath:
      'M 22 17 Q 35 23.5 50 15 Q 65 23.5 78 17 L 83 24 Q 76.5 34 76.5 47 C 81 62 78.5 77 62.5 82.5 Q 54 84.5 50 89.5 Q 46 84.5 37.5 82.5 C 21.5 77 19 62 23.5 47 Q 23.5 34 17 24 Z',
    topAnchorY: 9,
  },
  // 14 Moderno — Sleek rounded-top tapered teardrop shield
  modern: {
    outerPath: 'M 15 21 Q 50 3 85 21 C 88 53 72 80 50 96 C 28 80 12 53 15 21 Z',
    innerPath: 'M 20.5 24.5 Q 50 10 79.5 24.5 C 82 52 68 75 50 89 C 32 75 18 52 20.5 24.5 Z',
    pointedBottom: true,
    topAnchorY: 11,
  },
  // 15 Laureado — Circular medallion with integrated twin laurel wreath
  laurel_medallion: {
    outerPath: 'M 50 14 A 36 36 0 1 1 49.99 14 Z',
    innerPath: 'M 50 19.5 A 30.5 30.5 0 1 1 49.99 19.5 Z',
    needsWideViewBox: true,
    hasBuiltInLaurel: true,
    topAnchorY: 13,
  },
  // 16 Francés — Straight top with upper corner serifs & ogee point
  french: {
    outerPath:
      'M 12 8 L 88 8 L 88 18 L 83 24 L 83 78 C 72 86 58 89 50 96 C 42 89 28 86 17 78 L 17 24 L 12 18 Z',
    innerPath:
      'M 17.5 13.5 L 82.5 13.5 L 82.5 17 L 77.5 23 L 77.5 75 C 68.5 81.5 56.5 84 50 89.5 C 43.5 84 31.5 81.5 22.5 75 L 22.5 23 L 17.5 17 Z',
    topAnchorY: 8,
  },
  // 17 Nórdico — Wide domed top sweeping to deep point (MAR)
  nordic: {
    outerPath: 'M 14 25 C 14 6 86 6 86 25 C 86 58 68 82 50 96 C 32 82 14 58 14 25 Z',
    innerPath: 'M 19.5 26 C 19.5 12.5 80.5 12.5 80.5 26 C 80.5 55.5 64.5 77 50 89 C 35.5 77 19.5 55.5 19.5 26 Z',
    pointedBottom: true,
    topAnchorY: 10,
  },
  // 18 Sudamericano — Tall classic crest with gentle 3-point crown top
  south_american: {
    outerPath:
      'M 16 14 Q 33 16 50 8 Q 67 16 84 14 L 84 48 C 84 74 68 88 50 96 C 32 88 16 74 16 48 Z',
    innerPath:
      'M 21 19 Q 35 20.5 50 14 Q 65 20.5 79 19 L 79 48 C 79 70.5 65 82.5 50 89.5 C 35 82.5 21 70.5 21 48 Z',
    topAnchorY: 9,
  },
  // 19 Vértice — Angular peaked geometric shield
  vertex: {
    outerPath: 'M 50 6 L 87 22 L 83 74 L 50 96 L 17 74 L 13 22 Z',
    innerPath: 'M 50 12 L 81.5 25.5 L 78 71 L 50 89.5 L 22 71 L 18.5 25.5 Z',
    topAnchorY: 7,
  },
  // 20 Cinta — Classic shield with integrated bottom curved ribbon
  ribbon_shield: {
    outerPath:
      'M 17 14 Q 34 17 50 10 Q 66 17 83 14 L 83 47 C 83 70 68 84 50 92 C 32 84 17 70 17 47 Z',
    innerPath:
      'M 22 19 Q 36 21 50 15.5 Q 64 21 78 19 L 78 47 C 78 66.5 65 78.5 50 85.5 C 35 78.5 22 66.5 22 47 Z',
    needsWideViewBox: true,
    hasBuiltInRibbon: true,
    pointedBottom: true,
    topAnchorY: 10,
  },
};

/**
 * Renders the interior pattern clipped inside the active crest shape.
 * Base fill is `primaryColor`; pattern shapes use `secondaryColor`.
 */
export function renderCrestPattern(
  pattern: CrestPattern,
  primaryColor: string,
  secondaryColor: string,
  accentHex: string
): React.ReactNode {
  switch (pattern) {
    case 'solid':
      // 01 Liso — Solid primary with subtle diagonal sheen
      return (
        <polygon points="-15,100 115,-10 115,115 -15,115" fill="#000000" opacity="0.10" />
      );

    case 'half_v':
      // 02 Mitad V — Vertical half split
      return <rect x="50" y="-10" width="75" height="120" fill={secondaryColor} />;

    case 'half_h':
      // 03 Mitad H — Horizontal half split
      return <rect x="-20" y="-10" width="140" height="60" fill={secondaryColor} />;

    case 'stripes':
      // 04 Bastones — 5 bold alternating vertical stripes
      return (
        <g fill={secondaryColor}>
          <rect x="17" y="-10" width="13.5" height="120" />
          <rect x="43.25" y="-10" width="13.5" height="120" />
          <rect x="69.5" y="-10" width="13.5" height="120" />
        </g>
      );

    case 'pinstripes':
      // 05 Rayas Finas — Crisp thin pinstripes
      return (
        <g fill={secondaryColor}>
          {[8, 18, 28, 38, 48, 58, 68, 78, 88].map((x) => (
            <rect key={x} x={x} y="-10" width="4" height="120" />
          ))}
        </g>
      );

    case 'hoops':
      // 06 Franjas H — Bold horizontal hoops
      return (
        <g fill={secondaryColor}>
          <rect x="-20" y="18" width="140" height="15" />
          <rect x="-20" y="48" width="140" height="15" />
          <rect x="-20" y="78" width="140" height="15" />
        </g>
      );

    case 'sash':
      // 07 Banda Diag — Top-left to bottom-right sash
      return <polygon points="-10,-14 14,-14 114,86 114,114 86,114 -10,14" fill={secondaryColor} />;

    case 'sash_inv':
      // 08 Banda Inv — Bottom-left to top-right sash (COR)
      return <polygon points="-10,86 86,-14 114,-14 114,14 14,114 -10,114" fill={secondaryColor} />;

    case 'cross':
      // 09 Cruz — Centered heraldic cross
      return (
        <g fill={secondaryColor}>
          <rect x="40" y="-10" width="20" height="120" />
          <rect x="-20" y="40" width="140" height="20" />
        </g>
      );

    case 'nordic_cross':
      // 10 Nórdica — Off-center Scandinavian cross with crisp fimbriation (MAR)
      return (
        <g>
          <rect x="30" y="-10" width="18" height="120" fill="#FFFFFF" opacity="0.88" />
          <rect x="-20" y="41" width="140" height="18" fill="#FFFFFF" opacity="0.88" />
          <rect x="33" y="-10" width="12" height="120" fill={secondaryColor} />
          <rect x="-20" y="44" width="140" height="12" fill={secondaryColor} />
        </g>
      );

    case 'saltire':
      // 11 Aspa X — St. Andrew diagonal X cross
      return (
        <g fill={secondaryColor}>
          <polygon points="-10,-8 10,-8 110,92 110,108 90,108 -10,8" />
          <polygon points="90,-8 110,-8 110,8 10,108 -10,108 -10,92" />
        </g>
      );

    case 'quarters':
      // 12 Cuadrantes — Classic 4-quarter division (EST)
      return (
        <g fill={secondaryColor}>
          <rect x="50" y="-10" width="75" height="60" />
          <rect x="-20" y="50" width="70" height="60" />
        </g>
      );

    case 'checker':
      // 13 Ajedrez — Bold 5x5 checkerboard (NOR)
      return (
        <g fill={secondaryColor}>
          {[0, 1, 2, 3, 4, 5].map((row) =>
            [0, 1, 2, 3, 4, 5].map((col) =>
              (row + col) % 2 === 1 ? (
                <rect
                  key={`${row}_${col}`}
                  x={col * 17.5 - 2}
                  y={row * 17.5 - 2}
                  width="17.5"
                  height="17.5"
                />
              ) : null
            )
          )}
        </g>
      );

    case 'chevron':
      // 14 Chevrón — Bold V chevron (FOR)
      return (
        <polygon
          points="-10,20 50,74 110,20 110,41 50,95 -10,41"
          fill={secondaryColor}
        />
      );

    case 'double_chevron':
      // 15 Doble V — Twin parallel V chevrons
      return (
        <g fill={secondaryColor}>
          <polygon points="-10,12 50,58 110,12 110,26 50,72 -10,26" />
          <polygon points="-10,36 50,82 110,36 110,50 50,96 -10,50" />
        </g>
      );

    case 'center_bar':
      // 16 Barra Central — Broad center vertical pale flanked by fine pinstripes
      return (
        <g fill={secondaryColor}>
          <rect x="27" y="-10" width="4" height="120" />
          <rect x="36" y="-10" width="28" height="120" />
          <rect x="69" y="-10" width="4" height="120" />
        </g>
      );

    case 'thirds_h':
      // 17 Tercios H — Three balanced horizontal bands
      return <rect x="-20" y="34" width="140" height="32" fill={secondaryColor} />;

    case 'rays':
      // 18 Rayos — Sunburst rays radiating from bottom center (REY)
      return (
        <g fill={secondaryColor}>
          <polygon points="50,104 -18,22 2,4" />
          <polygon points="50,104 16,-8 34,-8" />
          <polygon points="50,104 45,-10 55,-10" />
          <polygon points="50,104 66,-8 84,-8" />
          <polygon points="50,104 98,4 118,22" />
          <polygon points="50,104 118,52 118,74" />
          <polygon points="50,104 -18,74 -18,52" />
        </g>
      );

    case 'diamonds':
      // 19 Rombos — Harlequin diamond grid
      return (
        <g fill={secondaryColor}>
          {[-1, 0, 1, 2, 3, 4].map((r) =>
            [-1, 0, 1, 2, 3, 4].map((c) => {
              const cx = c * 24 + (r % 2 === 0 ? 12 : 0);
              const cy = r * 22 + 12;
              return (
                <polygon
                  key={`${r}_${c}`}
                  points={`${cx},${cy - 11} ${cx + 12},${cy} ${cx},${cy + 11} ${cx - 12},${cy}`}
                />
              );
            })
          )}
        </g>
      );

    case 'chief_stripes':
      // 20 Jefe + Rayas — Solid top chief + vertical stripes below (SOL)
      return (
        <g>
          <g fill={secondaryColor}>
            <rect x="17" y="33" width="13.5" height="75" />
            <rect x="43.25" y="33" width="13.5" height="75" />
            <rect x="69.5" y="33" width="13.5" height="75" />
          </g>
          <rect x="-20" y="-10" width="140" height="44" fill={primaryColor} />
          <line x1="-15" y1="34" x2="115" y2="34" stroke={accentHex} strokeWidth="2.6" />
        </g>
      );
  }
}

/**
 * Renders the 5-point star centered at (x, y) with outer radius r.
 */
function StarIcon({
  x,
  y,
  r,
  fill,
  stroke,
}: {
  x: number;
  y: number;
  r: number;
  fill: string;
  stroke: string;
}) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.42;
    pts.push(`${(x + Math.cos(angle) * rad).toFixed(2)},${(y + Math.sin(angle) * rad).toFixed(2)}`);
  }
  return (
    <polygon
      points={pts.join(' ')}
      fill={fill}
      stroke={stroke}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  );
}

/**
 * Renders 1..5 stars in a clean upper arc, automatically lifting above a crown to prevent overlap.
 */
export function renderStarsArc(
  stars: CrestStars,
  crown: CrestCrown,
  topAnchorY: number,
  accentHex: string,
  outlineHex: string
): React.ReactNode {
  if (stars === 0) return null;

  const hasCrown = crown !== 'none';
  // Single star over a crown sits centered directly atop the crown finial (RBB style!)
  if (hasCrown && stars === 1) {
    const starY = crown === 'royal' ? topAnchorY - 30.5 : topAnchorY - 26;
    return <StarIcon x={50} y={starY} r={5.4} fill={accentHex} stroke={outlineHex} />;
  }

  const baseY = hasCrown ? topAnchorY - 29 : topAnchorY - 11.5;
  const spacing = stars <= 3 ? 13.5 : stars === 4 ? 12 : 10.6;
  const r = stars <= 3 ? 5.6 : stars === 4 ? 4.9 : 4.4;
  const mid = (stars - 1) / 2;

  return (
    <g>
      {Array.from({ length: stars }, (_, idx) => {
        const offset = idx - mid;
        const x = 50 + offset * spacing;
        const arcDrop = offset * offset * (stars >= 4 ? 1.55 : 2.1);
        const y = baseY + arcDrop;
        return <StarIcon key={idx} x={x} y={y} r={r} fill={accentHex} stroke={outlineHex} />;
      })}
    </g>
  );
}

/**
 * Renders the 3 selectable crowns anchored cleanly above `topAnchorY`.
 */
export function renderCrown(
  crown: CrestCrown,
  topAnchorY: number,
  accentHex: string,
  outlineHex: string
): React.ReactNode {
  if (crown === 'none') return null;

  const baseY = topAnchorY - 1.5;
  switch (crown) {
    case 'royal':
      // Corona Real (RBB style)
      return (
        <g transform={`translate(50, ${baseY})`}>
          {/* Royal arches */}
          <path
            d="M -18 -2 C -24 -12 -18 -21 -8 -18 C -4 -17 -2 -20 0 -22 C 2 -20 4 -17 8 -18 C 18 -21 24 -12 18 -2 Z"
            fill="none"
            stroke={accentHex}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M -11 -2 C -13 -11 -8 -18 0 -21 C 8 -18 13 -11 11 -2"
            fill="none"
            stroke={accentHex}
            strokeWidth="2.2"
          />
          <line x1="0" y1="-22" x2="0" y2="-2" stroke={accentHex} strokeWidth="2.1" />
          {/* Crown base band */}
          <path
            d="M -19 -2 Q 0 -6 19 -2 L 17 2.5 Q 0 -1 -17 2.5 Z"
            fill={accentHex}
            stroke={outlineHex}
            strokeWidth="0.9"
          />
          {/* Small jewels along band */}
          <circle cx="-9" cy="-1.2" r="1.15" fill={outlineHex} opacity="0.65" />
          <circle cx="0" cy="-2.2" r="1.35" fill={outlineHex} opacity="0.65" />
          <circle cx="9" cy="-1.2" r="1.15" fill={outlineHex} opacity="0.65" />
          {/* Top orb */}
          <circle cx="0" cy="-23.5" r="2.2" fill={accentHex} stroke={outlineHex} strokeWidth="0.7" />
        </g>
      );

    case 'mural':
      // Corona Mural — 3-turret battlements (EST style)
      return (
        <g transform={`translate(50, ${baseY})`}>
          <path
            d="M -21 2 L -23 -15 L -16 -15 L -16 -11 L -12 -11 L -12 -15 L -6 -15 L -6 -11 L -4 -11 L -4 -17 L 4 -17 L 4 -11 L 6 -11 L 6 -15 L 12 -15 L 12 -11 L 16 -11 L 16 -15 L 23 -15 L 21 2 Z"
            fill={accentHex}
            stroke={outlineHex}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Masonry windows / slits */}
          <rect x="-17" y="-8.5" width="4.5" height="4.5" rx="0.6" fill={outlineHex} opacity="0.7" />
          <rect x="-2.2" y="-10" width="4.4" height="5.5" rx="0.6" fill={outlineHex} opacity="0.7" />
          <rect x="12.5" y="-8.5" width="4.5" height="4.5" rx="0.6" fill={outlineHex} opacity="0.7" />
          <line x1="-20.5" y1="-2" x2="20.5" y2="-2" stroke={outlineHex} strokeWidth="1" opacity="0.55" />
        </g>
      );

    case 'modern':
      // Corona Moderna — Sharp geometric 3-point crown (REY style)
      return (
        <g transform={`translate(50, ${baseY})`}>
          <path
            d="M -20 1 L -23 -16 L -10 -7 L 0 -19 L 10 -7 L 23 -16 L 20 1 Z"
            fill={accentHex}
            stroke={outlineHex}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <polygon points="0,-13 4.5,-6 0,-1.5 -4.5,-6" fill={outlineHex} opacity="0.5" />
          <line x1="-19" y1="-2" x2="19" y2="-2" stroke={outlineHex} strokeWidth="1.1" opacity="0.45" />
        </g>
      );
  }
}

/**
 * Renders Laurel Wreath or Heraldic Wings around the shield exterior.
 */
export function renderLaurelFrame(accentHex: string, outlineHex: string, compact = false): React.ReactNode {
  const leafPairs = compact
    ? [
        { x: 10, y: 24, a: -35 },
        { x: 6, y: 37, a: -18 },
        { x: 5, y: 50, a: 0 },
        { x: 8, y: 63, a: 22 },
        { x: 16, y: 75, a: 45 },
        { x: 28, y: 85, a: 68 },
      ]
    : [
        { x: 0, y: 20, a: -36 },
        { x: -4, y: 34, a: -20 },
        { x: -5, y: 49, a: -2 },
        { x: -2, y: 64, a: 18 },
        { x: 6, y: 78, a: 40 },
        { x: 19, y: 90, a: 62 },
        { x: 35, y: 98, a: 78 },
      ];

  const renderHalf = (mirror: boolean) => (
    <g transform={mirror ? 'translate(100, 0) scale(-1, 1)' : undefined}>
      {/* Curved stem */}
      <path
        d={
          compact
            ? 'M 11 22 C 2 45 6 75 44 92'
            : 'M 2 18 C -10 44 -4 80 46 102'
        }
        fill="none"
        stroke={accentHex}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {leafPairs.map((lp, idx) => (
        <g key={idx} transform={`translate(${lp.x}, ${lp.y}) rotate(${lp.a})`}>
          <ellipse
            cx="-4.2"
            cy="-2"
            rx="5.2"
            ry="2.3"
            transform="rotate(-26)"
            fill={accentHex}
            stroke={outlineHex}
            strokeWidth="0.6"
          />
          <ellipse
            cx="4.2"
            cy="1.5"
            rx="5.0"
            ry="2.2"
            transform="rotate(26)"
            fill={accentHex}
            stroke={outlineHex}
            strokeWidth="0.6"
          />
        </g>
      ))}
    </g>
  );

  return (
    <g>
      {renderHalf(false)}
      {renderHalf(true)}
    </g>
  );
}

export function renderWingsFrame(accentHex: string, outlineHex: string): React.ReactNode {
  const renderWing = (mirror: boolean) => (
    <g transform={mirror ? 'translate(100, 0) scale(-1, 1)' : undefined}>
      <path
        d="M 14 34 C 2 30 -10 22 -21 15 C -19 25 -12 32 -4 35 C -11 35 -16 32 -19 29 C -16 38 -8 44 1 45 C -6 46 -11 44 -14 42 C -10 50 -2 55 7 55 C 1 57 -3 56 -6 55 C -2 62 6 66 15 64 Z"
        fill={accentHex}
        stroke={outlineHex}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Feather separation lines */}
      <path
        d="M 11 40 L -11 29 M 11 48 L -7 41 M 12 56 L -1 52"
        stroke={outlineHex}
        strokeWidth="1"
        opacity="0.45"
        strokeLinecap="round"
      />
    </g>
  );

  return (
    <g>
      {renderWing(false)}
      {renderWing(true)}
    </g>
  );
}

/**
 * Renders the 8 clean vector interior emblems centered at (0, 0) in a ~[-16..16] box.
 */
export function renderEmblem(
  emblem: CrestEmblem,
  fill: string,
  outline: string
): React.ReactNode {
  switch (emblem) {
    case 'none':
      return null;

    case 'ball':
      // Classic pentagon soccer ball (SOL style)
      return (
        <g>
          <circle cx="0" cy="0" r="14.5" fill="#F8FAFC" stroke={outline} strokeWidth="2.2" />
          {/* Center pentagon */}
          <polygon points="0,-6 5.7,-1.9 3.5,4.8 -3.5,4.8 -5.7,-1.9" fill={fill} />
          {/* Outer seam lines + edge panels */}
          <path
            d="M 0 -6 L 0 -14 M 5.7 -1.9 L 13.4 -4.5 M 3.5 4.8 L 8.6 11.4 M -3.5 4.8 L -8.6 11.4 M -5.7 -1.9 L -13.4 -4.5"
            stroke={outline}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <polygon points="0,-14.3 -4.2,-12.5 0,-10.2 4.2,-12.5" fill={fill} />
          <polygon points="13.8,-4.6 10.6,-7.8 9.2,-3.2 12.6,0.4" fill={fill} />
          <polygon points="-13.8,-4.6 -10.6,-7.8 -9.2,-3.2 -12.6,0.4" fill={fill} />
          <polygon points="8.6,11.6 11.8,6.8 6.8,7.8 4.4,13.2" fill={fill} />
          <polygon points="-8.6,11.6 -11.8,6.8 -6.8,7.8 -4.4,13.2" fill={fill} />
        </g>
      );

    case 'tower':
      // Heraldic castle tower / rook
      return (
        <g>
          <path
            d="M -10 14 L -10 10 L -8 10 L -7 -7 L -10 -7 L -10 -14 L -5 -14 L -5 -10 L -2.5 -10 L -2.5 -14 L 2.5 -14 L 2.5 -10 L 5 -10 L 5 -14 L 10 -14 L 10 -7 L 7 -7 L 8 10 L 10 10 L 10 14 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.8"
            strokeLinejoin="round"
            paintOrder="stroke"
          />
          {/* Gate arch & slit */}
          <path d="M -3.5 14 L -3.5 7 A 3.5 3.5 0 0 1 3.5 7 L 3.5 14 Z" fill={outline} />
          <rect x="-1.4" y="-3.5" width="2.8" height="5" rx="0.8" fill={outline} />
        </g>
      );

    case 'bolt':
      // Dynamic lightning bolt (FOR style)
      return (
        <polygon
          points="2,-16 -10,2 -1,2 -4,16 10,-3 1,-3"
          fill={fill}
          stroke={outline}
          strokeWidth="2"
          strokeLinejoin="round"
          paintOrder="stroke"
        />
      );

    case 'lion':
      // Bold, unmistakable rampant heraldic lion facing left (with mane, raised paws, S-tail)
      return (
        <g
          fill={fill}
          stroke={outline}
          strokeWidth="2.1"
          strokeLinejoin="round"
          strokeLinecap="round"
          paintOrder="stroke"
        >
          {/* Main rampant lion silhouette */}
          <path d="M -2 -14 C 2 -14.5 5.5 -12.5 5.5 -9 C 5.5 -6.5 4 -5 3 -4 C 5 -2 6 1.5 5.5 5.5 L 9.5 12.5 L 5.5 14 L 2 8.5 L -1 14 L -5.5 14 L -2.5 6 C -4 4 -5 2 -5 0 L -11 2 L -12 -1.5 L -5.5 -4 L -11 -7 L -9.5 -10 L -4.5 -7.5 L -7.5 -10.5 C -7.5 -12.5 -5 -14 -2 -14 Z" />
          {/* Iconic S-curved tufted tail rising behind back */}
          <path
            d="M 5.5 3 C 11 2 13 -3 10.5 -7.5 C 9 -10 10.5 -13 13 -12"
            fill="none"
            stroke={outline}
            strokeWidth="4.4"
          />
          <path
            d="M 5.5 3 C 11 2 13 -3 10.5 -7.5 C 9 -10 10.5 -13 13 -12"
            fill="none"
            stroke={fill}
            strokeWidth="2.3"
          />
          <circle cx="13" cy="-12" r="2.1" strokeWidth="1.4" />
        </g>
      );

    case 'eagle':
      // Bold, unmistakable heraldic spread eagle with feathered wings, hooked beak & fanned tail
      return (
        <g
          fill={fill}
          stroke={outline}
          strokeWidth="2.1"
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          <path d="M -1 -14.5 C 2 -14.5 4 -13 4.5 -11.2 L 7.2 -10.5 L 4.3 -9.2 C 3.5 -8 3.2 -7 3.5 -6 C 7 -7.5 11.5 -10.5 16.5 -12 C 15.8 -8.2 13.2 -5.8 10.2 -4.5 C 12.8 -4.4 15.2 -5 16.8 -6 C 15.5 -2.2 12.5 -0.2 8.8 0.2 C 11.2 0.8 13.2 0.6 14.5 0.2 C 12.5 3.6 9.2 5 5.2 4.4 C 4.4 6.5 4.2 8.2 5.2 10.2 L 8.5 13.5 L 3.8 12.8 L 0 15.5 L -3.8 12.8 L -8.5 13.5 L -5.2 10.2 C -4.2 8.2 -4.4 6.5 -5.2 4.4 C -9.2 5 -12.5 3.6 -14.5 0.2 C -13.2 0.6 -11.2 0.8 -8.8 0.2 C -12.5 -0.2 -15.5 -2.2 -16.8 -6 C -15.2 -5 -12.8 -4.4 -10.2 -4.5 C -13.2 -5.8 -15.8 -8.2 -16.5 -12 C -11.5 -10.5 -7 -7.5 -3.5 -6 C -3.8 -8 -4.2 -10.5 -3.5 -12.5 C -3 -13.8 -2 -14.5 -1 -14.5 Z" />
          {/* Subtle wing/chest separation line */}
          <path
            d="M -3.5 -3.5 L 0 5.5 L 3.5 -3.5"
            fill="none"
            stroke={outline}
            strokeWidth="1.2"
            opacity="0.45"
          />
        </g>
      );

    case 'anchor':
      // Maritime anchor (MAR style)
      return (
        <g
          fill="none"
          stroke={fill}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Dark outer halo for contrast */}
          <g stroke={outline} strokeWidth="5.2" opacity="0.75">
            <circle cx="0" cy="-10.5" r="3" />
            <line x1="0" y1="-7.5" x2="0" y2="12" />
            <line x1="-7" y1="-4" x2="7" y2="-4" />
            <path d="M -11 4 C -10 11 -4 13.5 0 13.5 C 4 13.5 10 11 11 4" />
          </g>
          {/* Crisp foreground anchor */}
          <circle cx="0" cy="-10.5" r="3" strokeWidth="2.4" />
          <line x1="0" y1="-7.5" x2="0" y2="12.5" strokeWidth="2.8" />
          <line x1="-7" y1="-4" x2="7" y2="-4" strokeWidth="2.4" />
          <path d="M -11 4 C -10 11 -4 13.5 0 13.5 C 4 13.5 10 11 11 4" strokeWidth="2.8" />
          <polygon points="-13,4.5 -10.5,1 -8.2,5.5" fill={fill} stroke="none" />
          <polygon points="13,4.5 10.5,1 8.2,5.5" fill={fill} stroke="none" />
        </g>
      );

    case 'flame':
      // Athletic fire flame
      return (
        <g>
          <path
            d="M 1 -15 C 6 -9 12 -4 11 4 C 10.5 11 5.5 15 0 15 C -6 15 -11 10.5 -11 4 C -11 -2 -6 -6 -5 -10 C -3 -7 -2 -5 -1 -4 C -2 -9 -1 -12 1 -15 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.9"
            strokeLinejoin="round"
            paintOrder="stroke"
          />
          <path
            d="M 0 12.5 C 3.5 12.5 5.5 9.5 5 6 C 4.5 3 2 1 0.5 -2 C -1 1 -4.5 3.5 -4.5 7 C -4.5 10.2 -2.5 12.5 0 12.5 Z"
            fill={outline}
            opacity="0.35"
          />
        </g>
      );

    case 'sun':
      // Rising/radiant sun emblem (REY & Sol style)
      return (
        <g>
          <circle cx="0" cy="4" r="7" fill={fill} stroke={outline} strokeWidth="1.8" paintOrder="stroke" />
          {[-72, -45, -18, 18, 45, 72].map((deg) => (
            <polygon
              key={deg}
              points="0,-14.5 -2.2,-7.5 2.2,-7.5"
              transform={`translate(0, 4) rotate(${deg})`}
              fill={fill}
              stroke={outline}
              strokeWidth="1.2"
              paintOrder="stroke"
            />
          ))}
          <polygon
            points="0,-16 -2.4,-8.2 2.4,-8.2"
            transform="translate(0, 4)"
            fill={fill}
            stroke={outline}
            strokeWidth="1.2"
            paintOrder="stroke"
          />
          <line x1="-13" y1="11.5" x2="13" y2="11.5" stroke={fill} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
  }
}
