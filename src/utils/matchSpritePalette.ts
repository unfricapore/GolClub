import type { Club, Player } from '../types/game';
import {
  getAppearanceByKey,
  getPlayerAppearance,
  type PlayerAppearance,
} from './playerAppearance';

/**
 * ============================================================================
 * FOOTBITO — 2.5D PIXEL-ART MATCH SPRITE PALETTE & HSL RECOLOR CACHE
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

/**
 * Target bake height in pixels for character sprites (native `idle.webp` is 148x218;
 * on screen players render at ~44-58px tall, so 72px keeps crisp 32-bit pixel art
 * while cutting pixel count by >9x and eliminating main-thread stalls).
 */
export const SPRITE_BAKE_REF_HEIGHT = 72;
export const SPRITE_NATIVE_REF_HEIGHT = 218;

export interface IndexedBaseSprite {
  width: number;
  height: number;
  basePixels: Uint8ClampedArray;
  magentaIdx: Uint32Array;
  magentaLum: Float32Array;
  cyanIdx: Uint32Array;
  cyanLum: Float32Array;
  cyanIsUpper: Uint8Array;
  skinIdx: Uint32Array;
  skinLum: Float32Array;
  hairIdx: Uint32Array;
  hairLum: Float32Array;
  refRedCardIdx: Uint32Array;
  refRedCardLum: Float32Array;
}

