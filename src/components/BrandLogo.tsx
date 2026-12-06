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
 * Official GolClub 32-bit pixel-art brand mark and lockups.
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
    ? '/brand/golclub-logo-mark.png'
    : '/brand/golclub-logo-mark-light.png';
  const fullSrc = useDarkAsset
    ? '/brand/golclub-logo-full.png'
    : '/brand/golclub-logo-full-light.png';

  const shadowClass = useDarkAsset
    ? 'drop-shadow-[0_0_1px_rgba(148,197,165,0.65)] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
    : 'drop-shadow-[0_1px_2px_rgba(20,32,26,0.10)]';

  if (variant === 'horizontal') {
    const dividerClass = forceDark ? 'bg-[#94C5A5]/30' : 'bg-[var(--border-strong)]';
    const textClass = forceDark
      ? 'text-[#56D382]'
      : 'text-[#15803D] dark:text-[#56D382]';

    return (
      <div className={`flex items-center gap-4 select-none ${className}`}>
        <img
          src={fullSrc}
          alt="GolClub"
          width={92}
          height={92}
          decoding="async"
          draggable={false}
          className={`brand-pixel-art block h-[76px] sm:h-[92px] w-auto shrink-0 object-contain ${shadowClass} ${imgClassName}`}
        />
        <span aria-hidden="true" className={`h-10 w-px shrink-0 ${dividerClass}`} />
        <span
          className={`font-display font-bold text-[16px] sm:text-[21px] uppercase tracking-[0.14em] leading-tight sm:whitespace-nowrap ${textClass} ${subtitleClassName}`}
        >
          {subtitle}
        </span>
      </div>
    );
  }

  if (variant === 'full') {
    const dim = size ?? 140;
    return (
      <div className={`inline-flex flex-col items-center select-none ${className}`}>
        <img
          src={fullSrc}
          alt="GolClub"
          width={dim}
          height={Math.round((dim * 510) / 512)}
          decoding="async"
          draggable={false}
          className={`brand-pixel-art block h-auto ${shadowClass} ${imgClassName || 'w-[120px] sm:w-[144px]'}`}
          style={size ? { width: `${size}px` } : undefined}
        />
        {showSubtitle && (
          <span
            className={`mt-2.5 font-display text-base sm:text-lg font-bold tracking-[0.14em] uppercase text-center ${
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
        alt="GolClub"
        width={w}
        height={h}
        decoding="async"
        draggable={false}
        className={`brand-pixel-art block shrink-0 object-contain ${shadowClass} ${className}`}
        style={{ height: `${h}px`, width: 'auto' }}
      />
    );
  }

  // Default: 'lockup' (navbar mark 34px mobile / 42px desktop + GOLCLUB wordmark)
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
        <span className="text-[var(--text-primary)]">GOL</span>
        <span className="text-[#15803D] dark:text-[#56D382]">CLUB</span>
      </span>
    </span>
  );
};
