import React, { useMemo } from 'react';
import type { PlayerTier } from '../types/game';
import { getTierFromOvr } from '../engine/calculations';
import { useTheme } from '../context/ThemeContext';

export { getTierFromOvr };

interface PlayerAvatarProps {
  seed: string;
  tier: PlayerTier;
  primaryColor?: string;
  secondaryColor?: string;
  size?: number;
  className?: string;
  darkFrame?: boolean;
  /** Renders only the player bust + 1px pixel outline on a transparent canvas (no square box/border/sparkles). */
  frameless?: boolean;
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [30, 41, 59];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Shifts a hex color lighter (+percent) or darker (-percent) with subtle warm/cool hue preservation
 * so club kits and headbands have authentic 32-bit shading instead of flat fills.
 */
export function adjustColor(hex: string, percent: number): string {
  const [r, g, b] = parseHex(hex);
  const t = percent / 100;
  if (t >= 0) {
    return toHex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
  }
  const factor = 1 + t;
  // Slightly cool shadows (classic GBA / Stardew pixel art technique)
  return toHex(r * factor * 0.96, g * factor * 0.98, b * factor * 1.04);
}

function blendHex(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/**
 * Generates a rich 32-bit tinted outline color from a neighbor pixel's hex color.
 */
function makeOutlineColor(neighborHex: string): string {
  const darkened = adjustColor(neighborHex, -64);
  return blendHex(darkened, '#1D1B26', 0.45);
}

const SKIN_PALETTES = [
  { base: '#FCE0C5', shade: '#E3B48F', deep: '#BE8763', light: '#FFF2E4', blush: '#F4A698' },
  { base: '#F2C39B', shade: '#D49A6E', deep: '#AC7148', light: '#FCE0C2', blush: '#E5957E' },
  { base: '#DA9B6A', shade: '#B87849', deep: '#8F562F', light: '#EEB78B', blush: '#C97B5C' },
  { base: '#B57647', shade: '#91582F', deep: '#6C3D1D', light: '#CD9265', blush: '#A86245' },
  { base: '#834E2C', shade: '#63381D', deep: '#462411', light: '#9D6744', blush: '#7D442B' },
  { base: '#58351F', shade: '#3F2414', deep: '#29150A', light: '#71492F', blush: '#5C3323' },
];

const HAIR_PALETTES = [
  { base: '#1E1E24', highlight: '#434350', shade: '#0F0F14' }, // 0: Jet black
  { base: '#4A2C1A', highlight: '#764B30', shade: '#2A170D' }, // 1: Dark/medium brown
  { base: '#7B411E', highlight: '#A86236', shade: '#4E250F' }, // 2: Chestnut / light brown
  { base: '#C8922A', highlight: '#F0C454', shade: '#8E6214' }, // 3: Blonde
  { base: '#B54822', highlight: '#DC6F3E', shade: '#7A2A10' }, // 4: Ginger / auburn
  { base: '#526071', highlight: '#8798AC', shade: '#2D3744' }, // 5: Silver / grey (veteran)
  { base: '#2D2735', highlight: '#554B63', shade: '#16121C' }, // 6: Deep espresso
];

/**
 * Deterministic weighted hair-color lookup (sums to 100):
 * - Negro / Castaño oscuro (0 + 6): 18% + 14% = 32%
 * - Castaño medio / claro  (1 + 2): 18% + 15% = 33%
 * - Rubio                  (3):     21%
 * - Pelirrojo / cobrizo    (4):     10%
 * - Gris / canoso          (5):      4%
 */
const WEIGHTED_HAIR_BUCKETS: readonly { maxExclusive: number; paletteIndex: number }[] = [
  { maxExclusive: 18, paletteIndex: 0 }, // 18% Jet black
  { maxExclusive: 32, paletteIndex: 6 }, // 14% Deep espresso
  { maxExclusive: 50, paletteIndex: 1 }, // 18% Medium/dark brown
  { maxExclusive: 65, paletteIndex: 2 }, // 15% Chestnut
  { maxExclusive: 86, paletteIndex: 3 }, // 21% Blonde
  { maxExclusive: 96, paletteIndex: 4 }, // 10% Ginger
  { maxExclusive: 100, paletteIndex: 5 }, //  4% Silver / grey
];

export function pickWeightedHairPaletteIndex(roll0to99: number): number {
  const r = ((roll0to99 % 100) + 100) % 100;
  for (const bucket of WEIGHTED_HAIR_BUCKETS) {
    if (r < bucket.maxExclusive) return bucket.paletteIndex;
  }
  return 0;
}

const EYE_COLORS = ['#1E3A5F', '#4A2F1B', '#1B7A43', '#0D7490', '#5B4033'];

export const TIER_STYLES: Record<
  PlayerTier,
  {
    border: string;
    bg: string;
    cardBg: string;
    rowBg: string;
    badgeText: string;
    ovrBadge: string;
    statBadge: string;
    frameOuter: string;
    frameInner: string;
    frameGlow: string;
    darkFrameOuter: string;
    darkFrameInner: string;
    darkFrameGlow: string;
  }
> = {
  bronze: {
    border: 'border-[#C88A56]/50 dark:border-[#D88A56]/50',
    bg: 'bg-[#FEF3E7] dark:bg-[#B46A3C]/20',
    cardBg: 'tier-card-bronze',
    rowBg: 'tier-row-bronze',
    badgeText: 'tier-text-bronze',
    ovrBadge: 'tier-ovr-bronze',
    statBadge: 'tier-stat-bronze',
    frameOuter: '#8B4513',
    frameInner: '#FCF0E3',
    frameGlow: '#E69F5C',
    darkFrameOuter: '#9A542A',
    darkFrameInner: '#47362A',
    darkFrameGlow: '#E69F5C',
  },
  silver: {
    border: 'border-[#94A3B8]/60 dark:border-[#BED0E0]/45',
    bg: 'bg-[#F1F5F9] dark:bg-[#9CB2C6]/20',
    cardBg: 'tier-card-silver',
    rowBg: 'tier-row-silver',
    badgeText: 'tier-text-silver',
    ovrBadge: 'tier-ovr-silver',
    statBadge: 'tier-stat-silver',
    frameOuter: '#475569',
    frameInner: '#F1F5F9',
    frameGlow: '#CBD5E1',
    darkFrameOuter: '#647C90',
    darkFrameInner: '#364A47',
    darkFrameGlow: '#CBD5E1',
  },
  gold: {
    border: 'border-[#CA8A04]/70 dark:border-[#F5C542]/60',
    bg: 'bg-[#FEF9C3] dark:bg-[#EAB308]/20',
    cardBg: 'tier-card-gold',
    rowBg: 'tier-row-gold',
    badgeText: 'tier-text-gold',
    ovrBadge: 'tier-ovr-gold',
    statBadge: 'tier-stat-gold',
    frameOuter: '#A16207',
    frameInner: '#FEF9DB',
    frameGlow: '#FACC15',
    darkFrameOuter: '#B8860B',
    darkFrameInner: '#49452B',
    darkFrameGlow: '#FDE047',
  },
  diamond: {
    border: 'border-[#0284C7]/70 dark:border-[#60D7FF]/65',
    bg: 'bg-[#E0F2FE] dark:bg-[#38BDF8]/20',
    cardBg: 'tier-card-diamond',
    rowBg: 'tier-row-diamond',
    badgeText: 'tier-text-diamond',
    ovrBadge: 'tier-ovr-diamond',
    statBadge: 'tier-stat-diamond',
    frameOuter: '#0369A1',
    frameInner: '#EBF8FF',
    frameGlow: '#38BDF8',
    darkFrameOuter: '#0E7CA8',
    darkFrameInner: '#2B4C59',
    darkFrameGlow: '#7DD3FC',
  },
};

/**
 * Single source of truth for OVR badge styling using canonical tier thresholds:
 * Bronze (0-59) | Silver (60-75) | Gold (76-90) | Diamond (91-99)
 */
export function getOvrBadgeClass(ovr: number): string {
  return TIER_STYLES[getTierFromOvr(ovr)].ovrBadge;
}

/**
 * Highlights individual stat pills using the exact same canonical tier thresholds:
 * Bronze (0-59): neutral | Silver (60-75): silver | Gold (76-90): gold | Diamond (91-99): diamond
 */
export function getStatBadgeClass(value: number): string {
  return TIER_STYLES[getTierFromOvr(value)].statBadge;
}

// ============================================================================
// 32-BIT LAYERED PIXEL-ART COMPOSITION ENGINE (32×32 buffer + auto-outline + RLE)
// ============================================================================

const GRID = 32;
const INNER_MIN = 2;
const INNER_MAX = 29;

type GridBuffer = (string | null)[][];

function createBuffer(): GridBuffer {
  return Array.from({ length: GRID }, () => Array<string | null>(GRID).fill(null));
}

/**
 * Paints an ASCII pixel template onto the 32x32 buffer at (offsetX, offsetY).
 * '.' or ' ' are transparent. Only writes inside the inner portrait viewport [2..29].
 */
function stampLayer(
  buf: GridBuffer,
  rows: string[],
  offsetX: number,
  offsetY: number,
  tokenMap: Record<string, string>
): void {
  for (let r = 0; r < rows.length; r++) {
    const y = offsetY + r;
    if (y < INNER_MIN || y > INNER_MAX) continue;
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.' || ch === ' ') continue;
      const x = offsetX + c;
      if (x < INNER_MIN || x > INNER_MAX) continue;
      const color = tokenMap[ch];
      if (color) {
        buf[y][x] = color;
      }
    }
  }
}

// --- LAYER TEMPLATES (Semantic Tokens) ---
// Skin: h=highlight, S=base, s=shade, d=deep, B=blush
// Hair: l=highlight, H=base, k=shade
// Kit:  R=primary highlight, P=primary, p=primary shade, T=secondary highlight, Q=secondary, q=secondary shade
// Face: W=white, E=iris, K=pupil/dark lash, M=mouth dark, m=mouth soft

const BODY_PATTERNS: string[][] = [
  // Pattern 0: Classic vertical stripes with curved shoulders & crisp V-collar (20 chars, x=6..25, center 9|10)
  [
    '......QQssssQQ......', // y=23
    '....PPQQSSSSQQPP....', // y=24
    '..pPPPQQPssPQQPPPp..', // y=25
    '.pRPPPQQPPPPQQPPPRp.', // y=26
    '.pPPPQqPPQQPPqQPPPp.', // y=27
    '.pPPPQqPPQQPPqQPPPp.', // y=28
    '.pPPpqqpPQQPpqppPPp.', // y=29
  ],
  // Pattern 1: Diagonal sash across chest
  [
    '......QQssssQQ......', // y=23
    '....QQQQSSSSPPPP....', // y=24
    '..pPQQQPPssPPPPPPp..', // y=25
    '.pRPPQQQPPPPPPPPPRp.', // y=26
    '.pPPPPQQqPPPPPPPPPp.', // y=27
    '.pPPPPPQQqPPPPPPPPp.', // y=28
    '.pPPppPPqqpPPppPPPp.', // y=29
  ],
  // Pattern 2: Horizontal chest band + club badge accent
  [
    '......QQssssQQ......', // y=23
    '....PPPPSSSSPPPP....', // y=24
    '..pRPPPPPssPPPPPPRp.', // y=25
    '.pPPPPPPPPPPQPPPPPp.', // y=26
    '.pQQQQQQQQQQQQQQQQp.', // y=27
    '.pqQQQQQQQQQQQQQQqp.', // y=28
    '.pPPppPPPPPPPPppPPp.', // y=29
  ],
];

// Sculpted head + ears + neck (16 chars, placed at x=8, y=8 -> x=8..23, center 7|8)
const HEAD_LAYER: string[] = [
  '....hhSSSSSS....', // y=8  (x=12..19)
  '...hhSSSSSSSS...', // y=9  (x=11..20)
  '..hSSSSSSSSSSs..', // y=10 (x=10..21)
  '..hSSSSSSSSSSs..', // y=11
  '..SSSSSSSSSSSs..', // y=12
  '.SSSSSSSSSSSSsS.', // y=13 (ears at x=9 & x=22)
  '.sSSSSShSSSSsss.', // y=14 (ear inner shade + nose bridge h)
  '.sSSSSShsSSSSss.', // y=15 (ear inner shade + nose bridge)
  '.dSBSSSddSSBSsd.', // y=16 (cheeks blush B + nose tip dd)
  '..sSSSSSSSSSSs..', // y=17
  '...sSSSSSSSSs...', // y=18 (sculpted jawline)
  '....sSSSSSSs....', // y=19
  '.....dssssd.....', // y=20 (chin)
  '.....dddddd.....', // y=21 (neck cast shadow)
  '.....dSSSSs.....', // y=22 (neck)
  '......SSSS......', // y=23 (throat meeting collar)
];

// Expressive 3x2 eyes + eyebrows (placed at x=11, y=12 -> covers x=11..20, y=12..14)
const EYES_LAYER: string[] = [
  'kkk....kkk', // y=12 eyebrows
  'WKK....KKW', // y=13 upper sclera + dark pupil/lash
  'WEE....EEW', // y=14 lower sclera + colored iris
];

// Subtle brow/eye variation for serious focus expression
const EYES_SERIOUS_LAYER: string[] = [
  'kkk....kkk', // y=12
  'WKK....KKW', // y=13
  'WEE....EEW', // y=14
];

// 4 facial expressions (placed at x=13, y=17 -> covers x=13..18, y=17..19)
const EXPRESSION_LAYERS: string[][] = [
  // 0: Confident warm smile
  [
    'm....m', // y=17
    '.MMMM.', // y=18
    '..ss..', // y=19
  ],
  // 1: Serious focus
  [
    '......', // y=17
    'MMMMMM', // y=18
    '.ssss.', // y=19
  ],
  // 2: Wide beaming grin (bright teeth token Z)
  [
    '......', // y=17
    'MZZZZM', // y=18
    '.MMMM.', // y=19
  ],
  // 3: Confident smirk
  [
    '.....M', // y=17
    '.MMMM.', // y=18
    '..ss..', // y=19
  ],
];

// Facial hair layers (placed at x=10, y=15 -> covers x=10..21, y=15..20)
// Drawn BEFORE expression so mouth/teeth always remain crisp and legible.
const BEARD_GOATEE_LAYER: string[] = [
  '............', // y=15
  '............', // y=16
  '...kHHHHk...', // y=17 mustache
  '...H....H...', // y=18 mouth opening
  '...kHllHk...', // y=19 chin tuft
  '....kHHk....', // y=20
];

const BEARD_FULL_LAYER: string[] = [
  'k..........k', // y=15 sideburn tips
  'H..........H', // y=16
  'Hk.kHHHHk.kH', // y=17 cheeks + mustache
  '.HHk....kHH.', // y=18 jaw beard with mouth opening
  '..kHHllHHk..', // y=19 full chin beard
  '...kkHHkk...', // y=20
];

// 7 volumetric 32-bit hairstyles (18 chars placed at x=7, y=3 -> x=7..24, center 8|9 = x=15|16)
// Head sits at indices 3..14 (x=10..21); ears at indices 2 & 15 (x=9 & 22).
// Strictly clear of eyes (y=13..14, indices 4..6 & 11..13) and eyebrows (y=12)!
const HAIRSTYLES: { back?: string[]; front: string[] }[] = [
  // 0: Textured messy short / tousled fade (Elias Cano vibe)
  {
    front: [
      '..................', // y=3
      '.....kHHllHHk.....', // y=4  (indices 5..12)
      '...kHHllHHHHHHk...', // y=5  (indices 3..14)
      '..kHHlHHHHHHlHHk..', // y=6  (indices 2..15)
      '..HHHlHHHHHHlHHH..', // y=7
      '..kHHHHkHHkHHHHk..', // y=8
      '..kHkHH.kk.HHkHk..', // y=9  textured tousled bangs
      '..kH.k..ss..k.Hk..', // y=10 wispy tips + subtle shadow
      '..k............k..', // y=11 clean symmetrical temples
      '..k............k..', // y=12 sideburn tips above ears
    ],
  },
  // 1: Curly high-top / afro volume (Gabi Castro / Raúl Sanz vibe)
  {
    front: [
      '....kH.HllH.Hk....', // y=3  textured curl peaks
      '...kHHlHHHHlHHk...', // y=4
      '..kHlHHkHHkHHlHk..', // y=5
      '..HHkHHlHHlHHkHH..', // y=6
      '..kHHlHHHHHHlHHk..', // y=7
      '..kHHkHHHHHHkHHk..', // y=8
      '...kHkHHHHHHkHk...', // y=9  curly hairline
      '...k..ssssss..k...', // y=10 forehead shadow under curls
      '...k..........k...', // y=11 tapered temple
    ],
  },
  // 2: Dynamic spiky fauxhawk / quiff
  {
    front: [
      '.......lHlk.......', // y=3  central crest
      '......klHHlk......', // y=4
      '....kHHllHHHk.....', // y=5
      '...kHHlHHHHlHHk...', // y=6
      '...kHHHHHHHHHHk...', // y=7
      '..k.kHHkHHkHHk.k..', // y=8  faded sides
      '..k..kH.kk.Hk..k..', // y=9
      '..k............k..', // y=10
      '..k............k..', // y=11
    ],
  },
  // 3: Classic medium parted / side-swept fringe (Pol Moretti / Unai Torres vibe)
  {
    front: [
      '..................', // y=3
      '....kHHHHHHHHk....', // y=4
      '...kHHllHHHHHHk...', // y=5
      '..kHHlHHHHHHlHHk..', // y=6
      '..HHHlHHHHHHlHHH..', // y=7
      '..kHHHHkHHkHHHHk..', // y=8
      '..kHHHk.HH.kHHHk..', // y=9  parted bangs with depth
      '..kHH.k.kH.k.HHk..', // y=10 framing locks
      '..kH..s....s..Hk..', // y=11 subtle bangs shadow
      '..k............k..', // y=12
    ],
  },
  // 4: Athletic Headband in dynamic club colors (Unai Castro vibe)
  {
    front: [
      '..................', // y=3
      '....kHHllHHHHk....', // y=4  hair puff above band
      '...kHHlHHHHlHHk...', // y=5
      '..kHHHHHHHHHHHHk..', // y=6
      '..kHHkHHHHHHkHHk..', // y=7
      '..pPRPPPQQPPPRPp..', // y=8  centered club headband (top)
      '..pPPpppqqpppPPp..', // y=9  centered club headband (shaded bottom)
      '...ssssssssssss...', // y=10 cast shadow under headband
      '...k..........k...', // y=11 short sideburns
    ],
  },
  // 5: Close buzz / clean athletic crop (Nabil Cano / Koke Ibarra vibe)
  {
    front: [
      '..................', // y=3
      '..................', // y=4
      '.....kHHHHHHk.....', // y=5
      '...kHHllHHHHHHk...', // y=6
      '..kHHlHHHHHHHHHk..', // y=7
      '..kHHHHHHHHHHHHk..', // y=8
      '..kHkkHHHHHHkkHk..', // y=9  crisp symmetrical buzz hairline
      '...k..........k...', // y=10
      '...k..........k...', // y=11
    ],
  },
  // 6: Long flowing hair (back locks behind head/neck + parted crown front)
  {
    back: [
      '..................', // y=3
      '..................', // y=4
      '..................', // y=5
      '..................', // y=6
      '..................', // y=7
      '.kH............Hk.', // y=8  indices 1..2 & 15..16
      '.kH............Hk.', // y=9
      '.kH............Hk.', // y=10
      '.kH............Hk.', // y=11
      '.kH............Hk.', // y=12
      '.kHH..........HHk.', // y=13
      '.kHl..........lHk.', // y=14
      '.kHH..........HHk.', // y=15
      '.kHk..........kHk.', // y=16
      '.kHH..........HHk.', // y=17
      '..kH..........Hk..', // y=18
      '..kHH........HHk..', // y=19
      '..kHk........kHk..', // y=20
      '...kH........Hk...', // y=21
      '...kk........kk...', // y=22
    ],
    front: [
      '..................', // y=3
      '....kHHHHHHHHk....', // y=4
      '...kHHllHHHHHHk...', // y=5
      '..kHHlHHHHHHlHHk..', // y=6
      '.kHHHlHHHHHHlHHHk.', // y=7
      '.kHHHHHkHHkHHHHHk.', // y=8
      '.kHHHk..kk..kHHHk.', // y=9  clean center part
      '.kHH..........HHk.', // y=10
      '.kH............Hk.', // y=11
      '.kH............Hk.', // y=12
    ],
  },
];

export interface RleRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
}

