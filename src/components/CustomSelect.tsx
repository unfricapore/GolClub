import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  sublabel?: string;
  statusPill?: {
    label: string;
    tone: 'green' | 'amber' | 'neutral';
  };
  badge?: string;
}

interface CustomSelectProps<T extends string = string> {
  options: CustomSelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
}

const PILL_TONE_CLASSES: Record<'green' | 'amber' | 'neutral', string> = {
  green:
    'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]/70 dark:bg-[#15803D]/25 dark:text-[#86EFAC] dark:border-[#4ADE80]/30',
  amber:
    'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]/70 dark:bg-[#B45309]/25 dark:text-[#FDE68A] dark:border-[#F59E0B]/35',
  neutral:
    'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-inner)]',
};

export function CustomSelect<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  placeholder = 'Seleccionar...',
  disabled = false,
  className = '',
  compact = false,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listboxId = useId();

  const selectedOption = options.find((o) => o.value === value) ?? null;

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const openMenu = () => {
    if (disabled || options.length === 0) return;
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const handleTriggerKeyDown = (ev: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((prev) => {
          const delta = ev.key === 'ArrowDown' ? 1 : -1;
          return (prev + delta + options.length) % options.length;
        });
      }
    } else if (ev.key === 'Home' && open) {
      ev.preventDefault();
      setActiveIndex(0);
    } else if (ev.key === 'End' && open) {
      ev.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      if (!open) {
        openMenu();
      } else if (options[activeIndex]) {
        onChange(options[activeIndex].value);
        setOpen(false);
      }
    } else if (ev.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border transition-colors text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2.5 text-sm'
        } ${
          open
            ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)] ring-2 ring-[var(--accent-primary)]/25'
            : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          {selectedOption ? (
            <>
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {selectedOption.label}
              </span>
              {selectedOption.sublabel && (
                <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                  {selectedOption.sublabel}
                </span>
              )}
              {selectedOption.statusPill && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${
                    PILL_TONE_CLASSES[selectedOption.statusPill.tone]
                  }`}
                >
                  {selectedOption.statusPill.label}
                </span>
              )}
              {selectedOption.badge && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/30 text-[10px] font-semibold text-[var(--accent-bright)] shrink-0">
                  {selectedOption.badge}
                </span>
              )}
            </>
          ) : (
            <span className="text-[var(--text-muted)]">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-secondary)] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--accent-bright)]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute z-40 left-0 right-0 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-xl p-1 space-y-0.5"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === activeIndex;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`flex items-center justify-between gap-2 rounded-lg cursor-pointer transition-colors ${
                  compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
                } ${
                  isSelected
                    ? 'bg-[var(--bg-highlight)] text-[var(--text-primary)]'
                    : isHighlighted
                    ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2 flex-wrap">
                  <span className={`truncate ${isSelected ? 'font-bold' : 'font-medium'}`}>
                    {opt.label}
                  </span>
                  {opt.sublabel && (
                    <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                      {opt.sublabel}
                    </span>
                  )}
                  {opt.statusPill && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${
                        PILL_TONE_CLASSES[opt.statusPill.tone]
                      }`}
                    >
                      {opt.statusPill.label}
                    </span>
                  )}
                  {opt.badge && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--accent-primary)]/35 text-[10px] font-semibold text-[var(--accent-bright)] shrink-0">
                      {opt.badge}
                    </span>
                  )}
                </div>
                {isSelected && (
                  <Check className="w-4 h-4 shrink-0 text-[#15803D] dark:text-[#56D382]" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
