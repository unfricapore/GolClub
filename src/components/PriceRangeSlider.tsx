import React from 'react';

interface PriceRangeSliderProps {
  minBound: number;
  maxBound: number;
  step: number;
  minValue: number;
  maxValue: number;
  onChange: (nextMin: number, nextMax: number) => void;
  label?: string;
  formatRange?: (minValue: number, maxValue: number) => string;
  minAriaLabel?: string;
  maxAriaLabel?: string;
  className?: string;
}

function formatCompactPrice(amount: number): string {
  if (amount <= 0) return '€0';
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const formatted = Number.isInteger(millions)
      ? String(millions)
      : millions.toFixed(1).replace('.', ',');
    return `€${formatted}M`;
  }
  if (amount >= 1_000) {
    return `€${Math.round(amount / 1_000)}K`;
  }
  return `€${Math.round(amount)}`;
}

/**
 * Accessible dual-thumb min/max range slider styled with Footbito semantic tokens.
 */
export const PriceRangeSlider: React.FC<PriceRangeSliderProps> = ({
  minBound,
  maxBound,
  step,
  minValue,
  maxValue,
  onChange,
  label = 'Rango de precio',
  formatRange = (minVal, maxVal) => `${formatCompactPrice(minVal)} – ${formatCompactPrice(maxVal)}`,
  minAriaLabel = 'Precio mínimo',
  maxAriaLabel = 'Precio máximo',
  className = 'min-w-[210px] sm:min-w-[260px]',
}) => {
  const safeMaxBound = Math.max(minBound + step, maxBound);
  const clampedMin = Math.max(minBound, Math.min(minValue, maxValue));
  const clampedMax = Math.min(safeMaxBound, Math.max(maxValue, clampedMin));

  const span = safeMaxBound - minBound || 1;
  const leftPercent = ((clampedMin - minBound) / span) * 100;
  const rightPercent = ((clampedMax - minBound) / span) * 100;
  const isFiltered = clampedMin > minBound || clampedMax < safeMaxBound;

  // When min thumb approaches the right edge, lift it above max thumb so it remains draggable back left
  const minOnTop = clampedMin > safeMaxBound - span * 0.15;

  const handleMinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Math.min(Number(e.target.value), clampedMax);
    onChange(next, clampedMax);
  };

  const handleMaxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Math.max(Number(e.target.value), clampedMin);
    onChange(clampedMin, next);
  };

  return (
    <div className={`flex flex-col justify-center gap-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
        <span className="font-semibold text-[var(--text-muted)]">{label}</span>
        <span
          className={`font-mono tabular-nums font-semibold ${
            isFiltered ? 'text-[var(--accent-bright)]' : 'text-[var(--text-primary)]'
          }`}
        >
          {formatRange(clampedMin, clampedMax)}
        </span>
      </div>

      <div className="relative h-5 flex items-center select-none">
        {/* Background track */}
        <div className="w-full h-1.5 rounded-full bg-[var(--bg-pill)] border border-[var(--border-inner)]" />

        {/* Active highlighted interval */}
        <div
          className="absolute h-1.5 rounded-full bg-[var(--accent-primary)] pointer-events-none"
          style={{
            left: `${leftPercent}%`,
            width: `${Math.max(0, rightPercent - leftPercent)}%`,
          }}
        />

        {/* Min thumb */}
        <input
          type="range"
          aria-label={minAriaLabel}
          min={minBound}
          max={safeMaxBound}
          step={step}
          value={clampedMin}
          onChange={handleMinChange}
          className={`footbito-dual-range ${minOnTop ? 'z-30' : 'z-20'}`}
        />

        {/* Max thumb */}
        <input
          type="range"
          aria-label={maxAriaLabel}
          min={minBound}
          max={safeMaxBound}
          step={step}
          value={clampedMax}
          onChange={handleMaxChange}
          className={`footbito-dual-range ${minOnTop ? 'z-20' : 'z-30'}`}
        />
      </div>
    </div>
  );
};
