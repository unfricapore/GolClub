import React from 'react';
import type { PlayerTier } from '../types/game';

interface PlayerAvatarProps {
  seed: string;
  tier: PlayerTier;
  primaryColor?: string;
  secondaryColor?: string;
  size?: number;
  className?: string;
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const SKIN_PALETTES = [
  { base: '#FDE2C8', shade: '#E6BC98', deep: '#C9966E', light: '#FFF2E6' },
  { base: '#F2C6A0', shade: '#D6A176', deep: '#B87E52', light: '#FCDDC1' },
  { base: '#D99B6C', shade: '#BA7B4C', deep: '#965E34', light: '#EBB68D' },
  { base: '#B67749', shade: '#945B32', deep: '#74421F', light: '#CE9266' },
  { base: '#84502D', shade: '#663B1E', deep: '#4A2812', light: '#9E6844' },
  { base: '#59361F', shade: '#402514', deep: '#2B170B', light: '#734A2E' },
];

const HAIR_PALETTES = [
  { base: '#18181B', highlight: '#3F3F46', shade: '#09090B' },
  { base: '#3F2718', highlight: '#6B442A', shade: '#24140B' },
  { base: '#78350F', highlight: '#A1511D', shade: '#4E2006' },
  { base: '#CA8A04', highlight: '#FACC15', shade: '#966402' },
  { base: '#991B1B', highlight: '#DC2626', shade: '#630E0E' },
  { base: '#475569', highlight: '#94A3B8', shade: '#1E293B' },
  { base: '#27272A', highlight: '#52525B', shade: '#111114' },
];

const EYE_COLORS = ['#1E293B', '#3F2718', '#15803D', '#0369A1', '#4A3728'];

export const TIER_STYLES: Record<
  PlayerTier,
  {
    border: string;
    bg: string;
    cardBg: string;
    rowBg: string;
    badgeText: string;
    frameOuter: string;
    frameInner: string;
    frameGlow: string;
  }
> = {
  bronze: {
    border: 'border-[#C88A56]/50',
    bg: 'bg-[#FEF3E7]',
    cardBg: 'bg-gradient-to-br from-[#FFFDFB] via-[#FDF5ED] to-[#F7E8D9] border-[#E3C6AB]',
    rowBg: 'bg-[#FDF8F3]/75 hover:bg-[#FAF0E6]',
    badgeText: 'text-[#9A3412]',
    frameOuter: '#B45309',
    frameInner: '#FDE6CE',
    frameGlow: '#F59E0B',
  },
  silver: {
    border: 'border-[#94A3B8]/60',
    bg: 'bg-[#F1F5F9]',
    cardBg: 'bg-gradient-to-br from-[#FFFFFF] via-[#F4F7FA] to-[#E9EFF5] border-[#CBD5E1]',
    rowBg: 'bg-[#F6F8FB]/80 hover:bg-[#EDF2F7]',
    badgeText: 'text-[#334155]',
    frameOuter: '#64748B',
    frameInner: '#E2E8F0',
    frameGlow: '#CBD5E1',
  },
  gold: {
    border: 'border-[#CA8A04]/70',
    bg: 'bg-[#FEF9C3]',
    cardBg: 'bg-gradient-to-br from-[#FFFEF7] via-[#FEF9DC] to-[#FDF0B8] border-[#E7CB68]',
    rowBg: 'bg-[#FFFDF0]/85 hover:bg-[#FEF6CE]',
    badgeText: 'text-[#854D0E]',
    frameOuter: '#CA8A04',
    frameInner: '#FEF08A',
    frameGlow: '#FDE047',
  },
  diamond: {
    border: 'border-[#0284C7]/70',
    bg: 'bg-[#E0F2FE]',
    cardBg: 'bg-gradient-to-br from-[#F9FDFF] via-[#E9F7FF] to-[#D6EFFE] border-[#8CD0F7]',
    rowBg: 'bg-[#F2FAFF]/85 hover:bg-[#E2F4FE]',
    badgeText: 'text-[#0369A1]',
    frameOuter: '#0284C7',
    frameInner: '#BAE6FD',
    frameGlow: '#38BDF8',
  },
};

/**
 * Highlights high stat numbers with subtle tier-tinted badges:
 * 90+: Diamond tint | 80+: Gold tint | 70+: Silver tint | <70: Neutral
 */
export function getStatBadgeClass(value: number): string {
  if (value >= 90) {
    return 'bg-[#DFF3FF] text-[#0369A1] border border-[#7DD3FC] font-bold';
  }
  if (value >= 80) {
    return 'bg-[#FEF3C7] text-[#854D0E] border border-[#F5C84B] font-bold';
  }
  if (value >= 70) {
    return 'bg-[#E6ECF2] text-[#334155] border border-[#CBD5E1] font-bold';
  }
  return 'bg-white/75 text-[#33413A] border border-[#E4EAE4] font-semibold';
}

/**
 * 16-bit (32x32 pixel-art grid) retro sports portrait with multi-shade skin/hair,
 * sculpted jawline, expressive eyes, eyebrows, facial hair variations, and club kit.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  seed,
  tier,
  primaryColor = '#15803D',
  secondaryColor = '#F8FAFC',
  size = 48,
  className = '',
}) => {
  const h = hashSeed(seed || 'default');
  const h2 = hashSeed(`${seed || 'default'}_v16`);
  const skin = SKIN_PALETTES[h % SKIN_PALETTES.length];
  const hair = HAIR_PALETTES[(h >>> 3) % HAIR_PALETTES.length];
  const eyeColor = EYE_COLORS[(h2 >>> 2) % EYE_COLORS.length];
  const hairStyle = (h >>> 6) % 7; // 0: fade, 1: curly/afro, 2: fauxhawk, 3: side-sweep, 4: headband, 5: buzz, 6: long flow
  const expression = (h >>> 10) % 4; // 0: confident smile, 1: serious focus, 2: wide grin, 3: smirk
  const facialHair = (h2 >>> 5) % 5; // 0-2: clean, 3: stubble/goatee, 4: full beard
  const kitPattern = (h2 >>> 8) % 3; // 0: vertical stripes, 1: sash/collar, 2: chest band
  const tierTheme = TIER_STYLES[tier] ?? TIER_STYLES.bronze;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={`pixel-crisp shrink-0 rounded-lg ${className}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* 16-bit Multi-Tone Tier Frame */}
      <rect x="0" y="0" width="32" height="32" fill={tierTheme.frameOuter} />
      <rect x="1" y="1" width="30" height="30" fill={tierTheme.frameGlow} opacity="0.45" />
      <rect x="2" y="2" width="28" height="28" fill={tierTheme.frameInner} />
      {/* Subtle 16-bit diagonal sheen background inside frame */}
      <rect x="2" y="2" width="28" height="7" fill="#FFFFFF" opacity="0.32" />
      <rect x="2" y="9" width="28" height="4" fill="#FFFFFF" opacity="0.14" />
      {(tier === 'gold' || tier === 'diamond') && (
        <>
          <rect x="3" y="3" width="4" height="1" fill="#FFFFFF" opacity="0.9" />
          <rect x="3" y="4" width="2" height="2" fill="#FFFFFF" opacity="0.75" />
          <rect x="27" y="4" width="2" height="2" fill="#FFFFFF" opacity="0.65" />
        </>
      )}

      {/* Shoulders & Club Jersey (detailed 16-bit shading) */}
      <rect x="6" y="24" width="20" height="6" fill={primaryColor} />
      <rect x="4" y="26" width="24" height="4" fill={primaryColor} />
      {/* Shoulder shadow edges */}
      <rect x="4" y="26" width="2" height="4" fill="#000000" opacity="0.22" />
      <rect x="26" y="26" width="2" height="4" fill="#000000" opacity="0.22" />

      {kitPattern === 0 && (
        <>
          <rect x="9" y="24" width="3" height="6" fill={secondaryColor} />
          <rect x="20" y="24" width="3" height="6" fill={secondaryColor} />
          <rect x="15" y="25" width="2" height="5" fill={secondaryColor} opacity="0.9" />
        </>
      )}
      {kitPattern === 1 && (
        <>
          <rect x="8" y="24" width="4" height="2" fill={secondaryColor} />
          <rect x="11" y="26" width="4" height="2" fill={secondaryColor} />
          <rect x="14" y="28" width="4" height="2" fill={secondaryColor} />
        </>
      )}
      {kitPattern === 2 && (
        <>
          <rect x="5" y="27" width="22" height="2" fill={secondaryColor} />
          <rect x="21" y="25" width="2" height="2" fill={secondaryColor} />
        </>
      )}
      {/* Jersey V-Collar */}
      <rect x="11" y="23" width="10" height="2" fill={secondaryColor} />
      <rect x="13" y="23" width="6" height="2" fill={skin.shade} />
      <rect x="14" y="24" width="4" height="2" fill={skin.base} />

      {/* Neck with chin cast shadow */}
      <rect x="13" y="20" width="6" height="4" fill={skin.base} />
      <rect x="13" y="20" width="6" height="2" fill={skin.deep} opacity="0.7" />
      <rect x="18" y="21" width="1" height="3" fill={skin.shade} />

      {/* Ears */}
      <rect x="8" y="13" width="2" height="4" fill={skin.base} />
      <rect x="8" y="14" width="1" height="2" fill={skin.shade} />
      <rect x="22" y="13" width="2" height="4" fill={skin.base} />
      <rect x="23" y="14" width="1" height="2" fill={skin.shade} />

      {/* Sculpted Head & Jawline */}
      <rect x="10" y="8" width="12" height="12" fill={skin.base} />
      <rect x="11" y="20" width="10" height="1" fill={skin.shade} />
      <rect x="13" y="21" width="6" height="1" fill={skin.shade} />
      {/* Forehead & cheekbone light + right-side contour shading */}
      <rect x="11" y="9" width="7" height="2" fill={skin.light} opacity="0.55" />
      <rect x="10" y="16" width="1" height="4" fill={skin.shade} />
      <rect x="21" y="11" width="1" height="9" fill={skin.shade} />
      <rect x="20" y="18" width="1" height="2" fill={skin.shade} />

      {/* Detailed Hair Styles (with highlights & depth) */}
      {hairStyle === 0 && (
        <>
          <rect x="10" y="5" width="12" height="4" fill={hair.base} />
          <rect x="9" y="7" width="14" height="3" fill={hair.base} />
          <rect x="11" y="6" width="6" height="1" fill={hair.highlight} />
          <rect x="9" y="10" width="1" height="3" fill={hair.shade} />
          <rect x="22" y="10" width="1" height="3" fill={hair.shade} />
        </>
      )}
      {hairStyle === 1 && (
        <>
          <rect x="8" y="4" width="16" height="5" fill={hair.base} />
          <rect x="7" y="6" width="18" height="5" fill={hair.base} />
          <rect x="9" y="5" width="3" height="2" fill={hair.highlight} />
          <rect x="15" y="4" width="4" height="2" fill={hair.highlight} />
          <rect x="8" y="11" width="2" height="2" fill={hair.shade} />
          <rect x="22" y="11" width="2" height="2" fill={hair.shade} />
        </>
      )}
      {hairStyle === 2 && (
        <>
          <rect x="13" y="3" width="6" height="3" fill={hair.base} />
          <rect x="11" y="5" width="10" height="4" fill={hair.base} />
          <rect x="14" y="4" width="3" height="2" fill={hair.highlight} />
          <rect x="9" y="8" width="2" height="3" fill={hair.shade} opacity="0.7" />
          <rect x="21" y="8" width="2" height="3" fill={hair.shade} opacity="0.7" />
        </>
      )}
      {hairStyle === 3 && (
        <>
          <rect x="9" y="5" width="14" height="4" fill={hair.base} />
          <rect x="10" y="8" width="8" height="2" fill={hair.base} />
          <rect x="21" y="8" width="2" height="4" fill={hair.base} />
          <rect x="11" y="6" width="7" height="1" fill={hair.highlight} />
          <rect x="9" y="9" width="1" height="3" fill={hair.shade} />
        </>
      )}
      {hairStyle === 4 && (
        <>
          <rect x="10" y="4" width="12" height="4" fill={hair.base} />
          <rect x="12" y="5" width="5" height="1" fill={hair.highlight} />
          {/* Athletic Headband in club colors */}
          <rect x="9" y="8" width="14" height="2" fill={primaryColor} />
          <rect x="14" y="8" width="4" height="2" fill={secondaryColor} />
        </>
      )}
      {hairStyle === 5 && (
        <>
          <rect x="10" y="6" width="12" height="3" fill={hair.base} opacity="0.9" />
          <rect x="11" y="7" width="8" height="1" fill={hair.highlight} opacity="0.5" />
          <rect x="9" y="8" width="1" height="2" fill={hair.shade} />
          <rect x="22" y="8" width="1" height="2" fill={hair.shade} />
        </>
      )}
      {hairStyle === 6 && (
        <>
          <rect x="9" y="5" width="14" height="4" fill={hair.base} />
          <rect x="8" y="8" width="2" height="10" fill={hair.base} />
          <rect x="22" y="8" width="2" height="10" fill={hair.base} />
          <rect x="11" y="6" width="6" height="1" fill={hair.highlight} />
          <rect x="8" y="14" width="1" height="4" fill={hair.shade} />
          <rect x="23" y="14" width="1" height="4" fill={hair.shade} />
        </>
      )}

      {/* Eyebrows */}
      <rect x="11" y="11" width="4" height="1" fill={hair.shade} />
      <rect x="17" y="11" width="4" height="1" fill={hair.shade} />

      {/* 16-bit Eyes (sclera + iris + glint) */}
      <rect x="11" y="13" width="3" height="2" fill="#FFFFFF" />
      <rect x="12" y="13" width="2" height="2" fill={eyeColor} />
      <rect x="12" y="13" width="1" height="1" fill="#111827" />

      <rect x="18" y="13" width="3" height="2" fill="#FFFFFF" />
      <rect x="18" y="13" width="2" height="2" fill={eyeColor} />
      <rect x="19" y="13" width="1" height="1" fill="#111827" />

      {/* Nose bridge & tip shadow */}
      <rect x="15" y="14" width="1" height="2" fill={skin.light} opacity="0.7" />
      <rect x="16" y="15" width="1" height="2" fill={skin.shade} />
      <rect x="15" y="16" width="2" height="1" fill={skin.deep} opacity="0.55" />

      {/* Facial Hair */}
      {facialHair === 3 && (
        <>
          <rect x="13" y="19" width="6" height="2" fill={hair.base} opacity="0.55" />
          <rect x="14" y="17" width="4" height="1" fill={hair.base} opacity="0.45" />
        </>
      )}
      {facialHair === 4 && (
        <>
          <rect x="10" y="16" width="2" height="4" fill={hair.base} opacity="0.85" />
          <rect x="20" y="16" width="2" height="4" fill={hair.base} opacity="0.85" />
          <rect x="11" y="19" width="10" height="2" fill={hair.base} opacity="0.9" />
          <rect x="13" y="21" width="6" height="1" fill={hair.shade} />
          <rect x="13" y="17" width="6" height="1" fill={hair.base} opacity="0.75" />
        </>
      )}

      {/* Expressions */}
      {expression === 0 && (
        <>
          <rect x="14" y="18" width="4" height="1" fill="#8A3B2E" />
          <rect x="13" y="17" width="1" height="1" fill="#8A3B2E" opacity="0.6" />
          <rect x="18" y="17" width="1" height="1" fill="#8A3B2E" opacity="0.6" />
        </>
      )}
      {expression === 1 && <rect x="13" y="18" width="6" height="1" fill="#6E3B30" />}
      {expression === 2 && (
        <>
          <rect x="13" y="18" width="6" height="1" fill="#FFFFFF" />
          <rect x="14" y="19" width="4" height="1" fill="#991B1B" />
        </>
      )}
      {expression === 3 && (
        <>
          <rect x="14" y="18" width="4" height="1" fill="#7C3228" />
          <rect x="18" y="17" width="1" height="1" fill="#7C3228" />
        </>
      )}
    </svg>
  );
};
