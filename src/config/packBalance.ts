import type { PackType, PlayerTier } from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — CENTRALIZED PLAYER PACK PROBABILITIES, RANGES & VISUAL BALANCE
 * ============================================================================
 * Retune drop odds, OVR bands, age ranges, or podium rewards here without
 * hunting through engine or UI files.
 */

export interface PackTierDropRule {
  tier: PlayerTier;
  /** Probability percentage (all tiers in a pack sum to 100). */
  probabilityPct: number;
  minOvr: number;
  maxOvr: number;
}

export interface PackDefinition {
  type: PackType;
  name: string;
  ribbonLabel: string;
  stars: 1 | 2 | 3;
  /** Which extracted sprite prefix to use (`basic` | `elite` | `legendary`). */
  spriteVariant: 'basic' | 'elite' | 'legendary';
  minAge: number;
  maxAge: number;
  marksFranchisePlayer?: boolean;
  description: string;
  drops: readonly PackTierDropRule[];
}

export const PACK_DEFINITIONS: Readonly<Record<PackType, PackDefinition>> = {
  basic: {
    type: 'basic',
    name: 'Sobre Básico',
    ribbonLabel: 'BÁSICO',
    stars: 1,
    spriteVariant: 'basic',
    minAge: 18,
    maxAge: 30,
    description: '1 futbolista garantizado con opción de Plata, Oro o gran sorpresa Diamante.',
    drops: [
      { tier: 'bronze', probabilityPct: 58, minOvr: 48, maxOvr: 59 },
      { tier: 'silver', probabilityPct: 36, minOvr: 60, maxOvr: 75 },
      { tier: 'gold', probabilityPct: 5.5, minOvr: 76, maxOvr: 83 },
      { tier: 'diamond', probabilityPct: 0.5, minOvr: 91, maxOvr: 94 },
    ],
  },
  elite: {
    type: 'elite',
    name: 'Sobre Élite',
    ribbonLabel: 'ÉLITE',
    stars: 2,
    spriteVariant: 'elite',
    minAge: 18,
    maxAge: 30,
    description: '1 futbolista de rango Plata alta, Oro o Diamante. Sin cartas Bronce.',
    drops: [
      { tier: 'bronze', probabilityPct: 0, minOvr: 0, maxOvr: 0 },
      { tier: 'silver', probabilityPct: 55, minOvr: 66, maxOvr: 75 },
      { tier: 'gold', probabilityPct: 41, minOvr: 76, maxOvr: 88 },
      { tier: 'diamond', probabilityPct: 4, minOvr: 91, maxOvr: 96 },
    ],
  },
  legendary: {
    type: 'legendary',
    name: 'Sobre Legendario',
    ribbonLabel: 'LEGENDARIO',
    stars: 3,
    spriteVariant: 'legendary',
    minAge: 18,
    maxAge: 30,
    description: '1 estrella garantizada de Oro alto (80+) o Diamante élite (91–99).',
    drops: [
      { tier: 'bronze', probabilityPct: 0, minOvr: 0, maxOvr: 0 },
      { tier: 'silver', probabilityPct: 0, minOvr: 0, maxOvr: 0 },
      { tier: 'gold', probabilityPct: 76, minOvr: 80, maxOvr: 90 },
      { tier: 'diamond', probabilityPct: 24, minOvr: 91, maxOvr: 99 },
    ],
  },
  franchise: {
    type: 'franchise',
    name: 'Sobre Insignia',
    ribbonLabel: 'INSIGNIA',
    stars: 2,
    spriteVariant: 'elite',
    minAge: 19,
    maxAge: 22,
    marksFranchisePlayer: true,
    description: 'Joven estrella intransferible, emblema del club para liderar el proyecto.',
    drops: [
      { tier: 'bronze', probabilityPct: 0, minOvr: 0, maxOvr: 0 },
      { tier: 'silver', probabilityPct: 0, minOvr: 0, maxOvr: 0 },
      { tier: 'gold', probabilityPct: 100, minOvr: 82, maxOvr: 86 },
      { tier: 'diamond', probabilityPct: 0, minOvr: 0, maxOvr: 0 },
    ],
  },
};

/**
 * Standard reward packs displayed in the Market -> Sobres odds reference table.
 */
export const PUBLIC_PACK_TYPES: readonly PackType[] = ['basic', 'elite', 'legendary'] as const;

/**
 * End-of-season podium pack rewards by final league rank (1-based).
 */
export const SEASON_PODIUM_PACK_REWARDS: Readonly<Record<number, PackType>> = {
  1: 'legendary', // Campeón
  2: 'elite', // Subcampeón
  3: 'elite', // 3er puesto
};

