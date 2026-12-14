import type { Club } from '../types/game';

/**
 * ============================================================================
 * GOLCLUB — 2.5D PIXEL-ART MATCH SPRITE PALETTE & HSL RECOLOR CACHE
 * ============================================================================
 * - Loads the 2.5D stadium, reactive goals, and 12 base character/ball sprites.
 * - Pre-renders HSL-recolored offscreen <canvas> variants ONCE per match:
 *   - Home & Away outfield kits (Magenta -> primaryColor, Cyan -> secondaryColor)
 *     with 4 deterministic skin/hair variants mapped from `player.avatarSeed`.
 *   - Anti-clash kit resolver (auto-flips Away to secondary or curated alt kit
 *     when too close to Home primary or grass green).
 *   - High-contrast Goalkeeper kits (preserving 100% opaque white gloves).
 *   - Live Referee sprites (`idle`, `run_a`, `run_mid`, `run_b`) in black/yellow
 *     kit matching `ref_card`, plus a cached red-card variant (`#EF4444`).
 */

export type MatchSpriteKey =
  | 'idle'
  | 'run_a'
  | 'run_mid'
  | 'run_b'
  | 'kick'
  | 'tackle_fall'
  | 'celebrate'
  | 'gk_idle'
  | 'gk_dive'
  | 'gk_catch'
  | 'ref_card'
  | 'ball';

export const MATCH_STADIUM_URL = '/match/stadium-25d.webp';
export const MATCH_GOAL_IDLE_URL = '/match/goal-idle.webp';
export const MATCH_GOAL_SCORED_URL = '/match/goal-scored.webp';

export const MATCH_SPRITE_URLS: Readonly<Record<MatchSpriteKey, string>> = {
  idle: '/match/sprites/idle.webp',
  run_a: '/match/sprites/run_a.webp',
  run_mid: '/match/sprites/run_mid.webp',
  run_b: '/match/sprites/run_b.webp',
  kick: '/match/sprites/kick.webp',
  tackle_fall: '/match/sprites/tackle_fall.webp',
  celebrate: '/match/sprites/celebrate.webp',
  gk_idle: '/match/sprites/gk_idle.webp',
  gk_dive: '/match/sprites/gk_dive.webp',
  gk_catch: '/match/sprites/gk_catch.webp',
  ref_card: '/match/sprites/ref_card.webp',
  ball: '/match/sprites/ball.webp',
};

export interface TeamKitColors {
  primary: string;
  secondary: string;
  gkPrimary: string;
  gkSecondary: string;
  usedAltKit: boolean;
}

export interface MatchKitPalette {
  home: TeamKitColors;
  away: TeamKitColors;
}

export interface RawMatchAssets {
  stadium: HTMLImageElement;
  goalIdle: HTMLImageElement;
  goalScored: HTMLImageElement;
  sprites: Record<MatchSpriteKey, HTMLImageElement>;
}

export type OutfieldSpriteKey =
  | 'idle'
  | 'run_a'
  | 'run_mid'
  | 'run_b'
  | 'kick'
  | 'tackle_fall'
  | 'celebrate';

export type GkSpriteKey = 'gk_idle' | 'gk_dive' | 'gk_catch';
export type RefRunSpriteKey = 'idle' | 'run_a' | 'run_mid' | 'run_b';

export interface MatchSpriteBank {
  kits: MatchKitPalette;
  stadium: HTMLImageElement;
  goalIdle: HTMLImageElement;
  goalScored: HTMLImageElement;
  ball: HTMLImageElement;
  homeOutfield: Record<0 | 1 | 2 | 3, Record<OutfieldSpriteKey, HTMLCanvasElement>>;
  awayOutfield: Record<0 | 1 | 2 | 3, Record<OutfieldSpriteKey, HTMLCanvasElement>>;
  homeGk: Record<GkSpriteKey, HTMLCanvasElement>;
  awayGk: Record<GkSpriteKey, HTMLCanvasElement>;
  refRun: Record<RefRunSpriteKey, HTMLCanvasElement>;
  refYellowCard: HTMLImageElement;
  refRedCard: HTMLCanvasElement;
}

const OUTFIELD_KEYS: readonly OutfieldSpriteKey[] = [
  'idle',
  'run_a',
  'run_mid',
  'run_b',
  'kick',
  'tackle_fall',
  'celebrate',
];

const GK_KEYS: readonly GkSpriteKey[] = ['gk_idle', 'gk_dive', 'gk_catch'];
const REF_RUN_KEYS: readonly RefRunSpriteKey[] = ['idle', 'run_a', 'run_mid', 'run_b'];

