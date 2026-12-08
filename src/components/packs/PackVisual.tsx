import React, { useState } from 'react';
import type { Club, PackType, Player } from '../../types/game';
import {
  getPackSpritePaths,
  PACK_DEFINITIONS,
  TIER_REVEAL_VISUALS,
} from '../../config/packBalance';
import { CountryFlag } from '../CountryFlag';
import { PlayerAvatar } from '../PlayerAvatar';

interface ClosedPackVisualProps {
  packType: PackType;
  height?: number;
  floating?: boolean;
  sheen?: boolean;
  className?: string;
}

const CLOSED_PACK_METRICS: Readonly<
  Record<
    PackType,
    {
      nativeWidth: number;
      nativeHeight: number;
      ribbon: {
        topPct: number;
        leftPct: number;
        widthPct: number;
        heightPct: number;
        textColor: string;
        bevelShadow: string;
        fontHeightRatio: number;
      } | null;
    }
  >
> = {
  // Basic pack already has a printed ★ centered inside its bronze ribbon — keep ribbon clean
  basic: {
    nativeWidth: 204,
    nativeHeight: 280,
    ribbon: null,
  },
  // Measured interior gold ribbon box in pack-elite-closed.webp (206x280): y=175..207, x=31..174
  elite: {
    nativeWidth: 206,
    nativeHeight: 280,
    ribbon: {
      topPct: 62.5,
      leftPct: 15.05,
      widthPct: 69.9,
      heightPct: 11.79,
      textColor: '#2A1804',
      bevelShadow: '0 1px 0 rgba(254, 240, 138, 0.45)',
      fontHeightRatio: 0.58,
    },
  },
  franchise: {
    nativeWidth: 206,
    nativeHeight: 280,
    ribbon: {
      topPct: 62.5,
      leftPct: 15.05,
      widthPct: 69.9,
      heightPct: 11.79,
      textColor: '#2A1804',
      bevelShadow: '0 1px 0 rgba(254, 240, 138, 0.45)',
      fontHeightRatio: 0.52,
    },
  },
  // Measured interior cyan ribbon box in pack-legendary-closed.webp (202x280): y=180..212, x=32..172
  legendary: {
    nativeWidth: 202,
    nativeHeight: 280,
    ribbon: {
      topPct: 64.29,
      leftPct: 15.84,
      widthPct: 69.8,
      heightPct: 11.79,
      textColor: '#0B1E36',
      bevelShadow: '0 1px 0 rgba(224, 247, 255, 0.5)',
      fontHeightRatio: 0.44,
    },
  },
};

/**
 * Renders an extracted 32-bit pixel-art closed pack sprite with its dynamic ribbon label
 * (`ÉLITE`, `INSIGNIA`, `LEGENDARIO`) aligned to the measured pixel rectangle of the ribbon
 * inside the same transform container (leaving Basic pack's printed ★ untouched).
 */
export const ClosedPackVisual: React.FC<ClosedPackVisualProps> = ({
  packType,
  height = 160,
  floating = false,
  sheen = true,
  className = '',
}) => {
  const def = PACK_DEFINITIONS[packType];
  const sprites = getPackSpritePaths(packType);
  const metrics = CLOSED_PACK_METRICS[packType];
  const width = Math.round((height * metrics.nativeWidth) / metrics.nativeHeight);
  const ribbon = metrics.ribbon;
  const ribbonFontSize = ribbon
    ? Math.max(7, Math.round(height * (ribbon.heightPct / 100) * ribbon.fontHeightRatio))
    : 0;

  return (
    <div
      style={{ width: `${width}px`, height: `${height}px` }}
      className={`relative inline-flex items-center justify-center select-none ${
        floating ? 'pack-float' : ''
      } ${className}`}
    >
      <img
        src={sprites.closed}
        alt={def.name}
        width={width}
        height={height}
        draggable={false}
        decoding="async"
        style={{ imageRendering: 'auto' }}
        className="w-full h-full object-fill pointer-events-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]"
      />

      {/* Dynamic ribbon text locked to measured interior rectangle of the pack ribbon */}
      {ribbon && (
        <div
          style={{
            top: `${ribbon.topPct}%`,
            left: `${ribbon.leftPct}%`,
            width: `${ribbon.widthPct}%`,
            height: `${ribbon.heightPct}%`,
          }}
          className="absolute flex items-center justify-center text-center pointer-events-none px-0.5"
        >
          <span
            style={{
              fontSize: `${ribbonFontSize}px`,
              color: ribbon.textColor,
              textShadow: ribbon.bevelShadow,
            }}
            className="font-card font-bold uppercase tracking-[0.06em] leading-none whitespace-nowrap"
          >
            {def.ribbonLabel}
          </span>
        </div>
      )}

      {/* Diagonal foil sheen masked cleanly to the exact closed pack sprite silhouette */}
      {sheen && (
        <div
          aria-hidden="true"
          style={{
            maskImage: `url(${sprites.closed})`,
            WebkitMaskImage: `url(${sprites.closed})`,
            maskSize: '100% 100%',
            WebkitMaskSize: '100% 100%',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
          }}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="pack-sheen-bar absolute left-0 -inset-y-10 w-[44%] bg-gradient-to-r from-transparent via-white/85 to-transparent" />
        </div>
      )}
    </div>
  );
};