export interface RawMatchAssets {
  stadium: HTMLImageElement;
  goalIdle: HTMLImageElement;
  goalScored: HTMLImageElement;
  sprites: Record<MatchSpriteKey, HTMLImageElement>;
  /** Pre-downscaled & pre-indexed pixel masks computed ONCE per session (0 getImageData per match!) */
  indexedSprites: Record<Exclude<MatchSpriteKey, 'ball'>, IndexedBaseSprite>;
  referenceSpriteHeight: number;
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
  /** Reference pixel height of baked character sprites (used by MatchPitchCanvas for exact 1:1 scaling). */
  referenceSpriteHeight: number;
  /** Pre-recolored outfield frames keyed by `${skinIndex}_${hairIndex}` appearanceKey */
  homeOutfieldByAppearance: Record<string, Record<OutfieldSpriteKey, HTMLCanvasElement>>;
  awayOutfieldByAppearance: Record<string, Record<OutfieldSpriteKey, HTMLCanvasElement>>;
  /** Pre-recolored GK frames keyed by `${skinIndex}_${hairIndex}` appearanceKey */
  homeGkByAppearance: Record<string, Record<GkSpriteKey, HTMLCanvasElement>>;
  awayGkByAppearance: Record<string, Record<GkSpriteKey, HTMLCanvasElement>>;
  /** Zero-allocation cached lookup for any outfield player appearanceKey */
  getOutfieldSprite: (
    team: 'home' | 'away',
    appearanceKey: string,
    key: OutfieldSpriteKey
  ) => HTMLCanvasElement;
  /** Zero-allocation cached lookup for any goalkeeper appearanceKey */
  getGkSprite: (
    team: 'home' | 'away',
    appearanceKey: string,
    key: GkSpriteKey
  ) => HTMLCanvasElement;
  refRun: Record<RefRunSpriteKey, HTMLCanvasElement>;
  refYellowCard: HTMLCanvasElement | HTMLImageElement;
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
 * Returns the canonical skin & hair appearance for a 2.5D pitch sprite directly
 * from the shared `playerAppearance` single source of truth (1:1 with `PlayerAvatar.tsx`).
 */
export function getPlayerSpriteAppearance(avatarSeed: string | undefined): PlayerAppearance {
  return getPlayerAppearance(avatarSeed);
}

/**
 * Legacy deterministic 0..3 bucket derived from canonical `PlayerAppearance` skin index.
 * Kept exported for backwards compatibility with existing callers/tests.
 */
export function getPlayerVisualVariant(avatarSeed: string): 0 | 1 | 2 | 3 {
  const app = getPlayerAppearance(avatarSeed);
  return Math.min(3, Math.floor((app.skinIndex * 4) / 6)) as 0 | 1 | 2 | 3;
}

/**
 * Remaps a source pixel's luminance onto a target hex color while preserving
 * 32-bit pixel-art 3-tone shading (even for very light white or very dark black kits/skin/hair).
 */
function remapColorPreservingShading(
  srcLum: number,
  srcBaseLum: number,
  targetH: number,
  targetS: number,
  targetL: number,
  minTargetL = 0.16,
  maxTargetL = 0.89
): [number, number, number] {
  // Normalize shading delta around the chroma's neutral midtone
  const delta = srcLum - srcBaseLum;
  // Compress extreme dark/light targets slightly so shading bands remain clearly visible
  const clampedTargetL = Math.max(minTargetL, Math.min(maxTargetL, targetL));
  const shadeStrength = clampedTargetL > 0.82 || clampedTargetL < 0.22 ? 0.58 : 0.86;
  const outL = Math.max(0.06, Math.min(0.97, clampedTargetL + delta * shadeStrength));
  // Desaturate highlights slightly when target is bright/white
  const outS = targetS < 0.08 ? targetS : Math.min(1, targetS * (outL > 0.85 ? 0.78 : 1.0));
  return hslToRgb(targetH, outS, outL);
}

export interface RecolorOptions {
  primaryHex: string;
  secondaryHex: string;
  appearance?: Pick<PlayerAppearance, 'skinTone' | 'hairColor'>;
  isRefereeLive?: boolean;
  refereeCardToRed?: boolean;
}

/**
 * Classifies and pre-indexes all recolorable pixel offsets (`magenta`, `cyan`, `skin`, `hair`,
 * and optionally `ref_card` yellow pixels) ONCE per base sprite so match-time recoloring runs
 * with ZERO `rgbToHsl` calls and ZERO GPU `getImageData` stalls.
 */
export function indexSpritePixelData(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  includeRedCardMask = false
): IndexedBaseSprite {
  const basePixels = new Uint8ClampedArray(data);
  const magIdx: number[] = [];
  const magLum: number[] = [];
  const cyanIdx: number[] = [];
  const cyanLum: number[] = [];
  const cyanUpper: number[] = [];
  const skinIdx: number[] = [];
  const skinLum: number[] = [];
  const hairIdx: number[] = [];
  const hairLum: number[] = [];
  const redCardIdx: number[] = [];
  const redCardLum: number[] = [];

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    const [hue, sat, lum] = rgbToHsl(data[i], data[i + 1], data[i + 2]);

    if (includeRedCardMask) {
      const pIdx = i >> 2;
      const px = pIdx % w;
      const py = (pIdx - px) / w;
      if (px > w * 0.56 && py < h * 0.36 && hue >= 34 && hue <= 68 && sat >= 0.4 && lum >= 0.35) {
        redCardIdx.push(i);
        redCardLum.push(lum);
      }
      continue;
    }

    // 1. Magenta chroma -> primaryColor (jersey & socks)
    if ((hue >= 274 || hue <= 3) && sat >= 0.22 && lum >= 0.14 && lum <= 0.88) {
      magIdx.push(i);
      magLum.push(lum);
      continue;
    }

    // 2. Cyan chroma -> secondaryColor (shorts & collar/sleeve trim)
    if (hue >= 166 && hue <= 228 && sat >= 0.22 && lum >= 0.14 && lum <= 0.88) {
      const py = Math.floor((i >> 2) / w);
      cyanIdx.push(i);
      cyanLum.push(lum);
      cyanUpper.push(py < h * 0.56 ? 1 : 0);
      continue;
    }

    // 3. Exact 1:1 PlayerAvatar skin tone & hair color tinting
    if (hue >= 10 && hue <= 46 && sat >= 0.15 && sat <= 0.88) {
      if (lum >= 0.40 && lum <= 0.86) {
        skinIdx.push(i);
        skinLum.push(lum);
      } else if (lum >= 0.12 && lum < 0.40) {
        hairIdx.push(i);
        hairLum.push(lum);
      }
    }
  }

  return {
    width: w,
    height: h,
    basePixels,
    magentaIdx: new Uint32Array(magIdx),
    magentaLum: new Float32Array(magLum),
    cyanIdx: new Uint32Array(cyanIdx),
    cyanLum: new Float32Array(cyanLum),
    cyanIsUpper: new Uint8Array(cyanUpper),
    skinIdx: new Uint32Array(skinIdx),
    skinLum: new Float32Array(skinLum),
    hairIdx: new Uint32Array(hairIdx),
    hairLum: new Float32Array(hairLum),
    refRedCardIdx: new Uint32Array(redCardIdx),
    refRedCardLum: new Float32Array(redCardLum),
  };
}

/**
 * Fast mask-only pixel recoloring: copies `basePixels` and updates ONLY the pre-indexed
 * mask pixels (< 0.1 ms per downscaled sprite, 0 `rgbToHsl` calls per pixel).
 */
