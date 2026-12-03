import React from 'react';

interface BrandLogoProps {
  variant?: 'full' | 'emblem' | 'wordmark';
  size?: 'sm' | 'md' | 'lg';
  forceTheme?: 'light' | 'dark';
  showStudioSubtitle?: boolean;
  className?: string;
}

const EMBLEM_SIZES = {
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-14 w-14',
};

const WORDMARK_SIZES = {
  sm: 'h-4',
  md: 'h-5',
  lg: 'h-8',
};

export function BrandLogo({
  variant = 'full',
  size = 'md',
  forceTheme,
  showStudioSubtitle = false,
  className = '',
}: BrandLogoProps) {
  const wordmarkDarkFilter =
    forceTheme === 'dark'
      ? 'brightness-0 invert opacity-95'
      : forceTheme === 'light'
        ? ''
        : 'dark:brightness-0 dark:invert dark:opacity-95';

  const emblemFrame =
    forceTheme === 'dark'
      ? 'bg-white/95 ring-1 ring-white/15'
      : forceTheme === 'light'
        ? 'bg-white ring-1 ring-slate-200/80'
        : 'bg-white ring-1 ring-[var(--color-border-default)] dark:bg-white/95 dark:ring-white/15';

  const subtitleTone =
    forceTheme === 'dark'
      ? 'text-[#BAE6FD]/85'
      : forceTheme === 'light'
        ? 'text-slate-500'
        : 'text-[var(--color-text-muted)]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {(variant === 'full' || variant === 'emblem') && (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-xl p-1 ${EMBLEM_SIZES[size]} ${emblemFrame}`}
        >
          <img
            src="/assets/aistudio/Favicon_e181c020.png"
            alt="Emblema Kudula Learning Studio"
            className="h-full w-full object-contain"
          />
        </span>
      )}
      {(variant === 'full' || variant === 'wordmark') &&
        (showStudioSubtitle ? (
          <span className="flex flex-col items-start justify-center leading-none">
            <img
              src="/assets/aistudio/Wordmark_dd6435f3.png"
              alt="Kudula Learning Studio"
              className={`w-auto object-contain transition-opacity ${WORDMARK_SIZES[size]} ${wordmarkDarkFilter}`}
            />
            <span
              className={`mt-1 font-mono text-[8.5px] font-semibold uppercase tracking-[0.22em] whitespace-nowrap ${subtitleTone}`}
            >
              LEARNING STUDIO
            </span>
          </span>
        ) : (
          <img
            src="/assets/aistudio/Wordmark_dd6435f3.png"
            alt="Kudula"
            className={`w-auto object-contain transition-opacity ${WORDMARK_SIZES[size]} ${wordmarkDarkFilter}`}
          />
        ))}
    </span>
  );
}
