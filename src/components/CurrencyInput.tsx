import React, { useLayoutEffect, useRef } from 'react';
import { formatMoneyInputValue } from '../engine/calculations';

interface CurrencyInputProps {
  id: string;
  value: string;
  onChange: (formattedValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  wrapperClassName?: string;
  disabled?: boolean;
}

/**
 * Controlled Euro currency input with automatic '.' thousands separators (es-ES),
 * zero native number spinners, and smooth caret preservation while typing/deleting.
 */
export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  id,
  value,
  onChange,
  placeholder = '0',
  ariaLabel,
  className = '',
  wrapperClassName = '',
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretDigitsRef = useRef<number | null>(null);

  const formattedValue = formatMoneyInputValue(value);

  useLayoutEffect(() => {
    const el = inputRef.current;
    const digitsBeforeCaret = pendingCaretDigitsRef.current;
    if (!el || digitsBeforeCaret === null) return;
    pendingCaretDigitsRef.current = null;

    let digitsSeen = 0;
    let nextPos = formattedValue.length;
    if (digitsBeforeCaret === 0) {
      nextPos = 0;
    } else {
      for (let i = 0; i < formattedValue.length; i++) {
        if (/\d/.test(formattedValue[i])) {
          digitsSeen++;
          if (digitsSeen === digitsBeforeCaret) {
            nextPos = i + 1;
            break;
          }
        }
      }
    }
    try {
      el.setSelectionRange(nextPos, nextPos);
    } catch {
      // Ignore selection range errors on unfocused inputs
    }
  }, [formattedValue]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // When pressing Backspace right after a thousands dot, delete the digit before the dot cleanly
    if (e.key === 'Backspace') {
      const el = e.currentTarget;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      if (start === end && start > 0 && formattedValue[start - 1] === '.') {
        e.preventDefault();
        const digitsBefore = formattedValue.slice(0, start).replace(/\D/g, '').length;
        const allDigits = formattedValue.replace(/\D/g, '');
        if (digitsBefore > 0) {
          const nextDigits = allDigits.slice(0, digitsBefore - 1) + allDigits.slice(digitsBefore);
          pendingCaretDigitsRef.current = Math.max(0, digitsBefore - 1);
          onChange(formatMoneyInputValue(nextDigits));
        }
      }
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;
    const digitsBeforeCaret = raw.slice(0, caret).replace(/\D/g, '').length;
    pendingCaretDigitsRef.current = digitsBeforeCaret;
    onChange(formatMoneyInputValue(raw));
  };

  return (
    <div className={`relative flex items-center ${wrapperClassName}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 text-sm sm:text-xs font-mono font-semibold text-[var(--text-muted)]"
      >
        €
      </span>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={formattedValue}
        onKeyDown={handleKeyDown}
        onChange={handleChange}
        className={`pl-6 ${className}`}
      />
    </div>
  );
};
