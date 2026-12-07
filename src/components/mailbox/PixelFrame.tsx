import React from 'react';

interface PixelModalFrameProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Double-rail modal frame with discreet neutral/stadium-green edges
 * (#CBD6CD light / #254634 dark, inner rail at 3px in #E6EBE5 / #1F382B)
 * and stepped pixel-art `L` corner accents ONLY on the 4 corners (#15803D / #56D382).
 */
export const PixelModalFrame: React.FC<PixelModalFrameProps> = ({
  children,
  className = '',
}) => {
  const cornerPositions = [
    { key: 'tl', cls: '-top-[2px] -left-[2px]', flip: '' },
    { key: 'tr', cls: '-top-[2px] -right-[2px]', flip: 'scale(-1, 1)' },
    { key: 'bl', cls: '-bottom-[2px] -left-[2px]', flip: 'scale(1, -1)' },
    { key: 'br', cls: '-bottom-[2px] -right-[2px]', flip: 'scale(-1, -1)' },
  ] as const;

  return (
    <div
      className={`relative bg-[#FFFFFF] dark:bg-[#111E17] border-2 border-[#CBD6CD] dark:border-[#254634] shadow-[0_18px_48px_rgba(20,32,26,0.26)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.72)] p-[3px] ${className}`}
    >
      {/* Discreet inner double-frame rail (3px inset) */}
      <div className="relative w-full h-full flex flex-col min-h-0 border border-[#E6EBE5] dark:border-[#1F382B] bg-[#FFFFFF] dark:bg-[#111E17] overflow-hidden">
        {children}
      </div>

      {/* Stepped pixel-art L ornaments strictly on the 4 corners */}
      {cornerPositions.map(({ key, cls, flip }) => (
        <svg
          key={key}
          width="18"
          height="18"
          viewBox="0 0 18 18"
          shapeRendering="crispEdges"
          aria-hidden="true"
          style={flip ? { transform: flip } : undefined}
          className={`pointer-events-none absolute ${cls} z-20 text-[#15803D] dark:text-[#56D382]`}
        >
          {/* Outer stepped pixel L integrated flush with the 2px modal border */}
          <rect x="0" y="0" width="14" height="3" fill="currentColor" />
          <rect x="0" y="3" width="3" height="11" fill="currentColor" />
          {/* Inner corner step pixel */}
          <rect x="3" y="3" width="4" height="4" fill="currentColor" />
          {/* Subtle inner rail bridge */}
          <rect
            x="7"
            y="4"
            width="5"
            height="1"
            className="fill-[#CBD6CD] dark:fill-[#254634]"
          />
          <rect
            x="4"
            y="7"
            width="1"
            height="5"
            className="fill-[#CBD6CD] dark:fill-[#254634]"
          />
        </svg>
      ))}
    </div>
  );
};

interface PixelLetterCardProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Inner letter card matching `buzon_mensaje_abierto.jpg`:
 * - Surface: #F7F9F6 (light) / #17281F (dark)
 * - Fine double border (#CBD6CD / #254634 outer + #E6EBE5 / #1F382B inner)
 * - Tiny discreet pixel-art L notches flush INSIDE the 4 corners (never protruding squares).
 */
export const PixelLetterCard: React.FC<PixelLetterCardProps> = ({
  children,
  className = '',
}) => {
  const corners = [
    { key: 'tl', cls: 'top-0 left-0', flip: '' },
    { key: 'tr', cls: 'top-0 right-0', flip: 'scale(-1, 1)' },
    { key: 'bl', cls: 'bottom-0 left-0', flip: 'scale(1, -1)' },
    { key: 'br', cls: 'bottom-0 right-0', flip: 'scale(-1, -1)' },
  ] as const;

  return (
    <div
      className={`relative bg-[#F7F9F6] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] p-[3px] ${className}`}
    >
      <div className="border border-[#E6EBE5] dark:border-[#1F382B] px-4 sm:px-5 py-4">
        {children}
      </div>

      {/* Tiny discreet integrated pixel L notches flush inside the card corners */}
      {corners.map(({ key, cls, flip }) => (
        <svg
          key={key}
          width="8"
          height="8"
          viewBox="0 0 8 8"
          shapeRendering="crispEdges"
          aria-hidden="true"
          style={flip ? { transform: flip } : undefined}
          className={`pointer-events-none absolute ${cls} text-[#15803D] dark:text-[#56D382]`}
        >
          <rect x="0" y="0" width="6" height="2" fill="currentColor" />
          <rect x="0" y="2" width="2" height="4" fill="currentColor" />
          <rect x="2" y="2" width="2" height="2" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
};
