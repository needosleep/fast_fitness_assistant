import React from 'react';

interface MacroRingProps {
  label: string;
  value: string | number;
  targetText: string;
  progressPct: number;
  color: string;
  onAction?: () => void;
  actionLabel?: string;
}

export const MacroRing: React.FC<MacroRingProps> = ({
  label,
  value,
  targetText,
  progressPct,
  color,
  onAction,
  actionLabel,
}) => {
  const radius = 30;
  const stroke = 5;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const clamped = Math.max(0, Math.min(100, progressPct));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="group flex flex-col items-center gap-1.5 rounded-2xl bg-card-inner border border-line px-2.5 py-3.5 transition-all duration-200 hover:border-line-strong hover:-translate-y-0.5">
      <div className="relative flex items-center justify-center w-[68px] h-[68px]">
        <svg width="68" height="68" className="-rotate-90">
          <circle
            stroke="var(--ff-line)"
            fill="transparent"
            strokeWidth={stroke}
            r={normalizedRadius}
            cx="34"
            cy="34"
          />
          <circle
            stroke={color}
            fill="transparent"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            style={{
              strokeDashoffset,
              transition: 'stroke-dashoffset 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
              filter: `drop-shadow(0 0 6px ${color}44)`,
            }}
            r={normalizedRadius}
            cx="34"
            cy="34"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-base font-semibold text-ink tabular-nums leading-none transition-transform duration-200 group-hover:scale-105">
            {value}
          </span>
        </div>
      </div>

      <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
        {label}
      </span>
      <span className="text-[11px] text-ink-faint tabular-nums">{targetText}</span>

      {onAction && actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="mt-0.5 rounded-lg bg-card-elevated border border-line px-2 py-0.5 text-[11px] font-medium text-cyan-600 dark:text-cyan-300 hover:border-cyan-400/60 transition-all active:scale-95 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