const GRASS_GREEN = '#25703C';

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [30, 41, 59];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbColorDistance(aHex: string, bHex: string): number {
  const [r1, g1, b1] = parseHexRgb(aHex);
  const [r2, g2, b2] = parseHexRgb(bHex);
  // Weighted perceptual RGB distance
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db
  );
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return [h, s, l];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = (((h % 360) + 360) % 360) / 360;
  if (s <= 0) {
    const v = Math.round(Math.max(0, Math.min(1, l)) * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hn + 1 / 3) * 255),
    Math.round(hue2rgb(hn) * 255),
    Math.round(hue2rgb(hn - 1 / 3) * 255),
  ];
}

/**
 * Resolves Home, Away and both Goalkeeper kits with strict anti-clash rules:
 * - If Away primary is too close to Home primary or blends into pitch grass,
 *   flips Away to its secondary color or selects a clean high-contrast alt kit.
 * - Assigns vivid Goalkeeper kits contrasting against both outfield kits.
 */
export function resolveMatchKitPalette(
  homeClub: Pick<Club, 'primaryColor' | 'secondaryColor'>,
  awayClub: Pick<Club, 'primaryColor' | 'secondaryColor'>
): MatchKitPalette {
  const homePrimary = homeClub.primaryColor || '#15803D';
  const homeSecondary = homeClub.secondaryColor || '#F8FAFC';

  let awayPrimary = awayClub.primaryColor || '#DC2626';
  let awaySecondary = awayClub.secondaryColor || '#1E293B';
  let usedAltKit = false;

  const clashesWithHome = rgbColorDistance(homePrimary, awayPrimary) < 165;
  const blendsWithGrass = rgbColorDistance(awayPrimary, GRASS_GREEN) < 115;

  if (clashesWithHome || blendsWithGrass) {
    usedAltKit = true;
    // Try flipping away's own secondary -> primary first
    if (
      rgbColorDistance(homePrimary, awaySecondary) >= 175 &&
      rgbColorDistance(awaySecondary, GRASS_GREEN) >= 120
    ) {
      const oldPrim = awayPrimary;
      awayPrimary = awaySecondary;
      awaySecondary =
        rgbColorDistance(awayPrimary, oldPrim) >= 110 ? oldPrim : '#1E293B';
    } else {
      const fallbackKits: [string, string][] = [
        ['#F8FAFC', '#1E3A8A'],
        ['#DC2626', '#111827'],
        ['#2563EB', '#F8FAFC'],
        ['#FACC15', '#14201A'],
        ['#7C3AED', '#F8FAFC'],
      ];
      const chosen =
        fallbackKits.find(
          ([p]) =>
            rgbColorDistance(homePrimary, p) >= 185 &&
            rgbColorDistance(p, GRASS_GREEN) >= 125
        ) ?? fallbackKits[0];
      awayPrimary = chosen[0];
      awaySecondary = chosen[1];
    }
  }

  // Distinct vivid goalkeeper kits contrasting against Home, Away, Grass, and each other
  const gkCandidates: [string, string][] = [
    ['#FACC15', '#1E293B'], // Neon yellow / slate
    ['#F97316', '#111827'], // Bright orange / black
    ['#38BDF8', '#0F172A'], // Electric cyan / navy
    ['#EC4899', '#1F2937'], // Hot pink / charcoal
    ['#A855F7', '#111827'], // Vivid purple / black
  ];

  const pickGk = (avoid: string[]): [string, string] => {
    let best = gkCandidates[0];
    let bestMinDist = -1;
    for (const cand of gkCandidates) {
      const minDist = Math.min(...avoid.map((c) => rgbColorDistance(cand[0], c)));
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        best = cand;
      }
    }
    return best;
  };

  const [homeGkPrimary, homeGkSecondary] = pickGk([homePrimary, awayPrimary, GRASS_GREEN]);
  const [awayGkPrimary, awayGkSecondary] = pickGk([
    homePrimary,
    awayPrimary,
    GRASS_GREEN,
    homeGkPrimary,
  ]);

  return {
    home: {
      primary: homePrimary,
      secondary: homeSecondary,
      gkPrimary: homeGkPrimary,
      gkSecondary: homeGkSecondary,
      usedAltKit: false,
    },
    away: {
      primary: awayPrimary,
      secondary: awaySecondary,
      gkPrimary: awayGkPrimary,
      gkSecondary: awayGkSecondary,
      usedAltKit,
    },
  };
}

/**
 * Deterministic 0..3 skin/hair visual variant from `player.avatarSeed`
 * so the 22 players on the pitch show natural diversity without looking like clones.
 */
export function getPlayerVisualVariant(avatarSeed: string): 0 | 1 | 2 | 3 {
  let h = 2166136261;
  for (let i = 0; i < avatarSeed.length; i++) {
    h ^= avatarSeed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 4) as 0 | 1 | 2 | 3;
}

