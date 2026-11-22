import React from 'react';

interface AmbientBackgroundProps {
  variant?: 'app' | 'landing';
}

/**
 * Subtle animated thematic backdrop with soft blurred nutrition & fitness silhouettes
 * (organic apple silhouette, flowing heartbeat wave, concentric energy rings, water drop).
 * Adapts automatically to both dark and light themes via CSS variables.
 */
export const AmbientBackground: React.FC<AmbientBackgroundProps> = ({ variant = 'app' }) => {
  const isLanding = variant === 'landing';

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {/* Top-right soft glowing aura */}
      <div
        className="absolute -top-36 -right-28 w-[520px] h-[520px] rounded-full blur-[110px] animate-pulse-soft"
        style={{ background: 'radial-gradient(circle, var(--ff-ambient-primary) 0%, transparent 72%)' }}
      />

      {/* Bottom-left cool hydration aura */}
      <div
        className="absolute -bottom-44 -left-32 w-[500px] h-[500px] rounded-full blur-[120px] animate-float-reverse"
        style={{ background: 'radial-gradient(circle, var(--ff-ambient-secondary) 0%, transparent 72%)' }}
      />

      {/* Subtle warm energy glow */}
      {isLanding && (
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[680px] h-[420px] rounded-full blur-[130px]"
          style={{ background: 'radial-gradient(circle, var(--ff-ambient-warm) 0%, transparent 70%)' }}
        />
      )}

      {/* Concentric rhythmic rings (inspired by the project booklet) */}
      <svg
        viewBox="0 0 600 600"
        className="absolute -left-40 top-12 w-[560px] h-[560px] opacity-[0.07] dark:opacity-[0.08] text-accent-text animate-pulse-soft"
        fill="none"
      >
        <circle cx="300" cy="300" r="120" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="300" cy="300" r="190" stroke="currentColor" strokeWidth="1" strokeDasharray="6 10" />
        <circle cx="300" cy="300" r="260" stroke="currentColor" strokeWidth="0.9" />
      </svg>

      {/* Blurred organic Apple + Leaf silhouette (nutrition motif) */}
      <svg
        viewBox="0 0 260 260"
        className={`absolute ${
          isLanding
            ? 'right-[4%] top-[10%] w-[340px] h-[340px] opacity-[0.12] blur-[14px]'
            : 'right-[6%] bottom-[8%] w-[300px] h-[300px] opacity-[0.08] blur-[18px]'
        } text-accent-text animate-float-slow`}
        fill="currentColor"
      >
        <path d="M135 58C138 34 159 19 184 20C182 44 162 60 135 58Z" />
        <path d="M130 76C106 58 64 65 49 99C33 135 49 199 80 230C94 244 110 242 123 234C127 231 133 231 137 234C150 242 166 244 180 230C211 199 227 135 211 99C196 65 154 58 130 76Z" />
      </svg>

      {/* Blurred secondary water-drop & leaf contour (hydration & freshness motif) */}
      <svg
        viewBox="0 0 220 220"
        className={`absolute ${
          isLanding
            ? 'left-[6%] bottom-[12%] w-[240px] h-[240px] opacity-[0.11] blur-[14px]'
            : 'left-[3%] bottom-[16%] w-[210px] h-[210px] opacity-[0.07] blur-[16px]'
        } text-cyan-400 animate-float-reverse`}
        fill="currentColor"
      >
        <path d="M110 24C110 24 52 96 52 138C52 170 78 196 110 196C142 196 168 170 168 138C168 96 110 24 110 24Z" />
      </svg>

      {/* Soft flowing athletic pulse line across mid-background */}
      <svg
        viewBox="0 0 1200 180"
        preserveAspectRatio="none"
        className={`absolute inset-x-0 ${
          isLanding ? 'top-[46%] opacity-[0.16]' : 'top-[32%] opacity-[0.08]'
        } w-full h-36 text-accent-text blur-[1.5px]`}
        fill="none"
      >
        <path
          d="M0 95 H320 L355 95 L380 42 L412 142 L442 74 L462 95 H780 L812 95 L834 52 L862 130 L888 80 L908 95 H1200"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-ecg"
        />
      </svg>
    </div>
  );
};
