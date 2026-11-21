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
    <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-[#111418] border border-[#22272F] px-2.5 py-3.5 transition-colors hover:border-[#313844]">
      <div className="relative flex items-center justify-center w-[68px] h-[68px]">
        <svg width="68" height="68" className="-rotate-90">
          <circle
            stroke="#22272F"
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
              transition: 'stroke-dashoffset 0.35s ease',
            }}
            r={normalizedRadius}
            cx="34"
            cy="34"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-base font-semibold text-zinc-100 tabular-nums leading-none">
            {value}
          </span>
        </div>
      </div>

      <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
        {label}
      </span>
      <span className="text-[11px] text-zinc-500 tabular-nums">{targetText}</span>

      {onAction && actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="mt-0.5 rounded-lg bg-[#1A1F26] border border-[#2A313C] px-2 py-0.5 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/15 hover:border-cyan-400/40 transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
