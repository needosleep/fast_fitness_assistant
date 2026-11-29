import React, { useEffect, useState } from 'react';

interface NumericInputProps {
  value: number | undefined;
  onCommit: (next: number | undefined) => void;
  min?: number;
  max?: number;
  decimals?: number;
  allowEmpty?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
}

function formatNum(val: number | undefined): string {
  if (val === undefined || Number.isNaN(val)) return '';
  return String(val);
}

/**
 * Frictionless numeric input that lets users freely erase and type new values
 * without snapping to min/0 mid-typing. Clamps and normalizes cleanly on blur/Enter.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onCommit,
  min,
  max,
  decimals = 0,
  allowEmpty = false,
  disabled = false,
  placeholder,
  className,
  'aria-label': ariaLabel,
}) => {
  const [draft, setDraft] = useState<string>(() => formatNum(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatNum(value));
    }
  }, [value, focused]);

  const allowDecimal = decimals > 0;

  const parseDraft = (raw: string): number | null => {
    const normalized = raw.trim().replace(',', '.');
    if (!normalized || normalized === '.' || normalized === '-') return null;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : null;
  };

  const clampAndRound = (num: number): number => {
    let next = num;
    if (typeof min === 'number') next = Math.max(min, next);
    if (typeof max === 'number') next = Math.min(max, next);
    if (decimals === 0) return Math.round(next);
    const factor = 10 ** decimals;
    return Math.round(next * factor) / factor;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow digits, and one decimal separator (. or ,) when decimals > 0
    const cleaned = allowDecimal
      ? raw.replace(/[^\d.,]/g, '').replace(/([.,].*)[.,]/g, '$1')
      : raw.replace(/\D/g, '');

    setDraft(cleaned);

    if (cleaned === '') {
      if (allowEmpty) onCommit(undefined);
      return;
    }

    const parsed = parseDraft(cleaned);
    if (parsed === null) return;

    // Live-update parent only when value is already inside valid bounds, never rewriting user's draft
    const aboveMin = typeof min !== 'number' || parsed >= min;
    const belowMax = typeof max !== 'number' || parsed <= max;
    if (aboveMin && belowMax) {
      onCommit(clampAndRound(parsed));
    }
  };

  const commitFinal = () => {
    const trimmed = draft.trim();
    if (trimmed === '') {
      if (allowEmpty) {
        onCommit(undefined);
        setDraft('');
      } else {
        setDraft(formatNum(value));
      }
      return;
    }

    const parsed = parseDraft(trimmed);
    if (parsed === null) {
      setDraft(formatNum(value));
      return;
    }

    const finalVal = clampAndRound(parsed);
    onCommit(finalVal);
    setDraft(String(finalVal));
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={handleChange}
      onBlur={() => {
        setFocused(false);
        commitFinal();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
};