interface PixelMetallicTextProps {
  text: string | number;
  gradient: string;
  fontSize: number;
  strokeWidth?: number;
  className?: string;
}

/**
 * 2-layer crisp outer-stroked metallic text renderer:
 * - Underlay: clean outer stroke (`paint-order: stroke fill`) + short 2px bottom shadow in `#14201A`
 * - Overlay: metallic tier gradient clipped cleanly to glyphs so stroke NEVER invades letter interiors
 */
const PixelMetallicText: React.FC<PixelMetallicTextProps> = ({
  text,
  gradient,
  fontSize,
  strokeWidth = 3,
  className = '',
}) => (
  <span
    className={`relative inline-block leading-none ${className}`}
    style={{ fontSize: `${fontSize}px` }}
  >
    <span
      aria-hidden="true"
      className="select-none"
      style={{
        color: '#14201A',
        WebkitTextStroke: `${strokeWidth}px #14201A`,
        paintOrder: 'stroke fill',
        textShadow: '0 2px 0 #14201A',
      }}
    >
      {text}
    </span>
    <span
      className="absolute inset-0 select-none"
      style={{
        backgroundImage: gradient,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
      }}
    >
      {text}
    </span>
  </span>
);

interface RevealedPlayerCardProps {
  player: Player;
  club: Club;
  width?: number;
  interactiveTilt?: boolean;
  className?: string;
}

/**
 * Strict 4-layer revealed player card (homogeneous 32-bit pixel-art composition):
 * - Layer 1 (aura/particles): rendered behind by parent modal
 * - Layer 2: extracted `card-frame-{tier}.webp` (239x317 exact aspect ratio, zero white fringe)
 * - Layer 3: dead-center frameless `<PlayerAvatar />` (natural colors) + centered large flag
 * - Layer 4: corner OVR/POS shield badge (`Chakra Petch` Bold 700), vertically & horizontally
 *   centered player name inside the measured front ribbon box (`top: 81.1%, height: 13.5%`),
 *   and full-card diagonal foil sheen masked strictly to the sprite alpha silhouette.
 */
