import React from 'react';

/**
 * Clean football boot SVG icon shared between Match Summary ("Notas de Jugadores")
 * and Plantilla -> Vista Detallada for assists (never a red "A" badge).
 */
export const AssistBootIcon: React.FC<{ className?: string; laceColor?: string }> = ({
  className = 'w-3.5 h-3.5',
  laceColor = '#0B1410',
}) => (
  <svg
    viewBox="0 0 20 14"
    fill="none"
    aria-hidden="true"
    className={`inline-block shrink-0 ${className}`}
  >
    <path
      d="M2 3.2C2 2.4 2.7 2 3.4 2.3L5.6 3.5C6.4 3.9 7.3 3.7 7.8 3L8.5 2.1C8.9 1.6 9.7 1.7 10 2.3L12.1 5.6C12.7 6.5 13.7 7.1 14.8 7.3L17.3 7.7C18.3 7.9 19 8.7 19 9.7C19 10.7 18.2 11.4 17.2 11.4H3.2C2.5 11.4 2 10.9 2 10.2V3.2Z"
      fill="currentColor"
    />
    <path
      d="M9.7 4.4L11 5.1M11.1 5.9L12.4 6.5"
      stroke={laceColor}
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <rect x="3.2" y="11.4" width="1.6" height="2" rx="0.4" fill="currentColor" />
    <rect x="6.6" y="11.4" width="1.6" height="2" rx="0.4" fill="currentColor" />
    <rect x="11.8" y="11.4" width="1.6" height="2" rx="0.4" fill="currentColor" />
    <rect x="15.4" y="11.4" width="1.6" height="2" rx="0.4" fill="currentColor" />
  </svg>
);