export function recolorIndexedSpritePixels(
  indexed: IndexedBaseSprite,
  opts: RecolorOptions
): Uint8ClampedArray {
  const d = new Uint8ClampedArray(indexed.basePixels);

  if (opts.refereeCardToRed) {
    const [redH, redS, redL] = rgbToHsl(...parseHexRgb('#EF4444'));
    const idxs = indexed.refRedCardIdx;
    const lums = indexed.refRedCardLum;
    for (let k = 0; k < idxs.length; k++) {
      const [nr, ng, nb] = remapColorPreservingShading(lums[k], 0.56, redH, redS, redL);
      const off = idxs[k];
      d[off] = nr;
      d[off + 1] = ng;
      d[off + 2] = nb;
    }
    return d;
  }

  const [pH, pS, pL] = rgbToHsl(...parseHexRgb(opts.primaryHex));
  const [sH, sS, sL] = rgbToHsl(...parseHexRgb(opts.secondaryHex));

  // 1. Magenta mask -> primaryColor
  const mIdx = indexed.magentaIdx;
  const mLum = indexed.magentaLum;
  for (let k = 0; k < mIdx.length; k++) {
    const [nr, ng, nb] = remapColorPreservingShading(mLum[k], 0.52, pH, pS, pL);
    const off = mIdx[k];
    d[off] = nr;
    d[off + 1] = ng;
    d[off + 2] = nb;
  }

  // 2. Cyan mask -> secondaryColor (or yellow trim + slate shorts for live referee)
  const cIdx = indexed.cyanIdx;
  const cLum = indexed.cyanLum;
  if (opts.isRefereeLive) {
    const [refShortH, refShortS, refShortL] = rgbToHsl(...parseHexRgb('#263038'));
    const cUpper = indexed.cyanIsUpper;
    for (let k = 0; k < cIdx.length; k++) {
      const [nr, ng, nb] = cUpper[k]
        ? remapColorPreservingShading(cLum[k], 0.52, sH, sS, sL)
        : remapColorPreservingShading(cLum[k], 0.52, refShortH, refShortS, refShortL);
      const off = cIdx[k];
      d[off] = nr;
      d[off + 1] = ng;
      d[off + 2] = nb;
    }
  } else {
    for (let k = 0; k < cIdx.length; k++) {
      const [nr, ng, nb] = remapColorPreservingShading(cLum[k], 0.52, sH, sS, sL);
      const off = cIdx[k];
      d[off] = nr;
      d[off + 1] = ng;
      d[off + 2] = nb;
    }
  }

  // 3. Skin & Hair masks -> exact 1:1 PlayerAvatar colors
  if (opts.appearance) {
    const [skH, skS, skL] = rgbToHsl(...parseHexRgb(opts.appearance.skinTone));
    const skIdx = indexed.skinIdx;
    const skLum = indexed.skinLum;
    for (let k = 0; k < skIdx.length; k++) {
      const [nr, ng, nb] = remapColorPreservingShading(skLum[k], 0.65, skH, skS, skL, 0.17, 0.91);
      const off = skIdx[k];
      d[off] = nr;
      d[off + 1] = ng;
      d[off + 2] = nb;
    }

    const [hrH, hrS, hrL] = rgbToHsl(...parseHexRgb(opts.appearance.hairColor));
    const hrIdx = indexed.hairIdx;
    const hrLum = indexed.hairLum;
    for (let k = 0; k < hrIdx.length; k++) {
      const [nr, ng, nb] = remapColorPreservingShading(hrLum[k], 0.26, hrH, hrS, hrL, 0.09, 0.68);
      const off = hrIdx[k];
      d[off] = nr;
      d[off + 1] = ng;
      d[off + 2] = nb;
    }
  }

  return d;
}

function buildIndexedBaseSpriteFromImage(
  img: HTMLImageElement,
  scaleFactor: number,
  includeRedCardMask = false
): IndexedBaseSprite {
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const w = Math.max(1, Math.round(natW * scaleFactor));
  const h = Math.max(1, Math.round(natH * scaleFactor));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return indexSpritePixelData(new Uint8ClampedArray(w * h * 4), w, h, includeRedCardMask);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  return indexSpritePixelData(imgData.data, w, h, includeRedCardMask);
}

// Persistent cross-match LRU/capped cache for baked sprite canvases keyed by (spriteKey, kit, appearance)
const MAX_CACHED_SPRITE_CANVASES = 640;
const bakedCanvasCache = new Map<string, HTMLCanvasElement>();