/**
 * Remaps a source pixel's luminance onto a target hex color while preserving
 * 32-bit pixel-art 3-tone shading (even for very light white or very dark black kits).
 */
function remapColorPreservingShading(
  srcLum: number,
  srcBaseLum: number,
  targetH: number,
  targetS: number,
  targetL: number
): [number, number, number] {
  // Normalize shading delta around the chroma's neutral midtone
  const delta = srcLum - srcBaseLum;
  // Compress extreme dark/light targets slightly so shading bands remain clearly visible
  const clampedTargetL = Math.max(0.16, Math.min(0.89, targetL));
  const shadeStrength = clampedTargetL > 0.8 || clampedTargetL < 0.22 ? 0.55 : 0.85;
  const outL = Math.max(0.08, Math.min(0.97, clampedTargetL + delta * shadeStrength));
  // Desaturate highlights slightly when target is bright/white
  const outS = targetS < 0.08 ? targetS : Math.min(1, targetS * (outL > 0.82 ? 0.72 : 1.0));
  return hslToRgb(targetH, outS, outL);
}

interface RecolorOptions {
  primaryHex: string;
  secondaryHex: string;
  skinHairVariant?: 0 | 1 | 2 | 3;
  isRefereeLive?: boolean;
  refereeCardToRed?: boolean;
}

