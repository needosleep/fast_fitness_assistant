import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  /** Controls responsive visibility of the wordmark so dense headers never overflow */
  textVisibility?: 'always' | 'app-header';
}

/**
 * Thematic FastFitnessAssistant logo:
 * Organic apple silhouette (nutrition) fused with an athletic pulse wave (fitness/activity).
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  textVisibility = 'always',
}) => {
  const iconBox =
    size === 'sm'
      ? 'w-8 h-8 rounded-xl'
      : size === 'lg'
        ? 'w-11 h-11 rounded-2xl'
        : 'w-9 h-9 rounded-xl';
  const titleSize =
    size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-lg' : 'text-[15px]';

  const textVisibilityClass =
    textVisibility === 'app-header' ? 'hidden sm:inline md:hidden lg:inline' : 'inline';

  return (
    <div className="inline-flex items-center gap-2 group select-none min-w-0">
      <div
        className={`${iconBox} relative flex items-center justify-center bg-accent text-accent-ink shadow-[0_6px_22px_rgba(184,249,53,0.28)] transition-transform duration-300 group-hover:scale-105 shrink-0`}
      >
        <svg
          viewBox="0 0 32 32"
          className="w-[72%] h-[72%]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M16.5 8.2C16.8 5.2 19.3 3.4 22.3 3.5C22.1 6.4 19.7 8.4 16.5 8.2Z"
            fill="currentColor"
          />
          <path
            d="M16 10.3C13.6 8.5 9.2 9.1 7.6 12.6C5.9 16.3 7.5 22.9 10.7 26.2C12.1 27.6 13.7 27.5 15.2 26.7C15.7 26.4 16.3 26.4 16.8 26.7C18.3 27.5 19.9 27.6 21.3 26.2C24.5 22.9 26.1 16.3 24.4 12.6C22.8 9.1 18.4 8.5 16 10.3Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 18.2H12.2L14.2 14.3L16.7 21.5L18.9 16.8L20.4 18.2H23.6"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <span className={`${textVisibilityClass} ${titleSize} font-bold tracking-tight text-ink whitespace-nowrap`}>
        Fast<span className="text-accent-text">Fitness</span>Assistant
      </span>
    </div>
  );
};