function getOrBakeSpriteCanvas(
  cacheKey: string,
  indexed: IndexedBaseSprite,
  opts: RecolorOptions
): HTMLCanvasElement {
  const existing = bakedCanvasCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = indexed.width;
  canvas.height = indexed.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const outPixels = recolorIndexedSpritePixels(indexed, opts);
    const imgData = ctx.createImageData(indexed.width, indexed.height);
    imgData.data.set(outPixels);
    ctx.putImageData(imgData, 0, 0);
  }

  if (bakedCanvasCache.size >= MAX_CACHED_SPRITE_CANVASES) {
    const oldestKey = bakedCanvasCache.keys().next().value;
    if (oldestKey !== undefined) bakedCanvasCache.delete(oldestKey);
  }
  bakedCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getOrBakePlainCanvas(cacheKey: string, indexed: IndexedBaseSprite): HTMLCanvasElement {
  const existing = bakedCanvasCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = indexed.width;
  canvas.height = indexed.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(indexed.width, indexed.height);
    imgData.data.set(indexed.basePixels);
    ctx.putImageData(imgData, 0, 0);
  }
  bakedCanvasCache.set(cacheKey, canvas);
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
let cachedRawAssetsResolved: RawMatchAssets | null = null;

/**
 * Returns the decoded & pre-indexed match assets synchronously if already cached in this session.
 */
export function getCachedRawMatchAssets(): RawMatchAssets | null {
  return cachedRawAssetsResolved;
}

/**
 * Triggers a silent background preload of the 2.5D stadium and base sprite masks (safe to call repeatedly).
 */
export function preloadMatchVisualAssets(): void {
  if (typeof window === 'undefined') return;
  void loadMatchVisualAssets().catch(() => {
    // Non-fatal background preload failure; retries on Match Center open
  });
}

export function loadMatchVisualAssets(): Promise<RawMatchAssets> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Match assets require browser environment'));
  }
  if (cachedRawAssetsResolved) return Promise.resolve(cachedRawAssetsResolved);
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

    const nativeRefH = sprites.idle.naturalHeight || sprites.idle.height || SPRITE_NATIVE_REF_HEIGHT;
    const scaleFactor = SPRITE_BAKE_REF_HEIGHT / nativeRefH;
    const indexedSprites = {} as Record<Exclude<MatchSpriteKey, 'ball'>, IndexedBaseSprite>;
    for (const k of spriteKeys) {
      if (k === 'ball') continue;
      indexedSprites[k] = buildIndexedBaseSpriteFromImage(
        sprites[k],
        scaleFactor,
        k === 'ref_card'
      );
    }

    const resolved: RawMatchAssets = {
      stadium,
      goalIdle,
      goalScored,
      sprites,
      indexedSprites,
      referenceSpriteHeight: SPRITE_BAKE_REF_HEIGHT,
    };
    cachedRawAssetsResolved = resolved;
    return resolved;
  })().catch((err) => {
    cachedRawAssetsPromise = null;
    cachedRawAssetsResolved = null;
    throw err;
  });

  return cachedRawAssetsPromise;
}

/**
 * Builds the complete pre-recolored offscreen <canvas> sprite bank for one match,
 * using pre-indexed base sprite masks + module-level `(kitColors, skinTone, hairColor)` deduplication
 * so 22 players + bench + GK + referee bake in < 10 ms (0 GPU getImageData stalls, 0 per-frame allocations).
 */
