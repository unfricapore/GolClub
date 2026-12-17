import React from 'react';
import { DRAFT_SPRITES } from '../../config/draftBalance';

interface SpriteIconProps {
  size?: number;
  className?: string;
  alt?: string;
}

export const RookieSealBadge: React.FC<SpriteIconProps> = ({
  size = 20,
  className = '',
  alt = 'Rookie del Draft',
}) => (
  <img
    src={DRAFT_SPRITES.badgeRookieSeal}
    alt={alt}
    width={size}
    height={size}
    draggable={false}
    decoding="async"
    style={{ width: size, height: size, imageRendering: 'pixelated' }}
    className={`inline-block shrink-0 object-contain select-none ${className}`}
  />
);

export const DraftLockBadge: React.FC<SpriteIconProps> = ({
  size = 20,
  className = '',
  alt = 'Protegido Draft (intransferible 1 temporada)',
}) => (
  <img
    src={DRAFT_SPRITES.badgeDraftLock}
    alt={alt}
    width={size}
    height={size}
    draggable={false}
    decoding="async"
    style={{ width: size, height: size, imageRendering: 'pixelated' }}
    className={`inline-block shrink-0 object-contain select-none ${className}`}
  />
);

export const RookieContractBadge: React.FC<SpriteIconProps> = ({
  size = 20,
  className = '',
  alt = 'Contrato Rookie (50% salario)',
}) => (
  <img
    src={DRAFT_SPRITES.badgeRookieContract}
    alt={alt}
    width={size}
    height={size}
    draggable={false}
    decoding="async"
    style={{ width: size, height: size, imageRendering: 'pixelated' }}
    className={`inline-block shrink-0 object-contain select-none ${className}`}
  />
);

export const DraftStarBadge: React.FC<SpriteIconProps> = ({
  size = 18,
  className = '',
  alt = 'Estrella de Draft',
}) => (
  <img
    src={DRAFT_SPRITES.badgeDraftStar}
    alt={alt}
    width={size}
    height={size}
    draggable={false}
    decoding="async"
    style={{ width: size, height: size, imageRendering: 'pixelated' }}
    className={`inline-block shrink-0 object-contain select-none ${className}`}
  />
);

interface DraftPickBadgeProps {
  pickNumber: number;
  size?: number;
  className?: string;
}

/**
 * Relative 26–32 px laurel wreath badge (`badge-draft-pick.webp`) with centered `#N`
 * in Barlow Condensed ExtraBold `#FEF9C3` directly over the dark-green inner circle.
 */
export const DraftPickBadge: React.FC<DraftPickBadgeProps> = ({
  pickNumber,
  size = 30,
  className = '',
}) => {
  const fontSize = pickNumber >= 10 ? Math.round(size * 0.34) : Math.round(size * 0.39);
  return (
    <span
      title={`Pick #${pickNumber} del Draft`}
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
    >
      <img
        src={DRAFT_SPRITES.badgeDraftPick}
        alt={`Pick #${pickNumber}`}
        width={size}
        height={size}
        draggable={false}
        decoding="async"
        style={{ imageRendering: 'pixelated' }}
        className="w-full h-full object-contain pointer-events-none"
      />
      <span
        style={{
          fontSize: `${fontSize}px`,
          color: '#FEF9C3',
          textShadow: '0 1px 0 #0B140F, 0 0 2px #0B140F',
          transform: 'translateY(-4%)',
        }}
        className="absolute inset-0 flex items-center justify-center font-display font-extrabold leading-none tracking-tight tabular-nums pointer-events-none"
      >
        #{pickNumber}
      </span>
    </span>
  );
};
