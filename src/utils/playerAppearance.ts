/**
 * ============================================================================
 * FOOTBITO — SINGLE SOURCE OF TRUTH FOR PLAYER SKIN & HAIR APPEARANCE
 * ============================================================================
 * Shared deterministically between `PlayerAvatar.tsx` (32x32 portrait SVG) and
 * `matchSpritePalette.ts` (2.5D pixel-art pitch sprites) so every footballer's
 * skin tone and hair color on the pitch match their official squad avatar 1:1.
 *
 * IMPORTANT: Do NOT alter the FNV-1a hash, palette arrays, or weighted buckets
 * below, so all existing players in persisted leagues keep their exact look.
 */

export interface SkinPalette {
  base: string;
  shade: string;
  deep: string;
  light: string;
  blush: string;
}

export interface HairPalette {
  base: string;
  highlight: string;
  shade: string;
}

export interface PlayerAppearance {
  skinIndex: number;
  hairIndex: number;
  skin: SkinPalette;
  hair: HairPalette;
  skinTone: string;
  hairColor: string;
  appearanceKey: string;
}

export function hashAppearanceSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const SKIN_PALETTES: readonly SkinPalette[] = [
  { base: '#FCE0C5', shade: '#E3B48F', deep: '#BE8763', light: '#FFF2E4', blush: '#F4A698' },
  { base: '#F2C39B', shade: '#D49A6E', deep: '#AC7148', light: '#FCE0C2', blush: '#E5957E' },
  { base: '#DA9B6A', shade: '#B87849', deep: '#8F562F', light: '#EEB78B', blush: '#C97B5C' },
  { base: '#B57647', shade: '#91582F', deep: '#6C3D1D', light: '#CD9265', blush: '#A86245' },
  { base: '#834E2C', shade: '#63381D', deep: '#462411', light: '#9D6744', blush: '#7D442B' },
  { base: '#58351F', shade: '#3F2414', deep: '#29150A', light: '#71492F', blush: '#5C3323' },
];

export const HAIR_PALETTES: readonly HairPalette[] = [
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

export function getPlayerAppearance(avatarSeed: string | undefined): PlayerAppearance {
  const safeSeed = avatarSeed || 'default';
  const h = hashAppearanceSeed(safeSeed);
  const skinIndex = h % SKIN_PALETTES.length;
  const hairIndex = pickWeightedHairPaletteIndex((h >>> 3) % 100);
  const skin = SKIN_PALETTES[skinIndex];
  const hair = HAIR_PALETTES[hairIndex];
  return {
    skinIndex,
    hairIndex,
    skin,
    hair,
    skinTone: skin.base,
    hairColor: hair.base,
    appearanceKey: `${skinIndex}_${hairIndex}`,
  };
}

export function getAppearanceByKey(appearanceKey: string): PlayerAppearance {
  const parts = appearanceKey.split('_');
  const rawSkin = Number(parts[0]);
  const rawHair = Number(parts[1]);
  const skinIndex =
    Number.isFinite(rawSkin) && rawSkin >= 0 && rawSkin < SKIN_PALETTES.length ? rawSkin : 1;
  const hairIndex =
    Number.isFinite(rawHair) && rawHair >= 0 && rawHair < HAIR_PALETTES.length ? rawHair : 1;
  const skin = SKIN_PALETTES[skinIndex];
  const hair = HAIR_PALETTES[hairIndex];
  return {
    skinIndex,
    hairIndex,
    skin,
    hair,
    skinTone: skin.base,
    hairColor: hair.base,
    appearanceKey: `${skinIndex}_${hairIndex}`,
  };
}
