import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ActiveConsumableEffect, ConsumableItem } from '../../types/game';
import {
  CONSUMABLE_DEF_MAP,
  CONSUMABLE_RARITY_META,
  CONSUMABLE_STAT_SHORT_LABELS,
  getConsumableDisplayLabels,
} from '../../config/consumableBalance';

// ============================================================================
// MEASURED SPRITE METRICS (from final extracted WebPs in public/consumables/)
// ============================================================================
// pack-consumable-closed.webp: 230x340
//   Ribbon interior: top 59.12%, left 17.39%, width 64.78%, height 8.82%
// consumable-frame-{tier}.webp: 247x360
//   Octagonal medallion: top 16.67%, left 26.0%, width 47.8%, height 33.3%
//   Horizontal ribbon:   top 57.9%,  left 6.9%,  width 86.2%, height 8.7%
//   Lower dark panel:    top 67.2%,  height 27.5%

export const CONSUMABLE_PACK_SPRITES = {
  closed: '/consumables/pack-consumable-closed.webp',
  left: '/consumables/pack-consumable-left.webp',
  right: '/consumables/pack-consumable-right.webp',
} as const;

/**
 * Minimalist two-cards icon matching Lucide's 24x24 stroke aesthetic for all consumable buttons/tabs.
 */
export const ConsumableCardsIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* Back card slightly tilted behind the front card */}
    <path d="M10 5.5 5.8 6.6Q4.0 7.1 4.4 8.6l2.7 9.9Q7.5 20.0 9.1 19.6l.9-.25" />
    {/* Upright front card */}
    <rect x="10" y="3.5" width="10.5" height="16.5" rx="2" />
  </svg>
);

interface ClosedConsumablePackVisualProps {
  height?: number;
  floating?: boolean;
  sheen?: boolean;
  className?: string;
}

/**
 * Reusable 32-bit pixel-art Closed Consumable Pack sprite with `CONSUMIBLES` centered
 * mathematically in Chakra Petch Bold 700 (`#2A1804`) inside its measured empty gold ribbon.
 */