export const RevealedPlayerCard: React.FC<RevealedPlayerCardProps> = ({
  player,
  club,
  width = 236,
  interactiveTilt = true,
  className = '',
}) => {
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  // Match the exact 239x317 native sprite aspect ratio so coordinates & CSS mask align 1:1
  const height = Math.round((width * 317) / 239);
  const visuals = TIER_REVEAL_VISUALS[player.tier];

  const avatarSize = Math.round(width * 0.54);
  const ovrFontSize = Math.round(width * 0.118);
  const posFontSize = Math.max(11, Math.round(width * 0.052));
  const flagWidth = Math.max(34, Math.round(width * 0.168));

  // Crisp Chakra Petch Bold sizing proportional to ribbon height, scaling smoothly for long names
  const nameLen = Math.max(1, player.name.trim().length);
  const maxRibbonFont = Math.round(width * 0.078);
  const innerRibbonWidthPx = width * 0.71 - 10;
  const fittedRibbonFont =
    nameLen <= 14
      ? maxRibbonFont
      : Math.floor(innerRibbonWidthPx / Math.max(10, nameLen * 0.59));
  const ribbonNameFontSize = Math.max(11, Math.min(maxRibbonFont, fittedRibbonFont));

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactiveTilt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 10, ry: nx * 12 });
  };

  const handleMouseLeave = () => {
    if (!interactiveTilt) return;
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        transform: `perspective(820px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transition: 'transform 180ms ease-out',
      }}
      className={`relative select-none ${className}`}
    >
      {/* LAYER 2: Extracted Pixel-Art Tier Frame (exact 239x317 ratio, clean exterior edges) */}
      <img
        src={visuals.frameSrc}
        alt={`Carta ${visuals.label}`}
        width={width}
        height={height}
        draggable={false}
        decoding="async"
        style={{ imageRendering: 'auto' }}
        className="w-full h-full object-fill pointer-events-none drop-shadow-[0_14px_30px_rgba(0,0,0,0.62)]"
      />

      {/* LAYER 3: Dead-center Frameless PlayerAvatar (100% natural colors, exact left-1/2 axis) */}
      <div
        style={{
          top: '21.5%',
          filter: 'drop-shadow(0 4px 6px rgba(11, 20, 15, 0.45))',
        }}
        className="absolute left-1/2 -translate-x-1/2 z-10 pointer-events-none"
      >
        <PlayerAvatar
          seed={player.avatarSeed}
          tier={player.tier}
          primaryColor={club.primaryColor}
          secondaryColor={club.secondaryColor}
          size={avatarSize}
          frameless
        />
      </div>

      {/* LAYER 4A: Dedicated Compact Pixel-Art OVR & Position Badge (top-left corner) */}
      <div
        style={{
          top: '7.5%',
          left: '9.5%',
          minWidth: `${Math.round(width * 0.215)}px`,
          backgroundColor: 'rgba(11, 20, 15, 0.76)',
          border: `2px solid ${visuals.glow}`,
          boxShadow:
            'inset 0 2px 6px rgba(0, 0, 0, 0.55), 0 0 0 2px #14201A, 0 3px 8px rgba(0, 0, 0, 0.45)',
        }}
        className="absolute z-20 flex flex-col items-center justify-center px-1.5 py-1 rounded-[4px] leading-none pointer-events-none"
      >
        <PixelMetallicText
          text={player.ovr}
          gradient={visuals.ovrGradient}
          fontSize={ovrFontSize}
          strokeWidth={2.8}
          className="font-card font-bold tabular-nums tracking-[0.02em]"
        />
        <span
          style={{
            fontSize: `${posFontSize}px`,
            color: visuals.ribbonNameColor,
            textShadow: '0 1px 0 #0B140F',
          }}
          className="mt-1 font-card font-bold tracking-[0.04em] uppercase leading-none"
        >
          {player.position}
        </span>
        {player.isFranchisePlayer && (
          <span
            title="Jugador Insignia"
            style={{
              fontSize: `${Math.max(11, Math.round(width * 0.054))}px`,
              textShadow: '0 1px 0 #14201A',
            }}
            className="mt-0.5 leading-none text-[#FEF08A]"
          >
            ★
          </span>
        )}
      </div>

      {/* LAYER 4B: Larger Nationality Flag dead-center below the portrait (exact left-1/2 axis) */}
      <div
        style={{ top: '65.8%' }}
        className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none"
      >
        <div
          style={{
            border: '2px solid #14201A',
            boxShadow: '0 2px 5px rgba(11, 20, 15, 0.55)',
            backgroundColor: '#14201A',
          }}
          className="inline-flex rounded-[2px] overflow-hidden"
        >
          <CountryFlag
            code={player.nationality}
            size={flagWidth}
            showTooltip={false}
            className="!rounded-none !ring-0"
          />
        </div>
      </div>

      {/* LAYER 4C: Player Full Name centered mathematically inside the measured front ribbon box */}
      <div
        style={{ top: '81.1%', height: '13.5%', left: '14.5%', right: '14.5%' }}
        className="absolute z-20 flex items-center justify-center text-center pointer-events-none px-1"
      >
        <span
          style={{
            fontSize: `${ribbonNameFontSize}px`,
            color: visuals.ribbonNameColor,
            WebkitTextStroke: '3px #14201A',
            paintOrder: 'stroke fill',
            textShadow: '0 2px 0 #14201A',
          }}
          className="font-card font-bold leading-none tracking-[0.01em] whitespace-nowrap"
        >
          {player.name}
        </span>
      </div>

      {/* LAYER 4D: Full-card diagonal foil sheen masked strictly to the frame+ribbon sprite alpha */}
      <div
        aria-hidden="true"
        style={{
          maskImage: `url(${visuals.frameSrc})`,
          WebkitMaskImage: `url(${visuals.frameSrc})`,
          maskSize: '100% 100%',
          WebkitMaskSize: '100% 100%',
          maskRepeat: 'no-repeat',
          WebkitMaskRepeat: 'no-repeat',
        }}
        className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
      >
        <div className="pack-sheen-bar absolute left-0 -inset-y-12 w-[46%] bg-gradient-to-r from-transparent via-white/85 to-transparent" />
      </div>
    </div>
  );
};