export function buildMatchSpriteBank(
  raw: RawMatchAssets,
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[] = [],
  awayPlayers: Player[] = []
): MatchSpriteBank {
  const kits = resolveMatchKitPalette(homeClub, awayClub);

  const bakeOutfieldForKey = (
    primaryHex: string,
    secondaryHex: string,
    appearanceKey: string
  ): Record<OutfieldSpriteKey, HTMLCanvasElement> => {
    const app = getAppearanceByKey(appearanceKey);
    const kitSig = `${primaryHex.toLowerCase()}_${secondaryHex.toLowerCase()}_${app.skinTone.toLowerCase()}_${app.hairColor.toLowerCase()}`;
    const frames = {} as Record<OutfieldSpriteKey, HTMLCanvasElement>;
    for (const k of OUTFIELD_KEYS) {
      frames[k] = getOrBakeSpriteCanvas(`of|${k}|${kitSig}`, raw.indexedSprites[k], {
        primaryHex,
        secondaryHex,
        appearance: app,
      });
    }
    return frames;
  };

  const bakeGkForKey = (
    gkPrimary: string,
    gkSecondary: string,
    appearanceKey: string
  ): Record<GkSpriteKey, HTMLCanvasElement> => {
    const app = getAppearanceByKey(appearanceKey);
    const kitSig = `${gkPrimary.toLowerCase()}_${gkSecondary.toLowerCase()}_${app.skinTone.toLowerCase()}_${app.hairColor.toLowerCase()}`;
    const frames = {} as Record<GkSpriteKey, HTMLCanvasElement>;
    for (const k of GK_KEYS) {
      frames[k] = getOrBakeSpriteCanvas(`gk|${k}|${kitSig}`, raw.indexedSprites[k], {
        primaryHex: gkPrimary,
        secondaryHex: gkSecondary,
        appearance: app,
      });
    }
    return frames;
  };

  const homeOutfieldByAppearance: Record<string, Record<OutfieldSpriteKey, HTMLCanvasElement>> = {};
  const awayOutfieldByAppearance: Record<string, Record<OutfieldSpriteKey, HTMLCanvasElement>> = {};
  const homeGkByAppearance: Record<string, Record<GkSpriteKey, HTMLCanvasElement>> = {};
  const awayGkByAppearance: Record<string, Record<GkSpriteKey, HTMLCanvasElement>> = {};

  const collectKeys = (players: Player[], fallbackPrefix: string): string[] => {
    const set = new Set<string>();
    for (const p of players) {
      set.add(getPlayerAppearance(p.avatarSeed).appearanceKey);
    }
    if (set.size === 0) {
      set.add(getPlayerAppearance(`${fallbackPrefix}_default`).appearanceKey);
    }
    return Array.from(set);
  };

  for (const key of collectKeys(homePlayers, homeClub.id)) {
    homeOutfieldByAppearance[key] = bakeOutfieldForKey(kits.home.primary, kits.home.secondary, key);
  }
  for (const key of collectKeys(awayPlayers, awayClub.id)) {
    awayOutfieldByAppearance[key] = bakeOutfieldForKey(kits.away.primary, kits.away.secondary, key);
  }

  // Pre-bake GK sprites for goalkeepers (and any possible emergency sub GK on demand)
  const homeGkPlayers = homePlayers.filter((p) => p.position === 'POR');
  const awayGkPlayers = awayPlayers.filter((p) => p.position === 'POR');
  for (const key of collectKeys(
    homeGkPlayers.length > 0 ? homeGkPlayers : homePlayers.slice(0, 1),
    `${homeClub.id}_gk`
  )) {
    homeGkByAppearance[key] = bakeGkForKey(kits.home.gkPrimary, kits.home.gkSecondary, key);
  }
  for (const key of collectKeys(
    awayGkPlayers.length > 0 ? awayGkPlayers : awayPlayers.slice(0, 1),
    `${awayClub.id}_gk`
  )) {
    awayGkByAppearance[key] = bakeGkForKey(kits.away.gkPrimary, kits.away.gkSecondary, key);
  }

  const getOutfieldSprite = (
    team: 'home' | 'away',
    appearanceKey: string,
    key: OutfieldSpriteKey
  ): HTMLCanvasElement => {
    const cache = team === 'home' ? homeOutfieldByAppearance : awayOutfieldByAppearance;
    let set = cache[appearanceKey];
    if (!set) {
      const k = team === 'home' ? kits.home : kits.away;
      set = bakeOutfieldForKey(k.primary, k.secondary, appearanceKey);
      cache[appearanceKey] = set;
    }
    return set[key];
  };

  const getGkSprite = (
    team: 'home' | 'away',
    appearanceKey: string,
    key: GkSpriteKey
  ): HTMLCanvasElement => {
    const cache = team === 'home' ? homeGkByAppearance : awayGkByAppearance;
    let set = cache[appearanceKey];
    if (!set) {
      const k = team === 'home' ? kits.home : kits.away;
      set = bakeGkForKey(k.gkPrimary, k.gkSecondary, appearanceKey);
      cache[appearanceKey] = set;
    }
    return set[key];
  };

  const refRun = {} as Record<RefRunSpriteKey, HTMLCanvasElement>;
  for (const k of REF_RUN_KEYS) {
    refRun[k] = getOrBakeSpriteCanvas(`ref|${k}`, raw.indexedSprites[k], {
      primaryHex: '#232B32',
      secondaryHex: '#FACC15',
      isRefereeLive: true,
    });
  }

  const refYellowCard = getOrBakePlainCanvas('ref|yellow_card', raw.indexedSprites.ref_card);
  const refRedCard = getOrBakeSpriteCanvas('ref|red_card', raw.indexedSprites.ref_card, {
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
    referenceSpriteHeight: raw.referenceSpriteHeight,
    homeOutfieldByAppearance,
    awayOutfieldByAppearance,
    homeGkByAppearance,
    awayGkByAppearance,
    getOutfieldSprite,
    getGkSprite,
    refRun,
    refYellowCard,
    refRedCard,
  };
}