export const ClosedConsumablePackVisual: React.FC<ClosedConsumablePackVisualProps> = ({
  height = 140,
  floating = false,
  sheen = true,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const width = Math.round((height * 230) / 340);
  const fontSize = Math.max(6, Math.round(height * 0.0882 * 0.56));
  const fallbackIconSize = Math.max(14, Math.round(width * 0.42));

  return (
    <div
      style={{ width: `${width}px`, height: `${height}px` }}
      className={`relative inline-flex items-center justify-center select-none shrink-0 overflow-hidden rounded-lg ${
        floating ? 'pack-float' : ''
      } ${className}`}
    >
      {imgFailed ? (
        <div
          aria-label="Sobre de Consumibles"
          className="w-full h-full rounded-lg bg-gradient-to-b from-[#173624] via-[#11261B] to-[#0B1912] border-2 border-[#D4A64A]/85 shadow-[0_6px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(254,240,138,0.28)] flex flex-col items-center justify-start pt-[20%]"
        >
          <span
            style={{ width: `${fallbackIconSize}px`, height: `${fallbackIconSize}px` }}
            className="inline-flex items-center justify-center rounded-md bg-[#0B140F]/70 border border-[#56D382]/50 text-[#56D382]"
          >
            <ConsumableCardsIcon className="w-[70%] h-[70%]" />
          </span>
        </div>
      ) : (
        <img
          src={CONSUMABLE_PACK_SPRITES.closed}
          alt="Sobre de Consumibles"
          width={width}
          height={height}
          draggable={false}
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-fill pointer-events-none pixel-crisp drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
        />
      )}

      {/* Centered "CONSUMIBLES" inside measured gold ribbon box */}
      <div
        style={{
          top: '59.12%',
          left: '17.39%',
          width: '64.78%',
          height: '8.82%',
          ...(imgFailed
            ? {
                background: 'linear-gradient(180deg, #F6D365 0%, #D4A64A 100%)',
                borderRadius: '2px',
              }
            : {}),
        }}
        className="absolute flex items-center justify-center text-center pointer-events-none px-0.5 overflow-hidden"
      >
        <span
          style={{
            fontSize: `${fontSize}px`,
            color: '#2A1804',
            textShadow: '0 1px 0 rgba(254, 240, 138, 0.5)',
          }}
          className="font-card font-bold uppercase tracking-[0.04em] leading-none whitespace-nowrap"
        >
          CONSUMIBLES
        </span>
      </div>

      {/* Masked diagonal foil sheen */}
      {sheen && !imgFailed && (
        <div
          aria-hidden="true"
          style={{
            maskImage: `url(${CONSUMABLE_PACK_SPRITES.closed})`,
            WebkitMaskImage: `url(${CONSUMABLE_PACK_SPRITES.closed})`,
            maskSize: '100% 100%',
            WebkitMaskSize: '100% 100%',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
          }}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="pack-sheen-bar absolute left-0 -inset-y-10 w-[44%] bg-gradient-to-r from-transparent via-white/80 to-transparent" />
        </div>
      )}
    </div>
  );
};

interface ConsumableCardProps {
  consumable: ConsumableItem;
  /** Fixed pixel width; omit to let card fill its parent fluidly keeping exact 247:360 aspect ratio. */
  width?: number;
  selected?: boolean;
  /** Highlights as replacement candidate in Locker Full modal */
  replaceTarget?: boolean;
  /** Enables Layer 1 aura + pixel sparkles (used in pack opening & active selection) */
  showAura?: boolean;
  /** Enables Layer 5 masked diagonal foil sheen */
  showFoil?: boolean;
  onClick?: () => void;
  className?: string;
}

const SPARKLE_POSITIONS = [
  { top: '-6%', left: '12%', delay: '0s', size: 5 },
  { top: '8%', right: '-5%', delay: '0.4s', size: 4 },
  { top: '44%', left: '-6%', delay: '0.8s', size: 4 },
  { bottom: '18%', right: '-6%', delay: '1.1s', size: 5 },
  { bottom: '-4%', left: '24%', delay: '0.6s', size: 4 },
  { top: '-5%', right: '22%', delay: '1.3s', size: 4 },
] as const;

/**
 * Strict 5-layer Pixel-Art Consumable Card (`247×360` native aspect ratio):
 * 1. Layer 1 — Radial Aura & square pixel-art particles in tier color (opening / selected)
 * 2. Layer 2 — Tactical frame (`public/consumables/consumable-frame-{tier}.webp`)
 * 3. Layer 3 — Icon sprite (`public/consumables/icon-{family}-{tier}.webp`) dead-center in octagonal medallion
 * 4. Layer 4 — Dynamic typography (`Chakra Petch` Bold 700 + `paint-order: stroke fill`):
 *      - Top-left compact dark badge (`#111E17`, tier border)
 *      - Centered name in horizontal metal ribbon
 *      - Compact effect pill + discreet category label in lower dark panel
 * 5. Layer 5 — Masked diagonal metallic foil sheen clipped strictly to the frame alpha silhouette
 */
export const ConsumableCard: React.FC<ConsumableCardProps> = ({
  consumable,
  width,
  selected = false,
  replaceTarget = false,
  showAura = false,
  showFoil = true,
  onClick,
  className = '',
}) => {
  const [frameFailed, setFrameFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const labels = getConsumableDisplayLabels(consumable);
  const rarityMeta = CONSUMABLE_RARITY_META[labels.rarity];
  const nameLen = labels.name.length;

  // Fluid ribbon title scaling in container-query inline units (`cqi`) so 105px..240px cards never clip
  const ribbonFontCqi = nameLen >= 19 ? '6.1cqi' : nameLen >= 16 ? '6.7cqi' : nameLen >= 13 ? '7.4cqi' : '8.0cqi';
  const pillLen = labels.effectPill.length;
  const pillFontCqi = pillLen >= 22 ? '4.8cqi' : pillLen >= 18 ? '5.3cqi' : '5.8cqi';

  const outerRingStyle: React.CSSProperties | undefined = selected
    ? {
        filter: 'drop-shadow(0 0 14px rgba(86, 211, 130, 0.85)) drop-shadow(0 10px 18px rgba(0, 0, 0, 0.55))',
      }
    : replaceTarget
      ? {
          filter: 'drop-shadow(0 0 12px rgba(248, 113, 113, 0.85)) drop-shadow(0 8px 16px rgba(0, 0, 0, 0.55))',
        }
      : undefined;

  const WrapperTag = onClick ? 'button' : 'div';

  return (
    <WrapperTag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      style={{
        ...(width ? { width: `${width}px` } : {}),
        aspectRatio: '247 / 360',
        containerType: 'inline-size',
        ...outerRingStyle,
      }}
      className={`relative block w-full select-none text-left transition-all duration-200 ${
        onClick ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#56D382] rounded-xl' : ''
      } ${
        selected
          ? '-translate-y-1.5 scale-[1.04] z-20'
          : replaceTarget
            ? '-translate-y-1 scale-[1.02] z-20'
            : onClick
              ? 'hover:-translate-y-1 hover:scale-[1.02]'
              : ''
      } ${className}`}
    >
      {/* LAYER 1: Radial Aura & Square Pixel-Art Particles */}
      {(showAura || selected) && (
        <div aria-hidden="true" className="pointer-events-none absolute -inset-2 z-0">
          <div
            style={{
              background: selected
                ? 'radial-gradient(circle, rgba(86, 211, 130, 0.42) 0%, rgba(86, 211, 130, 0.14) 55%, transparent 74%)'
                : `radial-gradient(circle, ${rarityMeta.glow}45 0%, ${rarityMeta.glow}18 52%, transparent 74%)`,
            }}
            className="absolute inset-0 rounded-2xl blur-md"
          />
          {SPARKLE_POSITIONS.map((sp, idx) => (
            <span
              key={idx}
              style={{
                ...('top' in sp ? { top: sp.top } : {}),
                ...('bottom' in sp ? { bottom: sp.bottom } : {}),
                ...('left' in sp ? { left: sp.left } : {}),
                ...('right' in sp ? { right: sp.right } : {}),
                width: `${sp.size}px`,
                height: `${sp.size}px`,
                backgroundColor: selected
                  ? idx % 2 === 0
                    ? '#56D382'
                    : rarityMeta.core
                  : rarityMeta.particles[idx % rarityMeta.particles.length],
                animationDelay: sp.delay,
              }}
              className="consumable-pixel-sparkle absolute block"
            />
          ))}
        </div>
      )}

      {/* Selected emerald crisp outline badge behind frame */}
      {selected && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[3px] z-[5] rounded-[10px] border-2 border-[#56D382] shadow-[0_0_16px_rgba(86,211,130,0.65)]"
        />
      )}
      {replaceTarget && !selected && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[3px] z-[5] rounded-[10px] border-2 border-[#F87171] shadow-[0_0_14px_rgba(248,113,113,0.65)]"
        />
      )}

      {/* LAYER 2: Tactical Frame Sprite (100% container, crisp pixel-art) */}
      {frameFailed ? (
        <div
          aria-label={`Marco ${rarityMeta.label}`}
          style={{
            borderColor: rarityMeta.accent,
            background: 'linear-gradient(180deg, #172B20 0%, #0E1B14 64%, #0B140F 100%)',
          }}
          className="relative z-10 w-full h-full rounded-[10px] border-2 shadow-[0_8px_16px_rgba(0,0,0,0.48)] pointer-events-none"
        />
      ) : (
        <img
          src={rarityMeta.frameSrc}
          alt={`Marco ${rarityMeta.label}`}
          draggable={false}
          decoding="async"
          onError={() => setFrameFailed(true)}
          className="relative z-10 w-full h-full object-fill pointer-events-none pixel-crisp drop-shadow-[0_8px_16px_rgba(0,0,0,0.48)]"
        />
      )}

      {/* LAYER 3: Icon Sprite centered mathematically inside the octagonal medallion (~42% width) */}
      <div
        style={{
          top: '16.67%',
          left: '26.0%',
          width: '48.0%',
          height: '33.33%',
        }}
        className="absolute z-20 flex items-center justify-center pointer-events-none overflow-hidden"
      >
        {iconFailed ? (
          <span
            style={{ color: rarityMeta.accent, borderColor: `${rarityMeta.accent}70` }}
            className="w-[74%] h-[74%] rounded-xl bg-[#0B140F]/75 border flex items-center justify-center"
          >
            <ConsumableCardsIcon className="w-[62%] h-[62%]" />
          </span>
        ) : (
          <img
            src={labels.iconSrc}
            alt={labels.name}
            draggable={false}
            decoding="async"
            onError={() => setIconFailed(true)}
            style={{
              filter: 'drop-shadow(0 3px 4px rgba(11, 20, 15, 0.55))',
            }}
            className="w-[84%] h-[84%] object-contain pixel-crisp"
          />
        )}
      </div>

      {/* LAYER 4A: Top-Left Compact Dark Badge (#111E17 + tier border) */}
      <div
        style={{
          top: '6.2%',
          left: '8.5%',
          backgroundColor: '#111E17',
          border: `1.5px solid ${rarityMeta.accent}`,
          boxShadow: '0 2px 5px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
          padding: '1.6cqi 2.8cqi',
        }}
        className="absolute z-30 rounded-[4px] inline-flex items-center justify-center pointer-events-none leading-none"
      >
        <span
          style={{
            fontSize: '5.9cqi',
            color: rarityMeta.core,
            WebkitTextStroke: '1.2px #0B140F',
            paintOrder: 'stroke fill',
          }}
          className="font-card font-bold uppercase tracking-[0.03em] leading-none whitespace-nowrap tabular-nums"
        >
          {labels.badgeText}
        </span>
      </div>

      {/* LAYER 4B: Consumable Name centered mathematically inside the horizontal ribbon */}
      <div
        style={{
          top: '57.9%',
          left: '8.5%',
          width: '83.0%',
          height: '8.7%',
        }}
        className="absolute z-30 flex items-center justify-center text-center pointer-events-none px-[1.5cqi]"
      >
        <span
          style={{
            fontSize: ribbonFontCqi,
            color: rarityMeta.ribbonTextColor,
            textShadow: rarityMeta.ribbonBevelShadow,
          }}
          className="font-card font-bold uppercase tracking-[0.03em] leading-none whitespace-nowrap truncate"
        >
          {labels.name}
        </span>
      </div>

      {/* LAYER 4C: Lower Dark Panel — Effect Pill + Discreet Category Label */}
      <div
        style={{
          top: '67.4%',
          left: '9.5%',
          width: '81.0%',
          height: '26.5%',
        }}
        className="absolute z-30 flex flex-col items-center justify-center gap-[3.2cqi] text-center pointer-events-none px-[1.5cqi]"
      >
        <div
          style={{
            backgroundColor: '#17281F',
            border: `1px solid ${rarityMeta.accent}70`,
            padding: '2.2cqi 3.2cqi',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 2px 4px rgba(0,0,0,0.35)',
          }}
          className="w-full rounded-[5px] flex items-center justify-center"
        >
          <span
            style={{
              fontSize: pillFontCqi,
              color: '#EDF5F0',
            }}
            className="font-mono font-bold uppercase tracking-[0.01em] leading-tight whitespace-nowrap truncate tabular-nums"
          >
            {labels.effectPill}
          </span>
        </div>

        <span
          style={{
            fontSize: '4.6cqi',
            color: '#9AB3A3',
          }}
          className="font-sans font-semibold uppercase tracking-[0.08em] leading-none whitespace-nowrap"
        >
          {labels.categoryLabel}
        </span>
      </div>

      {/* LAYER 5: Masked Diagonal Metallic Foil Sheen (zero horizontal cuts) */}
      {showFoil && !frameFailed && (
        <div
          aria-hidden="true"
          style={{
            maskImage: `url(${rarityMeta.frameSrc})`,
            WebkitMaskImage: `url(${rarityMeta.frameSrc})`,
            maskSize: '100% 100%',
            WebkitMaskSize: '100% 100%',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
          }}
          className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
        >
          <div className="pack-sheen-bar absolute left-0 -inset-y-12 w-[46%] bg-gradient-to-r from-transparent via-white/80 to-transparent" />
        </div>
      )}
    </WrapperTag>
  );
};

interface ConsumableEffectMicroBadgeProps {
  effect: ActiveConsumableEffect;
  size?: number;
  /** Disable button semantics when rendered inside another `<button>` (e.g. pitch slots). */
  interactive?: boolean;
  className?: string;
}

export function getActiveEffectTooltip(effect: ActiveConsumableEffect): string {
  const def = CONSUMABLE_DEF_MAP[effect.defId];
  const matchesLabel =
    effect.remainingMatches === 1 ? '1 partido' : `${effect.remainingMatches} partidos`;
  switch (effect.kind) {
    case 'stat_boost': {
      const stat = effect.targetStat ? CONSUMABLE_STAT_SHORT_LABELS[effect.targetStat] : 'ATQ';
      return `${def.name}: +${effect.amount ?? 3} ${stat} (${matchesLabel})`;
    }
    case 'ovr_boost':
      return `${def.name}: +${effect.amount ?? 2} OVR en todas las stats (${matchesLabel})`;
    case 'role_fit':
      return `${def.name}: anula penalización -5% misma línea (${matchesLabel} rest.)`;
    case 'double_progression':
      return `${def.name}: +1 prog. extra y sin penalización 30+ (${matchesLabel})`;
    case 'master_plan':
      return `${def.name}: anula penalización de mentalidad Ofensiva/Defensiva (${matchesLabel})`;
  }
}

/**
 * Reusable 18-22px dark micro-badge using the exact extracted WebP sprite from `public/consumables/`
 * with tier-colored border and tap/hover viewport-clamped Spanish popover.
 */
export const ConsumableEffectMicroBadge: React.FC<ConsumableEffectMicroBadgeProps> = ({
  effect,
  size = 20,
  interactive = true,
  className = '',
}) => {
  const [iconFailed, setIconFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'top' | 'bottom' }>({
    top: 0,
    left: 0,
    placement: 'top',
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const def = CONSUMABLE_DEF_MAP[effect.defId];

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const popWidth = Math.min(236, window.innerWidth - 16);
    const estHeight = 64;
    const margin = 8;
    const placement: 'top' | 'bottom' =
      rect.top >= estHeight + margin || rect.top >= window.innerHeight - rect.bottom
        ? 'top'
        : 'bottom';
    const top =
      placement === 'top'
        ? Math.max(estHeight + margin, rect.top - 7)
        : Math.min(window.innerHeight - estHeight - margin, rect.bottom + 7);
    const idealLeft = rect.left + rect.width / 2 - popWidth / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - popWidth - margin, idealLeft));
    setCoords({ top, left, placement });
  }, []);

  useEffect(() => {
    if (!open) return;
    computeCoords();
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', computeCoords, true);
    window.addEventListener('resize', computeCoords);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', computeCoords, true);
      window.removeEventListener('resize', computeCoords);
    };
  }, [computeCoords, open]);

  if (!def) return null;
  const rarityMeta = CONSUMABLE_RARITY_META[def.rarity];
  const tooltip = getActiveEffectTooltip(effect);
  const iconSize = Math.max(12, size - 4);

  const innerIcon = iconFailed ? (
    <ConsumableCardsIcon className="w-[70%] h-[70%]" />
  ) : (
    <img
      src={def.iconSrc}
      alt={def.name}
      width={iconSize}
      height={iconSize}
      draggable={false}
      onError={() => setIconFailed(true)}
      className="object-contain pixel-crisp pointer-events-none"
      style={{ width: `${iconSize}px`, height: `${iconSize}px` }}
    />
  );

  const badgeStyle: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    backgroundColor: '#111E17',
    borderColor: rarityMeta.accent,
    color: rarityMeta.accent,
  };

  if (!interactive) {
    return (
      <span
        title={tooltip}
        aria-label={tooltip}
        style={badgeStyle}
        className={`inline-flex items-center justify-center rounded-[5px] border shadow-sm shrink-0 overflow-hidden ${className}`}
      >
        {innerIcon}
      </span>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={tooltip}
        aria-label={tooltip}
        aria-expanded={open}
        style={badgeStyle}
        onClick={(e) => {
          e.stopPropagation();
          computeCoords();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center justify-center rounded-[5px] border shadow-sm shrink-0 cursor-pointer overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-bright)] ${className}`}
      >
        {innerIcon}
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="tooltip"
            onClick={(e) => e.stopPropagation()}
            style={{
              top: coords.top,
              left: coords.left,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[90] w-[236px] max-w-[calc(100vw-16px)] rounded-xl border border-[var(--border-strong)] bg-[#0F1B15] text-[#EDF5F0] shadow-2xl px-3 py-2 text-left pointer-events-auto"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
              <span style={{ color: rarityMeta.accent }} className="truncate">
                {def.name}
              </span>
              <span className="font-mono text-[10px] text-[#9AB3A3] shrink-0">
                {effect.remainingMatches === 1 ? '1 part.' : `${effect.remainingMatches} part.`}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#C4D4CA] leading-snug">{tooltip}</p>
          </div>,
          document.body
        )}
    </>
  );
};
