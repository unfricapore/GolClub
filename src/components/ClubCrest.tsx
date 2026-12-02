import React from 'react';

interface ClubCrestProps {
  primaryColor: string;
  secondaryColor: string;
  shortName: string;
  size?: number;
  className?: string;
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  primaryColor,
  secondaryColor,
  shortName,
  size = 36,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 44"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M4 4 H36 V22 C36 33 20 41 20 41 C20 41 4 33 4 22 Z"
        fill={primaryColor}
        stroke="#14201A"
        strokeWidth="2.5"
      />
      <path
        d="M20 5 H35 V22 C35 31.5 20 39.2 20 39.2 Z"
        fill={secondaryColor}
        opacity="0.22"
      />
      <rect x="6" y="15" width="28" height="10" fill={secondaryColor} opacity="0.92" />
      <text
        x="20"
        y="22.8"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
        fill="#14201A"
        letterSpacing="0.5"
      >
        {shortName.slice(0, 3).toUpperCase()}
      </text>
    </svg>
  );
};
