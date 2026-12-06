import React, { useId } from 'react';
import type { ClubCrestConfig, CrestPattern, CrestShape } from '../types/game';
import {
  resolveAccentHex,
  sanitizeClubCrestConfig,
} from '../engine/crestCatalog';
import {
  CREST_SHAPE_GEOMETRY,
  renderCrestPattern,
  renderCrown,
  renderEmblem,
  renderLaurelFrame,
  renderStarsArc,
  renderWingsFrame,
} from './crestSvgData';

export interface ClubCrestProps {
  primaryColor: string;
  secondaryColor: string;
  shortName: string;
  /** Full modular crest configuration (preferred) */
  crest?: Partial<ClubCrestConfig> | null;
  /** Legacy fallback props kept for retrocompatibility */
  crestShape?: CrestShape;
  crestPattern?: CrestPattern;
  size?: number;
  className?: string;
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 0.2;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function getContrastRatio(hexA: string, hexB: string): number {
  const lA = getRelativeLuminance(hexA);
  const lB = getRelativeLuminance(hexB);
  const light = Math.max(lA, lB);
  const dark = Math.min(lA, lB);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Procedural modular SVG Football Club Crest engine.
 * - Fixed 6-layer z-order (outer frame -> clipped fill+pattern -> borders -> emblem -> banner+monogram -> crown+stars)
 * - Automatic anti-overlap layout for Crown+Stars and Banner+Emblem
 * - Adaptive viewBox so crowns, stars, wings, laurels and ribbons are never clipped
 * - Smart detail simplification at small table sizes (size <= 24px)
 */
export const ClubCrest: React.FC<ClubCrestProps> = ({
  primaryColor,
  secondaryColor,
  shortName,
  crest,
  crestShape,
  crestPattern,
  size = 32,
  className = '',
}) => {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `gc_clip_${rawId}`;

  const cfg = sanitizeClubCrestConfig(crest, crestShape, crestPattern);
  const geom = CREST_SHAPE_GEOMETRY[cfg.shape];
  const isTiny = size <= 24;

  const accentHex = resolveAccentHex(cfg.accentColor, secondaryColor);
  const accentLum = getRelativeLuminance(accentHex);
  const primaryLum = getRelativeLuminance(primaryColor);
  const secondaryLum = getRelativeLuminance(secondaryColor);

  // Dark / light outline for crisp contrast of ornaments and borders
  const darkInk = '#0D1712';
  const lightInk = '#F8FAFC';
  // When accent is black, lift fill slightly to deep gunmetal with crisp light rim so crowns/stars stay clear in Dark Mode
  const effectiveAccentFill = cfg.accentColor === 'black' ? '#1E293B' : accentHex;
  const ornamentOutline = accentLum < 0.22 ? '#CBD5E1' : darkInk;

  // Determine whether we need the wide padded viewBox (ornaments/frames/protruding ribbons)
  const effectiveFrame =
    cfg.frame === 'laurel' && geom.hasBuiltInLaurel
      ? 'none'
      : cfg.frame === 'wings' && geom.hasBuiltInWings
      ? 'none'
      : cfg.frame;

  const hasProtrudingRibbon =
    cfg.textBanner === 'ribbon' || Boolean(geom.hasBuiltInRibbon);
  const hasTopOrnaments = !isTiny && (cfg.crown !== 'none' || cfg.stars > 0);
  const hasWideOrnaments =
    !isTiny &&
    (effectiveFrame !== 'none' || Boolean(geom.needsWideViewBox) || hasProtrudingRibbon);

  // Adaptive viewBox: wide padded when ornaments exist; tighter when clean compact shield
  let viewBox = '-8 -8 116 116';
  if (hasTopOrnaments || hasWideOrnaments) {
    viewBox = '-26 -35 152 148';
  } else if (isTiny && (geom.hasBuiltInWings || geom.hasBuiltInLaurel || geom.hasBuiltInRibbon)) {
    viewBox = '-18 -12 136 128';
  }

  const label = (shortName ?? '').trim().slice(0, 3).toUpperCase();
  const showLabel = label.length > 0;

  // Smart club-harmonized banner colors (never turns into a harsh black bar on light primaries like White+Orange!)
  const isLightPrimary = primaryLum >= 0.45;
  const isLightSecondary = secondaryLum >= 0.55;
  let bannerFill: string;
  let safeBannerText: string;

  if (!isLightPrimary) {
    // Rich/dark primary -> crisp white/ivory banner with primary-colored lettering (RBB / EST style)
    bannerFill = '#F8FAFC';
    safeBannerText =
      getContrastRatio(bannerFill, primaryColor) >= 3.5 ? primaryColor : '#111E17';
  } else if (!isLightSecondary) {
    // Light primary (e.g. White/Yellow/Silver) + saturated/dark secondary (e.g. Orange/Blue/Red) -> use secondaryColor!
    bannerFill = secondaryColor;
    safeBannerText =
      getContrastRatio(bannerFill, '#F8FAFC') >= getContrastRatio(bannerFill, '#111E17')
        ? '#F8FAFC'
        : '#111E17';
  } else {
    // Both primary & secondary are very light -> clean slate-navy club banner with crisp white lettering
    bannerFill = '#1E293B';
    safeBannerText = '#F8FAFC';
  }

  // For capsule / diagonal banners: rich dark club tone (or secondary when primary is light) with bright legible text
  const sleekDarkBg = !isLightPrimary
    ? '#141E1A'
    : !isLightSecondary
    ? secondaryColor
    : '#1E293B';
  const sleekTextColor =
    getContrastRatio(sleekDarkBg, accentHex) >= 4.0
      ? accentHex
      : getContrastRatio(sleekDarkBg, '#F8FAFC') >= getContrastRatio(sleekDarkBg, '#111E17')
      ? '#F8FAFC'
      : '#111E17';

  // For top_chief banner: sits in the top band of the shield (SOL & MAR style)
  const chiefFill = primaryColor;
  const chiefTextColor =
    getContrastRatio(chiefFill, accentHex) >= 3.6
      ? accentHex
      : primaryLum < 0.45
      ? '#F8FAFC'
      : getContrastRatio(chiefFill, secondaryColor) >= 3.6
      ? secondaryColor
      : '#111E17';

  // For 'none' banner (Sin Banda): bold monogram with thick stroke outline (COR & FOR style)
  const rawNoneFill =
    getContrastRatio(primaryColor, '#F8FAFC') >= getContrastRatio(primaryColor, '#111827')
      ? '#F8FAFC'
      : '#111827';
  const noneTextFill =
    cfg.pattern === 'solid' || cfg.pattern === 'chevron' || cfg.pattern === 'sash_inv'
      ? primaryLum < 0.42
        ? '#F8FAFC'
        : '#111827'
      : rawNoneFill;
  const noneTextStroke = getRelativeLuminance(noneTextFill) > 0.5 ? '#0B140F' : '#F8FAFC';

  // Emblem fill & outline: always pops cleanly over stripes/checkers with bold contrast
  const emblemFill =
    cfg.emblem === 'ball'
      ? !isLightPrimary
        ? primaryColor
        : !isLightSecondary
        ? secondaryColor
        : '#1E293B'
      : cfg.accentColor === 'black'
      ? isLightPrimary
        ? '#1E293B'
        : '#F8FAFC'
      : getContrastRatio(primaryColor, accentHex) >= 2.8
      ? accentHex
      : primaryLum < 0.45
      ? '#F8FAFC'
      : '#1E293B';
  const emblemOutline = getRelativeLuminance(emblemFill) > 0.42 ? darkInk : lightInk;

  // Anti-overlap auto-positioning for Emblem + Monogram (generous readable scale!)
  const hasEmblem = !isTiny && cfg.emblem !== 'none';
  let emblemX = 50;
  let emblemY = 54;
  let emblemScale = 1.05;

  if (hasEmblem) {
    if (!showLabel) {
      emblemY = geom.centerY ?? 50;
      emblemScale = 1.15;
    } else if (cfg.textBanner === 'top_chief') {
      // Siglas occupy top chief (y 8..32), emblem gets the spacious middle-lower zone (SOL / MAR)
      emblemY = 62;
      emblemScale = 1.05;
    } else if (cfg.textBanner === 'none') {
      // Emblem sits in upper third, monogram below center (FOR style)
      emblemY = 28;
      emblemScale = 0.78;
    } else if (cfg.textBanner === 'diagonal') {
      // Diagonal ribbon cuts center -> emblem sits cleanly above (REY style)
      emblemY = 25;
      emblemScale = 0.74;
    } else if (geom.hasBuiltInRibbon && cfg.textBanner === 'ribbon') {
      // Ribbon wraps bottom third -> emblem sits cleanly in center-upper shield
      emblemY = 44;
      emblemScale = 0.96;
    } else if (geom.pointedBottom) {
      // Pointed bottom shapes (diamond / nordic / modern) have more room in upper third
      emblemY = 25;
      emblemScale = 0.74;
    } else {
      // Standard banners occupy center -> emblem sits neatly in lower third
      emblemY = 74;
      emblemScale = 0.76;
    }
  }

  // Font sizing tuned for 2 vs 3 chars and banner type
  const baseFontSize = label.length <= 2 ? 22 : 19;

  // Outer stroke slightly thicker at tiny sizes so silhouette reads clearly in standings tables
  const outerStrokeWidth = isTiny ? 5.2 : 3.8;
  const effectiveOuterStroke =
    cfg.accentColor === 'black' ? '#334155' : accentHex;

  // Render the integrated bottom scroll ribbon for `ribbon_shield` (#20)
  const renderBuiltInBottomRibbon = (withText: boolean) => (
    <g>
      {/* Left & right folded tails */}
      <path
        d="M 10 71 L -4 79 L 5 84 L 2 92 L 20 84 Z"
        fill={bannerFill}
        stroke={effectiveOuterStroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M 90 71 L 104 79 L 95 84 L 98 92 L 80 84 Z"
        fill={bannerFill}
        stroke={effectiveOuterStroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Main curved lower scroll */}
      <path
        d="M 10 70 Q 50 86 90 70 L 87 86 Q 50 101 13 86 Z"
        fill={bannerFill}
        stroke={effectiveOuterStroke}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {withText && showLabel && (
        <text
          x="50"
          y="87"
          textAnchor="middle"
          fill={safeBannerText}
          fontFamily="'Barlow Condensed', sans-serif"
          fontWeight="800"
          fontSize={label.length <= 2 ? 15 : 13.5}
          letterSpacing="1"
        >
          {label}
        </text>
      )}
    </g>
  );

  // Render Text Banner + Monogram (Layer 5)
  const renderBannerAndMonogram = () => {
    if (!showLabel) {
      return geom.hasBuiltInRibbon ? renderBuiltInBottomRibbon(false) : null;
    }

    // If shape is `ribbon_shield` (#20) and user chose `ribbon`, merge them cleanly into one ribbon
    if (geom.hasBuiltInRibbon && cfg.textBanner === 'ribbon') {
      return renderBuiltInBottomRibbon(true);
    }

    const builtInRibbonUnderlay = geom.hasBuiltInRibbon ? renderBuiltInBottomRibbon(false) : null;

    switch (cfg.textBanner) {
      case 'horizontal':
        return (
          <g>
            {builtInRibbonUnderlay}
            <rect
              x="4"
              y="38"
              width="92"
              height="24"
              rx="2"
              fill={bannerFill}
              stroke={effectiveOuterStroke}
              strokeWidth={isTiny ? 2.8 : 2.3}
            />
            <text
              x="50"
              y="56.5"
              textAnchor="middle"
              fill={safeBannerText}
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize={baseFontSize}
              letterSpacing="1.2"
            >
              {label}
            </text>
          </g>
        );

      case 'ribbon':
        return (
          <g>
            {builtInRibbonUnderlay}
            {/* Folded swallowtail ribbon ends (RBB style) */}
            {!isTiny && (
              <>
                <path
                  d="M 10 47 L -10 53 L -2 61 L -8 70 L 14 63 Z"
                  fill={bannerFill}
                  stroke={effectiveOuterStroke}
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <path
                  d="M 90 47 L 110 53 L 102 61 L 108 70 L 86 63 Z"
                  fill={bannerFill}
                  stroke={effectiveOuterStroke}
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                {/* Fold shadow triangles */}
                <polygon points="10,60 17,64 14,56" fill={darkInk} opacity="0.35" />
                <polygon points="90,60 83,64 86,56" fill={darkInk} opacity="0.35" />
              </>
            )}
            {/* Arched central scroll */}
            <path
              d="M 8 42 Q 50 30 92 42 L 89 63 Q 50 51 11 63 Z"
              fill={bannerFill}
              stroke={effectiveOuterStroke}
              strokeWidth={isTiny ? 2.8 : 2.4}
              strokeLinejoin="round"
            />
            <text
              x="50"
              y="54.5"
              textAnchor="middle"
              fill={safeBannerText}
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize={baseFontSize}
              letterSpacing="1.1"
            >
              {label}
            </text>
          </g>
        );

      case 'diagonal':
        return (
          <g>
            {builtInRibbonUnderlay}
            <g transform="rotate(-17 50 52)">
              <rect
                x="1"
                y="40"
                width="98"
                height="24"
                rx="2"
                fill={sleekDarkBg}
                stroke={effectiveOuterStroke}
                strokeWidth={isTiny ? 2.8 : 2.3}
              />
              <text
                x="50"
                y="58.5"
                textAnchor="middle"
                fill={sleekTextColor}
                fontFamily="'Barlow Condensed', sans-serif"
                fontWeight="800"
                fontSize={baseFontSize}
                letterSpacing="1.3"
              >
                {label}
              </text>
            </g>
          </g>
        );

      case 'capsule':
        return (
          <g>
            {builtInRibbonUnderlay}
            <rect
              x="12"
              y="37.5"
              width="76"
              height="25"
              rx="12.5"
              fill={sleekDarkBg}
              stroke={effectiveOuterStroke}
              strokeWidth={isTiny ? 3 : 2.5}
            />
            <text
              x="50"
              y="56.5"
              textAnchor="middle"
              fill={sleekTextColor}
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize={baseFontSize}
              letterSpacing="1.3"
            >
              {label}
            </text>
          </g>
        );

      case 'top_chief':
        return (
          <g>
            {builtInRibbonUnderlay}
            <text
              x="50"
              y="28.5"
              textAnchor="middle"
              fill={chiefTextColor}
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize={label.length <= 2 ? 19 : 16.5}
              letterSpacing="1.2"
            >
              {label}
            </text>
          </g>
        );

      case 'none': {
        const textY = hasEmblem ? 65 : (geom.centerY ?? 50) + 9;
        const noneSize = isTiny
          ? label.length <= 2
            ? 26
            : 23
          : hasEmblem
          ? label.length <= 2
            ? 27
            : 24
          : label.length <= 2
          ? 31
          : 27;
        return (
          <g>
            {builtInRibbonUnderlay}
            <text
              x="50"
              y={textY}
              textAnchor="middle"
              fill={noneTextFill}
              stroke={noneTextStroke}
              strokeWidth={isTiny ? 5.5 : 5}
              strokeLinejoin="round"
              paintOrder="stroke"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize={noneSize}
              letterSpacing="1.2"
            >
              {label}
            </text>
          </g>
        );
      }
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      className={`shrink-0 select-none ${className}`}
      aria-label={`Escudo ${label || 'club'}`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={geom.outerPath} />
        </clipPath>
      </defs>

      {/* LAYER 1: Outer Frame (Laurel or Wings, skipped at tiny sizes except built-in silhouette) */}
      {!isTiny && geom.hasBuiltInLaurel && renderLaurelFrame(effectiveAccentFill, ornamentOutline, true)}
      {!isTiny && effectiveFrame === 'laurel' && renderLaurelFrame(effectiveAccentFill, ornamentOutline, false)}
      {!isTiny && effectiveFrame === 'wings' && renderWingsFrame(effectiveAccentFill, ornamentOutline)}

      {/* LAYER 2: Base Fill + Interior Pattern (strictly clipped to shape) */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="-20" y="-12" width="140" height="124" fill={primaryColor} />
        {renderCrestPattern(cfg.pattern, primaryColor, secondaryColor, effectiveOuterStroke)}
        {/* Top Chief band sits under the outer border so borders wrap cleanly (SOL / MAR style) */}
        {showLabel && cfg.textBanner === 'top_chief' && (
          <g>
            <rect x="-20" y="-10" width="140" height="44" fill={chiefFill} />
            <line
              x1="-15"
              y1="34"
              x2="115"
              y2="34"
              stroke={effectiveOuterStroke}
              strokeWidth={isTiny ? 3.5 : 2.8}
            />
          </g>
        )}
        {/* Subtle top-left glass gloss for depth */}
        <path d="M -10 -5 L 110 -5 L 110 24 Q 50 38 -10 24 Z" fill="#FFFFFF" opacity="0.09" />
      </g>

      {/* LAYER 3: Outer Border + Optional Inner Double Border */}
      <path
        d={geom.outerPath}
        fill="none"
        stroke={ornamentOutline}
        strokeWidth={outerStrokeWidth + 1.6}
        strokeLinejoin="round"
        opacity="0.45"
      />
      <path
        d={geom.outerPath}
        fill="none"
        stroke={effectiveOuterStroke}
        strokeWidth={outerStrokeWidth}
        strokeLinejoin="round"
      />
      {cfg.doubleBorder && !isTiny && (
        <path
          d={geom.innerPath}
          fill="none"
          stroke={effectiveOuterStroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
          opacity="0.72"
        />
      )}

      {/* LAYER 4: Interior Emblem (auto-positioned, hidden at tiny sizes) */}
      {hasEmblem && (
        <g clipPath={`url(#${clipId})`}>
          <g transform={`translate(${emblemX}, ${emblemY}) scale(${emblemScale})`}>
            {renderEmblem(cfg.emblem, emblemFill, emblemOutline)}
          </g>
        </g>
      )}

      {/* LAYER 5: Text Banner + Monogram */}
      {renderBannerAndMonogram()}

      {/* LAYER 6: Top Ornaments (Crown + Stars Arc, hidden at tiny sizes) */}
      {!isTiny && renderCrown(cfg.crown, geom.topAnchorY, effectiveAccentFill, ornamentOutline)}
      {!isTiny && renderStarsArc(cfg.stars, cfg.crown, geom.topAnchorY, effectiveAccentFill, ornamentOutline)}
    </svg>
  );
};