/**
 * Composes the full 32x32 pixel buffer (background + rounded 32-bit tier frame +
 * layered character + 1px auto-outline) and returns both the raw grid (for testing)
 * and RLE-compressed horizontal rects for minimal SVG DOM nodes.
 */
export function buildPlayerAvatarRenderData(
  seed: string,
  tier: PlayerTier,
  primaryColor = '#15803D',
  secondaryColor = '#F8FAFC',
  isDark = false,
  frameless = false
): { rects: RleRect[]; grid: (string | null)[][] } {
  const safeSeed = seed || 'default';
  const h = hashSeed(safeSeed);
  const h2 = hashSeed(`${safeSeed}_v16`);

  const skinIdx = h % SKIN_PALETTES.length;
  const skin = SKIN_PALETTES[skinIdx];
  const hairIdx = pickWeightedHairPaletteIndex((h >>> 3) % 100);
  const hair = HAIR_PALETTES[hairIdx];
  const eyeColor = EYE_COLORS[(h2 >>> 2) % EYE_COLORS.length];
  const hairStyleIdx = (h >>> 6) % HAIRSTYLES.length;
  const expressionIdx = (h >>> 10) % EXPRESSION_LAYERS.length;
  const facialHairRoll = (h2 >>> 5) % 5; // 0-2: clean, 3: goatee, 4: full beard
  const kitPatternIdx = (h2 >>> 8) % BODY_PATTERNS.length;
  const tierTheme = TIER_STYLES[tier] ?? TIER_STYLES.bronze;

  // Tempered eye sclera: softer on darker skin tones so eyes integrate naturally
  const scleraColor = skinIdx >= 4 ? '#D3D8E0' : '#E5E8EE';

  const tokenMap: Record<string, string> = {
    // Skin
    h: skin.light,
    S: skin.base,
    s: skin.shade,
    d: skin.deep,
    B: skin.blush,
    // Hair
    l: hair.highlight,
    H: hair.base,
    k: hair.shade,
    // Club kit (auto-shaded via adjustColor)
    R: adjustColor(primaryColor, 20),
    P: primaryColor,
    p: adjustColor(primaryColor, -28),
    T: adjustColor(secondaryColor, 18),
    Q: secondaryColor,
    q: adjustColor(secondaryColor, -24),
    // Eyes & Mouth
    W: scleraColor,
    Z: '#F8FAFC',
    E: eyeColor,
    K: '#181622',
    M: blendHex(skin.deep, '#5E2320', 0.62),
    m: blendHex(skin.shade, '#7C352E', 0.48),
  };

  // 1. Compose character layers into isolated 32x32 buffer (clipped inside [2..29])
  const charBuf = createBuffer();
  const chosenHair = HAIRSTYLES[hairStyleIdx];

  // Back hair layer (for long hair cascading behind shoulders/ears)
  if (chosenHair.back) {
    stampLayer(charBuf, chosenHair.back, 7, 3, tokenMap);
  }

  // Body & Club Jersey
  stampLayer(charBuf, BODY_PATTERNS[kitPatternIdx], 6, 23, tokenMap);

  // Sculpted Head, Ears & Neck
  stampLayer(charBuf, HEAD_LAYER, 8, 8, tokenMap);

  // Facial hair (before mouth so smile/grin pops clearly)
  if (facialHairRoll === 3) {
    stampLayer(charBuf, BEARD_GOATEE_LAYER, 10, 15, tokenMap);
  } else if (facialHairRoll === 4) {
    stampLayer(charBuf, BEARD_FULL_LAYER, 10, 15, tokenMap);
  }

  // Eyes & Eyebrows
  stampLayer(
    charBuf,
    expressionIdx === 1 ? EYES_SERIOUS_LAYER : EYES_LAYER,
    11,
    12,
    tokenMap
  );

  // Mouth / Expression
  stampLayer(charBuf, EXPRESSION_LAYERS[expressionIdx], 13, 17, tokenMap);

  // Front Hair / Headband (always clear of eyes!)
  stampLayer(charBuf, chosenHair.front, 7, 3, tokenMap);

  // 2. Automatic 1px 32-bit dark outline pass (orthogonal neighbors inside [2..29])
  const outlinedBuf = createBuffer();
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;

  for (let y = INNER_MIN; y <= INNER_MAX; y++) {
    for (let x = INNER_MIN; x <= INNER_MAX; x++) {
      const px = charBuf[y][x];
      if (px) {
        outlinedBuf[y][x] = px;
      } else {
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (
            nx >= INNER_MIN &&
            nx <= INNER_MAX &&
            ny >= INNER_MIN &&
            ny <= INNER_MAX &&
            charBuf[ny][nx]
          ) {
            outlinedBuf[y][x] = makeOutlineColor(charBuf[ny][nx]!);
            break;
          }
        }
      }
    }
  }

  // Frameless mode: return ONLY the character bust + 1px auto-outline (including a crisp bottom edge at y=30)
  if (frameless) {
    const bustBuf = createBuffer();
    const bustRects: RleRect[] = [];
    for (let y = INNER_MIN; y <= INNER_MAX; y++) {
      let x = INNER_MIN;
      while (x <= INNER_MAX) {
        const fill = outlinedBuf[y][x];
        if (!fill) {
          x++;
          continue;
        }
        bustBuf[y][x] = fill;
        let w = 1;
        while (x + w <= INNER_MAX && outlinedBuf[y][x + w] === fill) {
          bustBuf[y][x + w] = fill;
          w++;
        }
        bustRects.push({ x, y, w, h: 1, fill });
        x += w;
      }
    }
    // Crisp 1px dark outline right beneath the bottom row of the jersey (y=30)
    const bottomY = INNER_MAX + 1;
    let bx = INNER_MIN;
    while (bx <= INNER_MAX) {
      const above = charBuf[INNER_MAX][bx];
      if (!above) {
        bx++;
        continue;
      }
      const fill = makeOutlineColor(above);
      bustBuf[bottomY][bx] = fill;
      let w = 1;
      while (
        bx + w <= INNER_MAX &&
        charBuf[INNER_MAX][bx + w] &&
        makeOutlineColor(charBuf[INNER_MAX][bx + w]!) === fill
      ) {
        bustBuf[bottomY][bx + w] = fill;
        w++;
      }
      bustRects.push({ x: bx, y: bottomY, w, h: 1, fill });
      bx += w;
    }
    return { rects: bustRects, grid: bustBuf };
  }

  // 3. Final composite buffer: 32-bit beveled rounded tier frame + soft interior backdrop + character
  const finalBuf = createBuffer();
  const frameOuter = isDark ? tierTheme.darkFrameOuter : tierTheme.frameOuter;
  const frameGlow = isDark ? tierTheme.darkFrameGlow : tierTheme.frameGlow;
  const frameInner = isDark ? tierTheme.darkFrameInner : tierTheme.frameInner;

  const frameBevelLight = adjustColor(frameGlow, isDark ? 18 : 28);
  const frameBevelMid = frameGlow;
  const frameBevelDark = adjustColor(frameOuter, isDark ? -12 : 18);
  // In dark mode, keep an illuminated mid-tone stadium-emerald/tier backdrop so dark hair & 1px outlines pop crisply
  const bgTop = isDark ? adjustColor(frameInner, 18) : adjustColor(frameInner, 40);
  const bgMid = isDark ? adjustColor(frameInner, 6) : frameInner;
  const bgBot = isDark ? adjustColor(frameInner, -14) : adjustColor(frameInner, -6);

  const isOuterCorner = (x: number, y: number) =>
    (x === 0 || x === 31) && (y === 0 || y === 31);
  const isInnerCorner = (x: number, y: number) =>
    (x === 1 || x === 30) && (y === 1 || y === 30);

  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (isOuterCorner(x, y)) {
        // Transparent 1px outer pixel corner for crisp GBA rounded frame feel
        finalBuf[y][x] = null;
        continue;
      }

      // Outer 1px rim (plus inner corner notch)
      if (x === 0 || x === 31 || y === 0 || y === 31 || isInnerCorner(x, y)) {
        finalBuf[y][x] = frameOuter;
        continue;
      }

      // Inner 1px metallic bevel border (x=1, x=30, y=1, y=30)
      if (x === 1 || y === 1) {
        finalBuf[y][x] = x + y < 12 ? frameBevelLight : frameBevelMid;
        continue;
      }
      if (x === 30 || y === 30) {
        finalBuf[y][x] = frameBevelDark;
        continue;
      }

      // Interior pixel: character + outline if present, else clean soft tiered backdrop
      const charPixel = outlinedBuf[y][x];
      if (charPixel) {
        finalBuf[y][x] = charPixel;
      } else {
        // Subtle 3-band backdrop gradient + delicate sparkle for Gold/Diamond
        if (y < 10) {
          finalBuf[y][x] = bgTop;
        } else if (y < 21) {
          finalBuf[y][x] = bgMid;
        } else {
          finalBuf[y][x] = bgBot;
        }
      }
    }
  }

  // Subtle corner glint pixels for Gold & Diamond frames (only on empty backdrop pixels)
  if (tier === 'gold' || tier === 'diamond') {
    const sparkleCoords: [number, number][] = [
      [3, 3],
      [4, 3],
      [3, 4],
      [28, 4],
    ];
    for (const [sx, sy] of sparkleCoords) {
      if (!outlinedBuf[sy][sx]) {
        finalBuf[sy][sx] = '#FFFFFF';
      }
    }
  }

  // 4. Optimized DOM output: backdrop bands + frame rails + RLE horizontal character/outline rects
  const rects: RleRect[] = [
    // Soft 3-band interior backdrop (3 single rects instead of 28 per-row splits!)
    { x: 2, y: 2, w: 28, h: 8, fill: bgTop },
    { x: 2, y: 10, w: 28, h: 11, fill: bgMid },
    { x: 2, y: 21, w: 28, h: 9, fill: bgBot },
    // Rounded 32-bit metallic tier frame (minimal edge rects)
    { x: 1, y: 0, w: 30, h: 1, fill: frameOuter },
    { x: 1, y: 31, w: 30, h: 1, fill: frameOuter },
    { x: 0, y: 1, w: 1, h: 30, fill: frameOuter },
    { x: 31, y: 1, w: 1, h: 30, fill: frameOuter },
    { x: 2, y: 1, w: 9, h: 1, fill: frameBevelLight },
    { x: 11, y: 1, w: 19, h: 1, fill: frameBevelMid },
    { x: 1, y: 2, w: 1, h: 9, fill: frameBevelLight },
    { x: 1, y: 11, w: 1, h: 19, fill: frameBevelMid },
    { x: 2, y: 30, w: 28, h: 1, fill: frameBevelDark },
    { x: 30, y: 2, w: 1, h: 28, fill: frameBevelDark },
    // Inner pixel corner notches
    { x: 1, y: 1, w: 1, h: 1, fill: frameOuter },
    { x: 30, y: 1, w: 1, h: 1, fill: frameOuter },
    { x: 1, y: 30, w: 1, h: 1, fill: frameOuter },
    { x: 30, y: 30, w: 1, h: 1, fill: frameOuter },
  ];

  // Sparkle glints for Gold & Diamond
  if (tier === 'gold' || tier === 'diamond') {
    if (!outlinedBuf[3][3] && !outlinedBuf[3][4]) {
      rects.push({ x: 3, y: 3, w: 2, h: 1, fill: '#FFFFFF' });
    }
    if (!outlinedBuf[4][3]) {
      rects.push({ x: 3, y: 4, w: 1, h: 1, fill: '#FFFFFF' });
    }
    if (!outlinedBuf[4][28]) {
      rects.push({ x: 28, y: 4, w: 1, h: 1, fill: '#FFFFFF' });
    }
  }

  // Horizontal Run-Length Encoding (RLE) over character + 1px auto-outline pixels ONLY
  for (let y = INNER_MIN; y <= INNER_MAX; y++) {
    let x = INNER_MIN;
    while (x <= INNER_MAX) {
      const fill = outlinedBuf[y][x];
      if (!fill) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w <= INNER_MAX && outlinedBuf[y][x + w] === fill) {
        w++;
      }
      rects.push({ x, y, w, h: 1, fill });
      x += w;
    }
  }

  return { rects, grid: finalBuf };
}

/**
 * 32-bit (GBA / Stardew Valley style) procedural SVG portrait engine:
 * Layered 32x32 pixel buffer, semantic shading tokens, dynamic club kit shading,
 * automatic 1px tinted outline, beveled tier frame, and horizontal RLE DOM optimization.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  seed,
  tier,
  primaryColor = '#15803D',
  secondaryColor = '#F8FAFC',
  size = 48,
  className = '',
  darkFrame,
  frameless = false,
}) => {
  const { isDark } = useTheme();
  const useDarkBackdrop = darkFrame ?? isDark;

  const rects = useMemo(
    () =>
      buildPlayerAvatarRenderData(
        seed,
        tier,
        primaryColor,
        secondaryColor,
        useDarkBackdrop,
        frameless
      ).rects,
    [seed, tier, primaryColor, secondaryColor, useDarkBackdrop, frameless]
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox={frameless ? '2 2 28 29' : '0 0 32 32'}
      className={`pixel-crisp shrink-0 ${className}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects.map((r, idx) => (
        <rect key={idx} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
      ))}
    </svg>
  );
};
