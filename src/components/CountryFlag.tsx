import React from 'react';
import type { CountryCode } from '../types/game';
import { getCountryInfo, isValidCountryCode } from '../engine/nationalities';

interface CountryFlagProps {
  code?: CountryCode | string | null;
  /** Width in pixels (height is computed at 3:2 ratio). Defaults to 18. */
  size?: number;
  className?: string;
  showTooltip?: boolean;
}

function renderFlagGraphics(code: CountryCode): React.ReactNode {
  switch (code) {
    case 'ES':
      return (
        <>
          <rect width="24" height="16" fill="#AA151B" />
          <rect y="4" width="24" height="8" fill="#F1BF00" />
          {/* Simplified coat of arms emblem */}
          <rect x="6" y="5.8" width="2.8" height="4.4" rx="0.6" fill="#AA151B" />
          <rect x="6.5" y="6.4" width="1.8" height="3.2" fill="#F1BF00" />
          <rect x="6.7" y="5" width="1.4" height="0.9" fill="#AA151B" />
        </>
      );
    case 'AR':
      return (
        <>
          <rect width="24" height="16" fill="#74ACDF" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.7" fill="#F6B40E" />
        </>
      );
    case 'BR':
      return (
        <>
          <rect width="24" height="16" fill="#009B3A" />
          <polygon points="12,2 21.5,8 12,14 2.5,8" fill="#FFDF00" />
          <circle cx="12" cy="8" r="3.2" fill="#002776" />
          <path d="M9.1,7.5 Q12,6.4 14.9,8.4" fill="none" stroke="#FFFFFF" strokeWidth="0.9" />
        </>
      );
    case 'PT':
      return (
        <>
          <rect width="24" height="16" fill="#DA291C" />
          <rect width="9.6" height="16" fill="#006600" />
          <circle cx="9.6" cy="8" r="2.8" fill="#FFCC00" />
          <rect x="8.3" y="6.6" width="2.6" height="2.8" rx="0.6" fill="#DA291C" />
          <rect x="8.9" y="7.2" width="1.4" height="1.6" fill="#FFFFFF" />
        </>
      );
    case 'FR':
      return (
        <>
          <rect width="8" height="16" fill="#002395" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#ED2939" />
        </>
      );
    case 'IT':
      return (
        <>
          <rect width="8" height="16" fill="#009246" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE2B37" />
        </>
      );
    case 'DE':
      return (
        <>
          <rect width="24" height="5.33" fill="#111111" />
          <rect y="5.33" width="24" height="5.34" fill="#DD0000" />
          <rect y="10.67" width="24" height="5.33" fill="#FFCE00" />
        </>
      );
    case 'EN':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect x="10.4" width="3.2" height="16" fill="#CE1124" />
          <rect y="6.4" width="24" height="3.2" fill="#CE1124" />
        </>
      );
    case 'NL':
      return (
        <>
          <rect width="24" height="5.33" fill="#AE1C28" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#21468B" />
        </>
      );
    case 'CO':
      return (
        <>
          <rect width="24" height="8" fill="#FCD116" />
          <rect y="8" width="24" height="4" fill="#003893" />
          <rect y="12" width="24" height="4" fill="#CE1126" />
        </>
      );
    case 'UY':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="1.78" width="24" height="1.78" fill="#0038A8" />
          <rect y="5.33" width="24" height="1.78" fill="#0038A8" />
          <rect y="8.89" width="24" height="1.78" fill="#0038A8" />
          <rect y="12.44" width="24" height="1.78" fill="#0038A8" />
          <rect width="8.5" height="8.9" fill="#FFFFFF" />
          <circle cx="4.25" cy="4.45" r="2.1" fill="#FCD116" />
        </>
      );
    case 'MX':
      return (
        <>
          <rect width="8" height="16" fill="#006847" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE1126" />
          <circle cx="12" cy="8" r="1.7" fill="#8C5828" />
          <circle cx="12" cy="8.4" r="0.7" fill="#006847" />
        </>
      );
    case 'CL':
      return (
        <>
          <rect width="24" height="8" fill="#FFFFFF" />
          <rect y="8" width="24" height="8" fill="#D52B1E" />
          <rect width="8" height="8" fill="#0039A6" />
          <polygon
            points="4,2 4.6,3.7 6.4,3.7 4.9,4.8 5.5,6.5 4,5.4 2.5,6.5 3.1,4.8 1.6,3.7 3.4,3.7"
            fill="#FFFFFF"
          />
        </>
      );
    case 'HR':
      return (
        <>
          <rect width="24" height="5.33" fill="#FF0000" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#171796" />
          {/* Checkered crest */}
          <rect x="9.5" y="4.8" width="5" height="6.2" rx="1" fill="#FFFFFF" stroke="#171796" strokeWidth="0.6" />
          <rect x="9.8" y="5.2" width="1.5" height="1.5" fill="#FF0000" />
          <rect x="12.7" y="5.2" width="1.5" height="1.5" fill="#FF0000" />
          <rect x="11.25" y="6.7" width="1.5" height="1.5" fill="#FF0000" />
          <rect x="9.8" y="8.2" width="1.5" height="1.5" fill="#FF0000" />
          <rect x="12.7" y="8.2" width="1.5" height="1.5" fill="#FF0000" />
        </>
      );
    case 'BE':
      return (
        <>
          <rect width="8" height="16" fill="#111111" />
          <rect x="8" width="8" height="16" fill="#FDDA24" />
          <rect x="16" width="8" height="16" fill="#EF3340" />
        </>
      );
    case 'MA':
      return (
        <>
          <rect width="24" height="16" fill="#C1272D" />
          <polygon
            points="12,4.2 13.1,7.5 16.5,7.5 13.7,9.5 14.8,12.8 12,10.8 9.2,12.8 10.3,9.5 7.5,7.5 10.9,7.5"
            fill="none"
            stroke="#006233"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </>
      );
    case 'SE':
      return (
        <>
          <rect width="24" height="16" fill="#006AA7" />
          <rect x="6.5" width="3.2" height="16" fill="#FECC00" />
          <rect y="6.4" width="24" height="3.2" fill="#FECC00" />
        </>
      );
    case 'DK':
      return (
        <>
          <rect width="24" height="16" fill="#C60C30" />
          <rect x="7" width="2.6" height="16" fill="#FFFFFF" />
          <rect y="6.7" width="24" height="2.6" fill="#FFFFFF" />
        </>
      );
    case 'JP':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4.5" fill="#BC002D" />
        </>
      );
    case 'US':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="0" width="24" height="1.6" fill="#B22234" />
          <rect y="3.2" width="24" height="1.6" fill="#B22234" />
          <rect y="6.4" width="24" height="1.6" fill="#B22234" />
          <rect y="9.6" width="24" height="1.6" fill="#B22234" />
          <rect y="12.8" width="24" height="1.6" fill="#B22234" />
          <rect y="14.6" width="24" height="1.4" fill="#B22234" />
          <rect width="10.5" height="8.5" fill="#3C3B6E" />
          <circle cx="2.5" cy="2.2" r="0.65" fill="#FFFFFF" />
          <circle cx="5.2" cy="2.2" r="0.65" fill="#FFFFFF" />
          <circle cx="8" cy="2.2" r="0.65" fill="#FFFFFF" />
          <circle cx="3.8" cy="4.2" r="0.65" fill="#FFFFFF" />
          <circle cx="6.6" cy="4.2" r="0.65" fill="#FFFFFF" />
          <circle cx="2.5" cy="6.2" r="0.65" fill="#FFFFFF" />
          <circle cx="5.2" cy="6.2" r="0.65" fill="#FFFFFF" />
          <circle cx="8" cy="6.2" r="0.65" fill="#FFFFFF" />
        </>
      );
    case 'NG':
      return (
        <>
          <rect width="8" height="16" fill="#008751" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#008751" />
        </>
      );
    case 'SN':
      return (
        <>
          <rect width="8" height="16" fill="#00853F" />
          <rect x="8" width="8" height="16" fill="#FDEF42" />
          <rect x="16" width="8" height="16" fill="#E31B23" />
          <polygon
            points="12,5.6 12.6,7.3 14.4,7.3 12.9,8.3 13.5,10 12,9 10.5,10 11.1,8.3 9.6,7.3 11.4,7.3"
            fill="#00853F"
          />
        </>
      );
    case 'PL':
      return (
        <>
          <rect width="24" height="8" fill="#FFFFFF" />
          <rect y="8" width="24" height="8" fill="#DC143C" />
        </>
      );
    case 'CH':
      return (
        <>
          <rect width="24" height="16" fill="#D52B1E" />
          <rect x="10.2" y="3.2" width="3.6" height="9.6" fill="#FFFFFF" />
          <rect x="7.2" y="6.2" width="9.6" height="3.6" fill="#FFFFFF" />
        </>
      );
  }
}

/**
 * Self-contained inline SVG country flag badge (3:2 ratio).
 * Renders crisply on all platforms including Windows (where Unicode flag emojis
 * fall back to monochrome two-letter codes).
 */
export const CountryFlag: React.FC<CountryFlagProps> = ({
  code,
  size = 18,
  className = '',
  showTooltip = true,
}) => {
  const validCode: CountryCode = isValidCountryCode(code) ? code : 'ES';
  const info = getCountryInfo(validCode);
  const width = Math.max(10, Math.round(size));
  const height = Math.max(7, Math.round((width * 2) / 3));

  return (
    <span
      role="img"
      aria-label={info.name}
      title={showTooltip ? info.name : undefined}
      style={{ width, height }}
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/18 dark:ring-white/22 shadow-[0_1px_1px_rgba(0,0,0,0.12)] align-middle ${className}`}
    >
      <svg
        viewBox="0 0 24 16"
        width={width}
        height={height}
        className="block w-full h-full"
        aria-hidden="true"
      >
        {renderFlagGraphics(validCode)}
      </svg>
    </span>
  );
};