function recolorSpriteToCanvas(
  img: HTMLImageElement,
  opts: RecolorOptions
): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const [pH, pS, pL] = rgbToHsl(...parseHexRgb(opts.primaryHex));
  const [sH, sS, sL] = rgbToHsl(...parseHexRgb(opts.secondaryHex));
  const [refShortH, refShortS, refShortL] = rgbToHsl(...parseHexRgb('#263038'));
  const [redH, redS, redL] = rgbToHsl(...parseHexRgb('#EF4444'));

  const variant = opts.skinHairVariant ?? 0;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 16) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const [hue, sat, lum] = rgbToHsl(r, g, b);

    // Referee red-card conversion: only bright yellow pixels in upper-right card zone
    if (opts.refereeCardToRed) {
      const px = (i / 4) % w;
      const py = ((i / 4) - px) / w;
      if (px > w * 0.56 && py < h * 0.36 && hue >= 34 && hue <= 68 && sat >= 0.4 && lum >= 0.35) {
        const [nr, ng, nb] = remapColorPreservingShading(lum, 0.56, redH, redS, redL);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
      continue;
    }

    // 1. Magenta chroma -> primaryColor (jersey & socks)
    if ((hue >= 274 || hue <= 3) && sat >= 0.22 && lum >= 0.14 && lum <= 0.88) {
      const [nr, ng, nb] = remapColorPreservingShading(lum, 0.52, pH, pS, pL);
      d[i] = nr;
      d[i + 1] = ng;
      d[i + 2] = nb;
      continue;
    }

    // 2. Cyan chroma -> secondaryColor (shorts & collar/sleeve trim)
    if (hue >= 166 && hue <= 228 && sat >= 0.22 && lum >= 0.14 && lum <= 0.88) {
      if (opts.isRefereeLive) {
        const py = Math.floor(i / 4 / w);
        // Upper body cyan trim -> yellow referee accents; lower shorts -> dark slate black
        const useYellowTrim = py < h * 0.56;
        const [nr, ng, nb] = useYellowTrim
          ? remapColorPreservingShading(lum, 0.52, sH, sS, sL)
          : remapColorPreservingShading(lum, 0.52, refShortH, refShortS, refShortL);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      } else {
        const [nr, ng, nb] = remapColorPreservingShading(lum, 0.52, sH, sS, sL);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
      continue;
    }

    // 3. Subtle natural skin & hair variants (keeping GK gloves, dark outlines & boots untouched)
    if (variant !== 0 && hue >= 12 && hue <= 44 && sat >= 0.18 && sat <= 0.85) {
      if (lum >= 0.42 && lum <= 0.84) {
        // Skin tone variation
        let nextH = hue;
        let nextS = sat;
        let nextL = lum;
        if (variant === 1) {
          // Fairer warm skin
          nextH = Math.min(40, hue + 2);
          nextS = Math.max(0.24, sat * 0.82);
          nextL = Math.min(0.88, lum + 0.09);
        } else if (variant === 2) {
          // Sun-kissed olive/tan
          nextH = Math.max(18, hue - 2);
          nextS = Math.min(0.85, sat * 1.05);
          nextL = Math.max(0.32, lum - 0.08);
        } else if (variant === 3) {
          // Deep warm brown skin
          nextH = Math.max(16, hue - 4);
          nextS = Math.max(0.26, sat * 0.86);
          nextL = Math.max(0.20, lum - 0.24);
        }
        const [nr, ng, nb] = hslToRgb(nextH, nextS, nextL);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      } else if (lum >= 0.13 && lum < 0.38) {
        // Hair tone variation
        let nextH = hue;
        let nextS = sat;
        let nextL = lum;
        if (variant === 1) {
          // Golden/light brown hair
          nextH = 38;
          nextS = Math.min(0.68, sat + 0.18);
          nextL = Math.min(0.56, lum + 0.19);
        } else if (variant === 2) {
          // Deep espresso / jet black hair
          nextS = sat * 0.45;
          nextL = Math.max(0.10, lum - 0.08);
        } else if (variant === 3) {
          // Natural black hair
          nextS = sat * 0.35;
          nextL = Math.max(0.09, lum - 0.10);
        }
        const [nr, ng, nb] = hslToRgb(nextH, nextS, nextL);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load match asset: ${url}`));
    img.src = url;
  });
}

let cachedRawAssetsPromise: Promise<RawMatchAssets> | null = null;

export function loadMatchVisualAssets(): Promise<RawMatchAssets> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Match assets require browser environment'));
  }
  if (cachedRawAssetsPromise) return cachedRawAssetsPromise;

  cachedRawAssetsPromise = (async () => {
    const spriteKeys = Object.keys(MATCH_SPRITE_URLS) as MatchSpriteKey[];
    const [stadium, goalIdle, goalScored, ...loadedSprites] = await Promise.all([
      loadImage(MATCH_STADIUM_URL),
      loadImage(MATCH_GOAL_IDLE_URL),
      loadImage(MATCH_GOAL_SCORED_URL),
      ...spriteKeys.map((k) => loadImage(MATCH_SPRITE_URLS[k])),
    ]);
    const sprites = {} as Record<MatchSpriteKey, HTMLImageElement>;
    spriteKeys.forEach((k, idx) => {
      sprites[k] = loadedSprites[idx];
    });
    return { stadium, goalIdle, goalScored, sprites };
  })().catch((err) => {
    cachedRawAssetsPromise = null;
    throw err;
  });

  return cachedRawAssetsPromise;
}

/**
 * Builds the complete pre-recolored offscreen <canvas> sprite bank for one match.
 * Called once when MatchPitchCanvas mounts or clubs change — 0 per-frame allocations!
 */
export function buildMatchSpriteBank(
  raw: RawMatchAssets,
  homeClub: Club,
  awayClub: Club
): MatchSpriteBank {
  const kits = resolveMatchKitPalette(homeClub, awayClub);

  const buildOutfieldSet = (primaryHex: string, secondaryHex: string) => {
    const result = {} as Record<0 | 1 | 2 | 3, Record<OutfieldSpriteKey, HTMLCanvasElement>>;
    for (const v of [0, 1, 2, 3] as const) {
      const frames = {} as Record<OutfieldSpriteKey, HTMLCanvasElement>;
      for (const k of OUTFIELD_KEYS) {
        frames[k] = recolorSpriteToCanvas(raw.sprites[k], {
          primaryHex,
          secondaryHex,
          skinHairVariant: v,
        });
      }
      result[v] = frames;
    }
    return result;
  };

  const buildGkSet = (gkPrimary: string, gkSecondary: string) => {
    const frames = {} as Record<GkSpriteKey, HTMLCanvasElement>;
    for (const k of GK_KEYS) {
      frames[k] = recolorSpriteToCanvas(raw.sprites[k], {
        primaryHex: gkPrimary,
        secondaryHex: gkSecondary,
        skinHairVariant: 0,
      });
    }
    return frames;
  };

  const refRun = {} as Record<RefRunSpriteKey, HTMLCanvasElement>;
  for (const k of REF_RUN_KEYS) {
    refRun[k] = recolorSpriteToCanvas(raw.sprites[k], {
      primaryHex: '#232B32',
      secondaryHex: '#FACC15',
      skinHairVariant: 0,
      isRefereeLive: true,
    });
  }

  const refRedCard = recolorSpriteToCanvas(raw.sprites.ref_card, {
    primaryHex: '#232B32',
    secondaryHex: '#FACC15',
    refereeCardToRed: true,
  });

  return {
    kits,
    stadium: raw.stadium,
    goalIdle: raw.goalIdle,
    goalScored: raw.goalScored,
    ball: raw.sprites.ball,
    homeOutfield: buildOutfieldSet(kits.home.primary, kits.home.secondary),
    awayOutfield: buildOutfieldSet(kits.away.primary, kits.away.secondary),
    homeGk: buildGkSet(kits.home.gkPrimary, kits.home.gkSecondary),
    awayGk: buildGkSet(kits.away.gkPrimary, kits.away.gkSecondary),
    refRun,
    refYellowCard: raw.sprites.ref_card,
    refRedCard,
  };
}