/**
 * Minimum OVR threshold for announcing a pack pull on the League Social Feed.
 * Diamond and Franchise players are always announced regardless of OVR.
 */
export const PACK_FEED_MIN_GOLD_OVR = 80;

/**
 * Rolls a deterministic target tier & OVR from `PACK_DEFINITIONS[packType]`.
 */
export function rollPackTarget(
  packType: PackType,
  rng: () => number
): { tier: PlayerTier; targetOvr: number; minAge: number; maxAge: number; isFranchise: boolean } {
  const def = PACK_DEFINITIONS[packType];
  const activeDrops = def.drops.filter((d) => d.probabilityPct > 0);
  const totalWeight = activeDrops.reduce((acc, d) => acc + d.probabilityPct, 0);

  let roll = rng() * totalWeight;
  let picked = activeDrops[activeDrops.length - 1];
  for (const drop of activeDrops) {
    roll -= drop.probabilityPct;
    if (roll <= 0) {
      picked = drop;
      break;
    }
  }

  const targetOvr =
    picked.minOvr + Math.floor(rng() * (picked.maxOvr - picked.minOvr + 1));

  return {
    tier: picked.tier,
    targetOvr,
    minAge: def.minAge,
    maxAge: def.maxAge,
    isFranchise: Boolean(def.marksFranchisePlayer),
  };
}

export interface TierRevealVisuals {
  label: string;
  glow: string;
  core: string;
  particles: readonly string[];
  particleCount: number;
  chargeMs: number;
  splitMs: number;
  ribbonTextClass: string;
  /** Metallic vertical gradient for OVR & Position inside RevealedPlayerCard. */
  ovrGradient: string;
  /** Luminous pixel-art fill color for the player's name on the bottom ribbon. */
  ribbonNameColor: string;
  frameSrc: string;
}

/**
 * Visual reveal tokens for each revealed player tier (strictly matching Footbito palette).
 */
export const TIER_REVEAL_VISUALS: Readonly<Record<PlayerTier, TierRevealVisuals>> = {
  bronze: {
    label: 'BRONCE',
    glow: '#D88A56',
    core: '#FDE6CE',
    particles: ['#E69F5C', '#F7E8D9', '#D88A56'],
    particleCount: 18,
    chargeMs: 1250,
    splitMs: 1150,
    ribbonTextClass: 'text-[#FFF7ED]',
    ovrGradient: 'linear-gradient(180deg, #FFF7ED 0%, #FDE6CE 48%, #D88A56 100%)',
    ribbonNameColor: '#FDE6CE',
    frameSrc: '/packs/card-frame-bronze.webp',
  },
  silver: {
    label: 'PLATA',
    glow: '#CBD5E1',
    core: '#FFFFFF',
    particles: ['#E2E8F0', '#94A3B8', '#FFFFFF'],
    particleCount: 22,
    chargeMs: 1250,
    splitMs: 1150,
    ribbonTextClass: 'text-[#0F172A]',
    ovrGradient: 'linear-gradient(180deg, #FFFFFF 0%, #E2E8F0 52%, #94A3B8 100%)',
    ribbonNameColor: '#F1F5F9',
    frameSrc: '/packs/card-frame-silver.webp',
  },
  gold: {
    label: 'ORO',
    glow: '#FACC15',
    core: '#FEF9C3',
    particles: ['#FDE047', '#F59E0B', '#FFFFFF'],
    particleCount: 32,
    chargeMs: 2000,
    splitMs: 1250,
    ribbonTextClass: 'text-[#3F2305]',
    ovrGradient: 'linear-gradient(180deg, #FEF9C3 0%, #FEF08A 46%, #F59E0B 100%)',
    ribbonNameColor: '#FEF08A',
    frameSrc: '/packs/card-frame-gold.webp',
  },
  diamond: {
    label: 'DIAMANTE',
    glow: '#38BDF8',
    core: '#E0F7FF',
    particles: ['#7DD3FC', '#38BDF8', '#FFFFFF'],
    particleCount: 44,
    chargeMs: 2400,
    splitMs: 1450,
    ribbonTextClass: 'text-[#082F49]',
    ovrGradient: 'linear-gradient(180deg, #FFFFFF 0%, #E0F7FF 45%, #7DD3FC 100%)',
    ribbonNameColor: '#E0F7FF',
    frameSrc: '/packs/card-frame-diamond.webp',
  },
};

export function getPackSpritePaths(packType: PackType): {
  closed: string;
  left: string;
  right: string;
} {
  const variant = PACK_DEFINITIONS[packType].spriteVariant;
  return {
    closed: `/packs/pack-${variant}-closed.webp`,
    left: `/packs/pack-${variant}-left.webp`,
    right: `/packs/pack-${variant}-right.webp`,
  };
}
