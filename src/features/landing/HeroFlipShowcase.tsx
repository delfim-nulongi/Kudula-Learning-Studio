import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import { getHeroFlipSlides, type HeroFlipSlide } from './landingData';

const AUTO_ADVANCE_MS = 7200;
const FLIP_EASE = [0.22, 1, 0.36, 1] as const;

interface HeroFlipShowcaseProps {
  onSelectCta?: () => void;
}

export function HeroFlipShowcase({ onSelectCta }: HeroFlipShowcaseProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  const slides = useMemo(() => getHeroFlipSlides(locale), [locale]);
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHoveredOrFocused, setIsHoveredOrFocused] = useState(false);
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const isPaused = isHoveredOrFocused || manuallyPaused;
  const activeSlide: HeroFlipSlide = slides[activeIndex] ?? slides[0];

  const goToIndex = useCallback(
    (nextIndex: number, explicitDir?: 1 | -1) => {
      const total = slides.length;
      const wrapped = ((nextIndex % total) + total) % total;
      if (wrapped === activeIndex) return;
      const inferredDir: 1 | -1 =
        explicitDir ?? (wrapped > activeIndex ? 1 : -1);
      setDirection(inferredDir);
      setActiveIndex(wrapped);
    },
    [activeIndex, slides.length],
  );

  const handleNext = useCallback(() => {
    goToIndex(activeIndex + 1, 1);
  }, [activeIndex, goToIndex]);

  const handlePrev = useCallback(() => {
    goToIndex(activeIndex - 1, -1);
  }, [activeIndex, goToIndex]);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, slides.length]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    }
  };

  const flipVariants = prefersReduced
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        enter: (dir: 1 | -1) => ({
          rotateY: dir > 0 ? 72 : -72,
          scale: 0.94,
          opacity: 0,
        }),
        center: {
          rotateY: 0,
          scale: 1,
          opacity: 1,
        },
        exit: (dir: 1 | -1) => ({
          rotateY: dir > 0 ? -72 : 72,
          scale: 0.94,
          opacity: 0,
        }),
      };

  const hasImageError = Boolean(failedImages[activeSlide.id]);

  return (
    <div
      className="w-full flex flex-col gap-4 select-none"
      onMouseEnter={() => setIsHoveredOrFocused(true)}
      onMouseLeave={() => setIsHoveredOrFocused(false)}
      onFocus={() => setIsHoveredOrFocused(true)}
      onBlur={() => setIsHoveredOrFocused(false)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="region"
      aria-roledescription={L({ pt: 'carrossel', en: 'carousel', fr: 'carrousel' })}
      aria-label={L({
        pt: 'Histórias reais de utilizadores da Kudula',
        en: 'Real stories from Kudula users',
        fr: 'Histoires réelles des utilisateurs de Kudula',
      })}
    >
      {/* 3D Flip Stage */}
      <div className="relative w-full [perspective:1400px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 -bottom-2.5 top-3 rounded-2xl border border-white/10 bg-white/[0.04]"
        />

        <div className="relative aspect-[4/3] sm:aspect-[16/12] w-full [transform-style:preserve-3d]">
          <AnimatePresence initial={false} custom={direction} mode="wait">
            <motion.article
              key={`${activeSlide.id}-${locale}`}
              custom={direction}
              variants={flipVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                duration: prefersReduced ? 0.25 : 0.62,
                ease: FLIP_EASE,
              }}
              className="absolute inset-0 overflow-hidden rounded-2xl border border-white/15 bg-[#101A2E] shadow-2xl [backface-visibility:hidden]"
            >
              {!hasImageError ? (
                <img
                  src={activeSlide.imageUrl}
                  alt={activeSlide.imageAlt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [activeSlide.id]: true }))
                  }
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#131B2E] via-[#1B2C4A] to-[#004C6E] p-8 text-center">
                  <Sparkles className="h-10 w-10 text-[#39B8FD]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-white">
                    {activeSlide.personaKicker}
                  </p>
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080F1E]/96 via-[#080F1E]/60 to-[#080F1E]/18"
              />

              <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-2 text-xs font-medium text-[#E2EEFF] drop-shadow-xs">
                  <span className="font-semibold text-white">{activeSlide.personaKicker}</span>
                  <span aria-hidden="true" className="text-white/50">
                    ·
                  </span>
                  <span className="hidden sm:inline text-[#C9E6FF]">
                    {activeSlide.contextLocation}
                  </span>
                </div>

                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#C9E6FF]">
                  {String(activeIndex + 1).padStart(2, '0')} /{' '}
                  {String(slides.length).padStart(2, '0')}
                </span>
              </div>

              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex flex-col gap-2.5">
                <p className="text-xs font-medium tracking-wide text-[#7DD3FC]">
                  {activeSlide.problemSolved}
                </p>

                <blockquote className="text-sm sm:text-[16px] font-semibold leading-snug text-white text-balance">
                  {activeSlide.quote}
                </blockquote>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/15">
                  <span className="text-xs text-[#CBD5E1]">{activeSlide.outcomeMetric}</span>
                  {onSelectCta && (
                    <button
                      type="button"
                      onClick={onSelectCta}
                      className="text-xs font-semibold text-[#7DD3FC] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {L({ pt: 'Experimentar agora →', en: 'Try now →', fr: 'Essayer maintenant →' })}
                    </button>
                  )}
                </div>
              </div>
            </motion.article>
          </AnimatePresence>
        </div>
      </div>

      {/* Flip Controls Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/12">
          {!isPaused && !prefersReduced ? (
            <motion.div
              key={`progress-${activeSlide.id}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
              className="h-full w-full origin-left bg-[#39B8FD]"
            />
          ) : (
            <div className="h-full w-1/3 bg-[#39B8FD]/70" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1 rounded-xl bg-white/[0.06] p-1 border border-white/10"
            role="tablist"
            aria-label={L({
              pt: 'Escolher perfil de utilizador',
              en: 'Choose user profile',
              fr: 'Choisir un profil utilisateur',
            })}
          >
            {slides.map((slide, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => goToIndex(idx)}
                  className={`relative rounded-lg px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-[#081322]' : 'text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hero-flip-active-pill"
                      transition={{ duration: 0.22, ease: FLIP_EASE }}
                      className="absolute inset-0 rounded-lg bg-[#39B8FD]"
                    />
                  )}
                  <span className="relative z-10">{slide.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setManuallyPaused((p) => !p)}
              aria-label={
                manuallyPaused
                  ? L({
                      pt: 'Retomar transição automática',
                      en: 'Resume auto-advance',
                      fr: 'Reprendre la transition automatique',
                    })
                  : L({
                      pt: 'Pausar transição automática',
                      en: 'Pause auto-advance',
                      fr: 'Mettre en pause la transition',
                    })
              }
              title={
                manuallyPaused
                  ? L({ pt: 'Retomar rotação automática', en: 'Resume auto-rotation', fr: 'Reprendre la rotation' })
                  : L({ pt: 'Pausar rotação automática', en: 'Pause auto-rotation', fr: 'Mettre en pause' })
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#E2EEFF] hover:bg-white/15 transition-colors cursor-pointer"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={handlePrev}
              aria-label={L({ pt: 'Cena anterior', en: 'Previous scene', fr: 'Scène précédente' })}
              title={L({ pt: 'Cena anterior', en: 'Previous scene', fr: 'Scène précédente' })}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#E2EEFF] hover:bg-white/15 transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label={L({ pt: 'Próxima cena', en: 'Next scene', fr: 'Scène suivante' })}
              title={L({ pt: 'Próxima cena', en: 'Next scene', fr: 'Scène suivante' })}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#E2EEFF] hover:bg-white/15 transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
