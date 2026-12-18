import React from 'react';
import { useTheme } from '../context/ThemeContext';

interface BrandLogoProps {
  variant?: 'lockup' | 'horizontal' | 'full' | 'mark';
  size?: number;
  showSubtitle?: boolean;
  subtitle?: string;
  forceDark?: boolean;
  className?: string;
  imgClassName?: string;
  subtitleClassName?: string;
}

/**
 * Official Footbito 32-bit pixel-art brand mark and emblem lockups.
 * Automatically swaps between the Daylight Stadium palette (Light Mode) and
 * the Night Stadium palette (Dark Mode / always-dark surfaces).
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'lockup',
  size,
  showSubtitle = false,
  subtitle = 'SOCIAL FOOTBALL MANAGER',
  forceDark = false,
  className = '',
  imgClassName = '',
  subtitleClassName = '',
}) => {
  const { isDark } = useTheme();
  const useDarkAsset = forceDark || isDark;

  const markSrc = useDarkAsset
    ? '/brand/footbito-logo-mark-dark.webp'
    : '/brand/footbito-logo-mark-light.webp';
  const fullSrc = useDarkAsset
    ? '/brand/footbito-logo-full-dark.webp'
    : '/brand/footbito-logo-full-light.webp';

  const shadowClass = useDarkAsset
    ? 'drop-shadow-[0_0_1px_rgba(148,197,165,0.55)] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
    : 'drop-shadow-[0_1px_2px_rgba(20,32,26,0.10)]';

  if (variant === 'horizontal') {
    const dividerClass = forceDark ? 'bg-[#94C5A5]/30' : 'bg-[var(--border-strong)]';
    const textClass = forceDark
      ? 'text-[#56D382]'
      : 'text-[#15803D] dark:text-[#56D382]';

    return (
      <div className={`flex items-center gap-3.5 sm:gap-4 select-none ${className}`}>
        <img
          src={fullSrc}
          alt="Footbito"
          width={102}
          height={100}
          decoding="async"
          draggable={false}
          className={`brand-pixel-art block h-[80px] sm:h-[98px] w-auto shrink-0 object-contain ${shadowClass} ${imgClassName}`}
        />
        <span aria-hidden="true" className={`h-10 w-px shrink-0 ${dividerClass}`} />
        <span
          className={`font-display font-bold text-[15px] sm:text-[20px] uppercase tracking-[0.14em] leading-tight sm:whitespace-nowrap ${textClass} ${subtitleClassName}`}
        >
          {subtitle}
        </span>
      </div>
    );
  }

  if (variant === 'full') {
    const dim = size ?? 144;
    return (
      <div className={`inline-flex flex-col items-center select-none ${className}`}>
        <img
          src={fullSrc}
          alt="Footbito"
          width={dim}
          height={Math.round((dim * 627) / 640)}
          decoding="async"
          draggable={false}
          className={`brand-pixel-art block h-auto ${shadowClass} ${imgClassName || 'w-[124px] sm:w-[148px]'}`}
          style={size ? { width: `${size}px` } : undefined}
        />
        {showSubtitle && (
          <span
            className={`mt-2 font-display text-sm sm:text-base font-bold tracking-[0.14em] uppercase text-center ${
              subtitleClassName || (forceDark ? 'text-[#56D382]' : 'text-[#15803D] dark:text-[#56D382]')
            }`}
          >
            {subtitle}
          </span>
        )}
      </div>
    );
  }

  if (variant === 'mark') {
    const h = size ?? 34;
    const w = Math.round((h * 222) / 256);
    return (
      <img
        src={markSrc}
        alt="Footbito"
        width={w}
        height={h}
        decoding="async"
        draggable={false}
        className={`brand-pixel-art block shrink-0 object-contain ${shadowClass} ${className}`}
        style={{ height: `${h}px`, width: 'auto' }}
      />
    );
  }

  // Default: 'lockup' (Navbar: shield mark 34px mobile / 42px desktop + clean FOOTBITO typography)
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src={markSrc}
        alt=""
        aria-hidden="true"
        width={36}
        height={42}
        decoding="async"
        draggable={false}
        className={`brand-pixel-art block h-[34px] sm:h-[42px] w-auto shrink-0 object-contain ${shadowClass}`}
      />
      <span className="font-display text-[24px] sm:text-[28px] font-extrabold tracking-wide leading-none whitespace-nowrap">
        <span className="text-[var(--text-primary)]">FOOT</span>
        <span className="text-[#15803D] dark:text-[#56D382]">BIT</span>
        <span className="text-[var(--text-primary)]">O</span>
      </span>
    </span>
  );
};
