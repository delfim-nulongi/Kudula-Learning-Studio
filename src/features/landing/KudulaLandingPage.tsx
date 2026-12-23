import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BrandLogo } from '@/src/components/ui/BrandLogo';
import { LanguageConfirmPicker } from '@/src/components/ui/LanguageConfirmPicker';
import {
  PREPAID_BADGE_COPY,
  PREPAID_EXPIRY_NOTE_COPY,
} from '@/src/lib/commercial/planCatalog';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import { HeroFlipShowcase } from './HeroFlipShowcase';
import { InteractiveShowcaseSections } from './InteractiveShowcaseSections';
import { getFaqItems, getPricingPlans } from './landingData';
import {
  getCareerPillars,
  getEpistemicSteps,
  getImpactCards,
  getLandingNavLinks,
  getPassportSkills,
  getPersonalizedDimensions,
  getProblemCards,
  getStudioPillars,
  getValueMatrixRows,
} from './landingSectionsData';
import {
  RevealSection,
  ScrollProgressBar,
  StaggerGrid,
  StaggerItem,
} from './LandingMotion';
import { WaitlistPrioritySection } from './WaitlistPrioritySection';

interface KudulaLandingPageProps {
  onGoLogin: () => void;
  onGoRegister: () => void;
}

export function KudulaLandingPage({
  onGoLogin,
  onGoRegister,
}: KudulaLandingPageProps) {
  const { resolvedTheme, setThemeMode, locale, t, openLegalDocument } = useApp();
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  const prefersReduced = useReducedMotion();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<number | null>(1);
  const [failedStudioImages, setFailedStudioImages] = useState<Record<string, boolean>>({});

  const navLinks = useMemo(() => getLandingNavLinks(locale), [locale]);
  const problemCards = useMemo(() => getProblemCards(locale), [locale]);
  const impactCards = useMemo(() => getImpactCards(locale), [locale]);
  const epistemicSteps = useMemo(() => getEpistemicSteps(locale), [locale]);
  const studioPillars = useMemo(() => getStudioPillars(locale), [locale]);
  const personalizedDimensions = useMemo(() => getPersonalizedDimensions(locale), [locale]);
  const valueMatrixRows = useMemo(() => getValueMatrixRows(locale), [locale]);
  const careerPillars = useMemo(() => getCareerPillars(locale), [locale]);
  const passportSkills = useMemo(() => getPassportSkills(locale), [locale]);
  const pricingPlans = useMemo(() => getPricingPlans(locale), [locale]);
  const faqItems = useMemo(() => getFaqItems(locale), [locale]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  return (
    <div className="min-h-screen w-full bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      {/* TOP BAR — 3 Clean Zones, Single-Line, Hairline Scroll Progress */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-6 sm:px-8">
          <button
            type="button"
            onClick={scrollToTop}
            aria-label={L({ pt: 'Kudula Learning Studio — voltar ao topo', en: 'Kudula Learning Studio — back to top', fr: 'Kudula Learning Studio — retour en haut' })}
            className="shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-2"
          >
            <BrandLogo variant="full" size="sm" showStudioSubtitle />
          </button>

          <nav
            aria-label={L({ pt: 'Navegação principal', en: 'Primary navigation', fr: 'Navigation principale' })}
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[var(--color-text-secondary)]"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap shrink-0 hover:text-[var(--color-text-primary)] transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageConfirmPicker compact />

            <button
              type="button"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={L({ pt: 'Alternar tema Claro/Escuro', en: 'Toggle Light/Dark theme', fr: 'Basculer le thème Clair/Sombre' })}
              title={resolvedTheme === 'dark' ? t('theme.light') : t('theme.dark')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            >
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onGoLogin}
              className="hidden sm:inline-flex h-9 items-center px-3 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {L({ pt: 'Entrar', en: 'Sign in', fr: 'Connexion' })}
            </button>

            <button
              type="button"
              onClick={onGoRegister}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] dark:bg-[var(--color-action-primary)] px-4 text-xs sm:text-sm font-semibold text-white dark:text-[#001E2F] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              {L({ pt: 'Começar Gratuitamente', en: 'Start Free', fr: 'Commencer Gratuitement' })}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={L({ pt: 'Abrir menu de navegação', en: 'Open navigation menu', fr: 'Ouvrir le menu' })}
              aria-expanded={mobileMenuOpen}
              className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="lg:hidden border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-6 py-4 space-y-3"
            >
              <nav className="flex flex-col gap-2">
                {navLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2 text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-action-primary)]"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-border-default)]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onGoLogin();
                  }}
                  className="flex-1 rounded-lg border border-[var(--color-border-strong)] py-2.5 text-sm font-semibold text-[var(--color-text-primary)] cursor-pointer"
                >
                  {L({ pt: 'Entrar', en: 'Sign in', fr: 'Connexion' })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onGoRegister();
                  }}
                  className="flex-1 rounded-lg bg-[var(--color-action-primary)] py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  {L({ pt: 'Criar Conta', en: 'Create Account', fr: 'Créer un Compte' })}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <ScrollProgressBar />
      </header>

      <main className="w-full pt-16">
        {/* SECTION 1 — HERO */}
        <section className="relative w-full overflow-hidden bg-[#0E1729] text-white py-14 sm:py-20 lg:py-24">
          <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#39B8FD]/15 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 right-0 h-[440px] w-[440px] rounded-full bg-[#006591]/25 blur-3xl" />

          <div className="relative mx-auto w-full max-w-7xl px-6 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6 flex flex-col items-start gap-6">
                <p className="font-mono text-xs font-medium tracking-wide text-[#7DD3FC]">
                  {L({
                    pt: 'Inteligência para Aprender · Orientação para Crescer · Angola → Global',
                    en: 'Intelligence to Learn · Guidance to Grow · Angola → Global',
                    fr: 'Intelligence pour Apprendre · Orientation pour Grandir · Angola → Global',
                  })}
                </p>

                <h1 className="text-4xl sm:text-5xl xl:text-[3.5rem] font-extrabold leading-[1.08] tracking-tight text-white text-balance">
                  {L({ pt: 'Aprenda melhor.', en: 'Learn better.', fr: 'Apprenez mieux.' })}
                  <br />
                  {L({ pt: 'Compreenda mais.', en: 'Understand deeper.', fr: 'Comprenez plus.' })}
                  <br />
                  <span className="text-[#7DD3FC]">
                    {L({ pt: 'Vá mais longe.', en: 'Go further.', fr: 'Allez plus loin.' })}
                  </span>
                </h1>

                <p className="max-w-xl text-base sm:text-lg leading-relaxed text-[#CBD5E1]">
                  {L({
                    pt: 'O conhecimento adapta-se a si. Transforme PDFs extensos, normas corporativas e matérias complexas em domínio real com a Smart Library, o Learning Studio e o Tutor Kudu — com rigor documental e sem perder tempo.',
                    en: 'Knowledge adapts to you. Turn dense PDFs, corporate regulations, and complex subjects into lasting mastery with Smart Library, Learning Studio, and Tutor Kudu — with verifiable rigor and zero wasted time.',
                    fr: 'Le savoir s’adapte à vous. Transformez vos longs PDF, normes d’entreprise et matières complexes en maîtrise réelle grâce à Smart Library, Learning Studio et Tuteur Kudu.',
                  })}
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto pt-1">
                  <button
                    type="button"
                    onClick={onGoRegister}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    <span>{L({ pt: 'Começar gratuitamente', en: 'Get started free', fr: 'Commencer gratuitement' })}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <a
                    href="#como-funciona"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] hover:bg-white/12 px-6 py-3.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>{L({ pt: 'Ver como funciona', en: 'See how it works', fr: 'Voir comment ça marche' })}</span>
                    <ArrowDown className="h-4 w-4" />
                  </a>
                </div>

                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                    <ShieldCheck className="h-4 w-4 text-[#39B8FD]" />
                    {L({ pt: 'Sem cartão de crédito', en: 'No credit card required', fr: 'Sans carte bancaire' })}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {L({
                      pt: 'Experimente com os seus próprios documentos',
                      en: 'Try with your own documents',
                      fr: 'Essayez avec vos propres documents',
                    })}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {L({
                      pt: 'Privacidade APD Lei n.º 22/11',
                      en: 'APD Law No. 22/11 Privacy',
                      fr: 'Confidentialité APD Loi n° 22/11',
                    })}
                  </span>
                </p>
              </div>

              <div className="lg:col-span-6 w-full">
                <HeroFlipShowcase onSelectCta={onGoRegister} />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2 — THE PROBLEM */}
        <section id="problema" className="w-full bg-[var(--color-bg-canvas)] py-16 lg:py-24">
          <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
            <RevealSection className="max-w-3xl mb-12">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                {L({ pt: 'Identificação Real', en: 'The Core Challenge', fr: 'Constat Réel' })}
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                {L({
                  pt: 'Aprender nunca foi tão importante. Mas também nunca pareceu tão difícil.',
                  en: 'Learning has never mattered more. Yet it has never felt harder.',
                  fr: 'Apprendre n’a jamais été aussi essentiel — ni paru aussi complexe.',
                })}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'A sobrecarga digital substituiu a curiosidade por exaustão cognitiva. A maioria das ferramentas apenas acumula texto sem construir entendimento duradouro.',
                  en: 'Digital overload has replaced curiosity with cognitive fatigue. Most tools only store text without building durable understanding.',
                  fr: 'La surcharge numérique a remplacé la curiosité par la fatigue cognitive. La plupart des outils accumulent des fichiers sans construire une compréhension durable.',
                })}
              </p>
            </RevealSection>

            <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {problemCards.map((card) => (
                <StaggerItem key={card.index}>
                  <article className="flex h-full flex-col justify-between rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 hover:border-[var(--color-border-strong)] transition-colors">
                    <div className="space-y-3">
                      <p className="font-mono text-xs font-semibold text-[var(--color-action-primary)] tabular-nums">
                        {card.index} {card.kicker}
                      </p>
                      <h3 className="text-base font-bold text-[var(--color-text-primary)]">{card.title}</h3>
                      <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{card.body}</p>
                    </div>
                    <p className="mt-6 pt-3 border-t border-[var(--color-border-default)] text-xs font-medium text-[var(--color-text-muted)]">
                      {card.impact}
                    </p>
                  </article>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </div>
        </section>

        {/* SECTION 3 — MEASURABLE IMPACT (4 horizontal cards) */}
        <section
          id="impacto-nacional"
          className="w-full bg-[var(--color-bg-subtle)] py-16 lg:py-24 border-t border-[var(--color-border-default)]"
        >
          <div className="mx-auto w-full max-w-[1560px] px-4 sm:px-6 lg:px-8">
            <RevealSection className="text-center max-w-3xl mx-auto mb-10">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                {L({ pt: 'Impacto Mensurável', en: 'Measurable Impact', fr: 'Impact Mesurable' })}
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                {L({
                  pt: 'Construído para os ambientes mais exigentes de Angola',
                  en: 'Built for the most demanding academic & corporate environments',
                  fr: 'Conçu pour les environnements académiques et professionnels les plus exigeants',
                })}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Dos estudantes universitários às direcções académicas e equipas corporativas de seguros, capital humano, finanças, contabilidade e banca.',
                  en: 'From university students and academic leadership to corporate teams across insurance, HR, finance, accounting, and banking.',
                  fr: 'Des étudiants universitaires aux directions académiques et équipes d’assurance, RH, finance, comptabilité et banque.',
                })}
              </p>
            </RevealSection>

            <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              {impactCards.map((card) => {
                const Icon = card.icon;
                return (
                  <StaggerItem key={card.title}>
                    <article className="flex h-full flex-col justify-between rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10.5px] font-semibold text-[var(--color-action-primary)] leading-tight truncate">
                            {card.kicker}
                          </span>
                          <Icon className="h-4 w-4 text-[var(--color-action-primary)] shrink-0" />
                        </div>
                        <h3 className="text-[15px] font-bold leading-snug text-[var(--color-text-primary)]">{card.title}</h3>
                        <p className="text-xs leading-snug text-[var(--color-text-secondary)]">{card.body}</p>
                        <ul className="space-y-1 pt-0.5">
                          {card.highlights.map((item) => (
                            <li key={item} className="flex items-start gap-1.5 text-[11.5px] leading-snug font-medium text-[var(--color-text-primary)]">
                              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-3.5 pt-3 border-t border-[var(--color-border-default)] space-y-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] font-mono text-[11px] font-bold text-white">
                            {card.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">{card.personName}</p>
                            <p className="text-[11px] text-[var(--color-text-muted)] truncate">{card.personRole}</p>
                          </div>
                        </div>
                        <blockquote className="text-[11.5px] leading-snug italic text-[var(--color-text-secondary)]">
                          {card.quote}
                        </blockquote>
                      </div>
                    </article>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>
          </div>
        </section>

        {/* SECTION 4 — PRIORITY WAITLIST */}
        <WaitlistPrioritySection />

        {/* SECTION 5 — EPISTEMIC LOOP */}
        <section
          id="como-funciona"
          className="w-full bg-[var(--color-bg-surface)] py-16 lg:py-24 border-t border-[var(--color-border-default)]"
        >
          <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
            <RevealSection className="text-center max-w-3xl mx-auto mb-12">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                {L({ pt: 'O Ciclo Central Kudula', en: 'The Core Kudula Loop', fr: 'Le Cycle Central Kudula' })}
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                {L({
                  pt: 'Não é apenas uma plataforma para estudar. É um ecossistema para evoluir.',
                  en: 'Not just a study platform. A complete ecosystem to grow.',
                  fr: 'Pas seulement une plateforme d’étude. Un écosystème complet pour évoluer.',
                })}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'A Kudula unifica documentos, diálogo socrático, repetição espaçada e aplicação prática num ciclo contínuo de cinco etapas interligadas.',
                  en: 'Kudula unifies documents, Socratic dialogue, spaced repetition, and practical application in one continuous five-step cycle.',
                  fr: 'Kudula réunit documents, dialogue socratique, répétition espacée et application pratique en un cycle continu de cinq étapes.',
                })}
              </p>
            </RevealSection>

            <StaggerGrid className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {epistemicSteps.map((item) => (
                <StaggerItem key={item.step}>
                  <article
                    className={`flex h-full flex-col justify-between rounded-2xl p-5 transition-colors ${
                      item.dark
                        ? 'bg-[#131B2E] text-white border border-[#1E2E4A]'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] border border-[var(--color-border-default)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
                            item.dark
                              ? 'bg-[#0284C7] text-white'
                              : 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                          }`}
                        >
                          {item.step}
                        </span>
                        <span className={`font-mono text-[11px] font-medium ${item.dark ? 'text-[#7DD3FC]' : 'text-[var(--color-action-primary)]'}`}>
                          {item.phase}
                        </span>
                      </div>
                      <h3 className="text-base font-bold">{item.title}</h3>
                      <p className={`text-xs sm:text-sm leading-relaxed ${item.dark ? 'text-[#CBD5E1]' : 'text-[var(--color-text-secondary)]'}`}>
                        {item.body}
                      </p>
                    </div>
                    <p className={`mt-5 pt-3 border-t text-xs font-semibold ${item.dark ? 'border-white/15 text-[#7DD3FC]' : 'border-[var(--color-border-default)] text-[var(--color-action-primary)]'}`}>
                      {item.tag}
                    </p>
                  </article>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </div>
        </section>

        {/* SECTIONS 6, 7 & 8 — DEMOS, SMART LIBRARY & LIVE TUTOR KUDU */}
        <InteractiveShowcaseSections onGoRegister={onGoRegister} />

        {/* SECTION 9 — LEARNING STUDIO */}
        <section id="cursos" className="w-full bg-[var(--color-bg-canvas)] py-16 lg:py-24 border-t border-[var(--color-border-default)]">
          <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
            <RevealSection className="max-w-3xl mb-12">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                Learning Studio
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                {L({
                  pt: 'Não fique apenas a ler. Experimente, pratique e aplique.',
                  en: 'Don’t just read passively. Experiment, practice, and apply.',
                  fr: 'Ne vous contentez pas de lire. Expérimentez, pratiquez et appliquez.',
                })}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'O Learning Studio transforma apontamentos e livros teóricos num ambiente prático de síntese, audição, reflexão e consolidação contínua.',
                  en: 'Learning Studio turns lecture notes and dense books into a practical workspace for synthesis, listening, reflection, and continuous retention.',
                  fr: 'Le Learning Studio transforme vos cours et ouvrages en un espace pratique de synthèse, d’écoute, de réflexion et de consolidation.',
                })}
              </p>
            </RevealSection>

            <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {studioPillars.map((pillar) => {
                const Icon = pillar.icon;
                const imgFailed = Boolean(failedStudioImages[pillar.id]);
                return (
                  <StaggerItem key={pillar.id} className="h-full">
                    <article className="group flex h-full flex-col sm:flex-row items-stretch justify-between gap-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 hover:border-[var(--color-border-strong)] transition-colors">
                      <div className="flex flex-1 flex-col justify-between gap-3.5 min-w-0">
                        <div className="space-y-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                              <Icon className="h-4 w-4" />
                            </div>
                            <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)] tabular-nums">
                              {L({ pt: 'Pilar', en: 'Pillar', fr: 'Pilier' })} {pillar.number}
                            </span>
                          </div>
                          <h3 className="text-base sm:text-[17px] font-bold leading-snug text-[var(--color-text-primary)]">{pillar.title}</h3>
                          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{pillar.body}</p>
                        </div>
                      </div>

                      <div className="relative shrink-0 w-full sm:w-36 md:w-40 aspect-[4/3] sm:aspect-square self-center overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]">
                        {!imgFailed ? (
                          <img
                            src={pillar.imageUrl}
                            alt={pillar.imageAlt}
                            referrerPolicy="no-referrer"
                            onError={() => setFailedStudioImages((prev) => ({ ...prev, [pillar.id]: true }))}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--color-bg-container)] to-[var(--color-bg-subtle)]">
                            <Icon className="h-9 w-9 text-[var(--color-action-primary)]" />
                          </div>
                        )}
                      </div>
                    </article>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>
          </div>
        </section>

        {/* SECTION 10 — PERSONALIZED INTELLIGENCE & CAREER */}
        <section className="w-full bg-[var(--color-bg-surface)] py-16 lg:py-24 border-t border-[var(--color-border-default)]">
          <div className="mx-auto w-full max-w-7xl px-6 sm:px-8 space-y-20">
            <div>
              <RevealSection className="text-center max-w-3xl mx-auto mb-12">
                <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                  {L({
                    pt: 'Perfil Dinâmico de Inteligência',
                    en: 'Dynamic Intelligence Profile',
                    fr: 'Profil Dynamique d’Intelligence',
                  })}
                </p>
                <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                  {L({
                    pt: 'A sua jornada não precisa de ser igual à de toda a gente.',
                    en: 'Your learning journey does not have to look like everyone else’s.',
                    fr: 'Votre parcours d’apprentissage n’a pas à ressembler à celui de tout le monde.',
                  })}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'A Kudula adapta explicações, profundidade e revisões a partir de quatro dimensões transparentes que estão sempre sob o seu controlo.',
                    en: 'Kudula adapts explanations, depth, and reviews across four transparent dimensions that always stay under your control.',
                    fr: 'Kudula adapte explications, profondeur et révisions selon quatre dimensions transparentes toujours sous votre contrôle.',
                  })}
                </p>
              </RevealSection>

              <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {personalizedDimensions.map((dim) => (
                  <StaggerItem key={dim.index}>
                    <article className="flex h-full flex-col justify-between rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-6">
                      <div className="space-y-2.5">
                        <p className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">{dim.index}</p>
                        <h3 className="text-base font-bold text-[var(--color-text-primary)]">{dim.title}</h3>
                        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{dim.body}</p>
                      </div>
                      <p className="mt-5 pt-3 border-t border-[var(--color-border-default)] text-xs font-medium text-[var(--color-text-primary)]">
                        {dim.note}
                      </p>
                    </article>
                  </StaggerItem>
                ))}
              </StaggerGrid>
            </div>

            <div id="carreira" className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center pt-6 border-t border-[var(--color-border-default)]">
              <RevealSection className="lg:col-span-6 space-y-5">
                <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                  {L({ pt: 'Carreira & Competências', en: 'Career & Competencies', fr: 'Carrière & Compétences' })}
                </p>
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                  {L({
                    pt: 'O conhecimento que adquire hoje pode abrir oportunidades amanhã.',
                    en: 'The knowledge you build today can unlock tomorrow’s opportunities.',
                    fr: 'Les connaissances acquises aujourd’hui ouvrent les opportunités de demain.',
                  })}
                </h2>
                <p className="text-base leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Conecte o rigor dos seus estudos académicos e profissionais às exigências concretas do mercado de trabalho.',
                    en: 'Connect the rigor of your academic and professional study directly to real-world career demands.',
                    fr: 'Reliez la rigueur de vos études académiques et professionnelles aux exigences réelles du marché.',
                  })}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {careerPillars.map(({ icon: Icon, title, body }) => (
                    <div key={title} className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-1.5">
                      <Icon className="h-5 w-5 text-[var(--color-action-primary)]" />
                      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{title}</h3>
                      <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">{body}</p>
                    </div>
                  ))}
                </div>
              </RevealSection>

              <RevealSection delay={0.08} className="lg:col-span-6">
                <div className="rounded-2xl bg-[#131B2E] text-white p-6 sm:p-7 shadow-xl space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5 text-[#7DD3FC]" />
                      <span className="text-sm font-bold">
                        {L({ pt: 'Passaporte de Competências Kudula', en: 'Kudula Skills Passport', fr: 'Passeport de Compétences Kudula' })}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#7DD3FC]">
                      {L({ pt: 'Progresso Verificável', en: 'Verifiable Progress', fr: 'Progrès Vérifiable' })}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {passportSkills.map((skill) => (
                      <div key={skill.code} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.06] border border-white/10 p-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#006591] font-mono text-xs font-bold text-white">
                            {skill.code}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-white truncate">{skill.title}</p>
                            <p className="font-mono text-[11px] text-[#94A3B8] tabular-nums">{skill.meta}</p>
                          </div>
                        </div>
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#39B8FD]" />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 text-xs text-[#94A3B8]">
                    <span>{L({ pt: 'Actualizado a partir do seu histórico real', en: 'Updated from your real study history', fr: 'Mis à jour depuis votre historique réel' })}</span>
                    <button type="button" onClick={onGoRegister} className="font-semibold text-[#7DD3FC] hover:text-white transition-colors cursor-pointer">
                      {L({ pt: 'Começar o meu perfil →', en: 'Start my profile →', fr: 'Créer mon profil →' })}
                    </button>
                  </div>
                </div>
              </RevealSection>
            </div>
          </div>
        </section>

        {/* SECTION 11 — VALUE MATRIX & PRICING */}
        <section id="beneficios" className="w-full bg-[var(--color-bg-subtle)] py-16 lg:py-24 border-t border-[var(--color-border-default)]">
          <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
            <RevealSection className="text-center max-w-3xl mx-auto mb-12">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                {L({ pt: 'Tradução em Valor Real', en: 'Real-World Outcomes', fr: 'Valeur Concrète' })}
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                {L({
                  pt: 'Mais clareza para aprender. Mais confiança para evoluir.',
                  en: 'More clarity to learn. More confidence to advance.',
                  fr: 'Plus de clarté pour apprendre. Plus de confiance pour progresser.',
                })}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Cada capacidade da Kudula traduz-se num resultado concreto para a sua rotina de estudo ou trabalho.',
                  en: 'Every Kudula capability translates into a tangible outcome for your study or work routine.',
                  fr: 'Chaque fonctionnalité de Kudula se traduit par un résultat concret dans votre quotidien.',
                })}
              </p>
            </RevealSection>

            <RevealSection className="overflow-x-auto">
              <div className="min-w-[600px] rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
                <div className="grid grid-cols-12 bg-[var(--color-bg-container)] px-6 py-3.5 text-xs font-bold text-[var(--color-text-primary)]">
                  <div className="col-span-4">{L({ pt: 'O que a Kudula faz', en: 'What Kudula does', fr: 'Ce que fait Kudula' })}</div>
                  <div className="col-span-8 text-[var(--color-action-primary)]">
                    {L({ pt: 'O que ganha concretamente', en: 'What you gain in practice', fr: 'Ce que vous gagnez concrètement' })}
                  </div>
                </div>
                {valueMatrixRows.map((row, idx) => (
                  <div
                    key={row.capability}
                    className={`grid grid-cols-12 items-center px-6 py-4 text-sm border-t border-[var(--color-border-default)] ${
                      idx % 2 === 1 ? 'bg-[var(--color-bg-subtle)]/50' : ''
                    }`}
                  >
                    <div className="col-span-4 pr-4 font-semibold text-[var(--color-text-primary)]">{row.capability}</div>
                    <div className="col-span-8 text-[var(--color-text-secondary)] leading-relaxed">{row.outcome}</div>
                  </div>
                ))}
              </div>
            </RevealSection>
          </div>
        </section>

        <section id="planos" className="w-full bg-[var(--color-bg-canvas)] py-16 lg:py-24 border-t border-[var(--color-border-default)]">
          <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
            <RevealSection className="text-center max-w-3xl mx-auto mb-12">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                {L({ pt: 'Investimento Transparente', en: 'Transparent Pricing', fr: 'Tarification Transparente' })}
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                {L({ pt: 'Comece a sua evolução hoje', en: 'Start your progress today', fr: 'Commencez votre évolution aujourd’hui' })}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Explore gratuitamente e escolha o plano ideal para acompanhar os seus objectivos de estudo, investigação ou trabalho em equipa.',
                  en: 'Explore for free and choose the right plan to match your study, research, or team objectives.',
                  fr: 'Explorez gratuitement et choisissez le forfait idéal pour vos objectifs d’étude, de recherche ou d’équipe.',
                })}
              </p>
            </RevealSection>

            {/* Featured Short-Duration Pass: Passe Modo Exame (5.000 Kz / 7 dias) */}
            <RevealSection className="mb-6">
              <div className="rounded-2xl border-2 border-[var(--color-action-primary)]/60 bg-[var(--color-bg-surface)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-sm">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                      {L({
                        pt: 'Passe Modo Exame · Curta Duração',
                        en: 'Exam Mode Pass · Short Duration',
                        fr: 'Pass Mode Examen · Courte Durée',
                      })}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                      · {PREPAID_BADGE_COPY}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Passe Modo Exame — 7 Dias',
                      en: 'Exam Mode Pass — 7 Days',
                      fr: 'Pass Mode Examen — 7 Jours',
                    })}
                  </h3>
                  <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Acesso intensivo focado em simulados diagnósticos, revisão rápida de véspera, resolução de enunciados anteriores e descarga de PDF Leve (Modo Bolso).',
                      en: 'Intensive 7-day access focused on diagnostic mock exams, fast revision, past exam paper solving, and Pocket PDF downloads.',
                      fr: 'Accès intensif de 7 jours axé sur les examens blancs diagnostiques, la révision rapide et les téléchargements PDF Poche.',
                    })}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--color-border-default)] pt-4 lg:pt-0 lg:pl-6">
                  <div className="lg:text-right">
                    <span className="font-mono text-3xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                      5.000 Kz
                    </span>
                    <span className="ml-1.5 text-xs text-[var(--color-text-muted)]">
                      {L({ pt: '/ 7 dias', en: '/ 7 days', fr: '/ 7 jours' })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onGoRegister}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] hover:bg-[var(--color-action-hover)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--color-action-text)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {L({
                        pt: 'Ativar Passe 7 Dias',
                        en: 'Activate 7-Day Pass',
                        fr: 'Activer le Pass 7 Jours',
                      })}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </RevealSection>

            <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
              {pricingPlans.map((plan) => (
                <StaggerItem key={plan.id}>
                  <article
                    className={`flex h-full flex-col justify-between rounded-2xl p-6 transition-all ${
                      plan.highlighted
                        ? 'bg-[#131B2E] text-white border border-[#0284C7] shadow-xl lg:-translate-y-1.5'
                        : 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] border border-[var(--color-border-default)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold">{plan.name}</h3>
                        {plan.highlighted && (
                          <span className="font-mono text-[11px] font-semibold text-[#7DD3FC]">
                            {L({ pt: 'Mais escolhido', en: 'Most popular', fr: 'Plus choisi' })}
                          </span>
                        )}
                      </div>
                      <p className={`text-xs leading-relaxed ${plan.highlighted ? 'text-[#CBD5E1]' : 'text-[var(--color-text-secondary)]'}`}>
                        {plan.description}
                      </p>
                      <div className="pt-1 space-y-1">
                        <div>
                          <span className="font-mono text-3xl font-bold tracking-tight tabular-nums">{plan.priceLabel}</span>
                          <span className={`ml-1.5 text-xs ${plan.highlighted ? 'text-[#94A3B8]' : 'text-[var(--color-text-muted)]'}`}>
                            {plan.cadenceLabel}
                          </span>
                        </div>
                        {plan.id !== 'free' && (
                          <p
                            className={`text-[11px] font-medium leading-snug ${
                              plan.highlighted
                                ? 'text-[#7DD3FC]'
                                : 'text-[var(--color-action-primary)]'
                            }`}
                          >
                            {PREPAID_BADGE_COPY}
                          </p>
                        )}
                      </div>
                      <ul className="space-y-2.5 pt-2 border-t border-current/10">
                        {plan.features.map((feat) => (
                          <li
                            key={feat.text}
                            className={`flex items-start gap-2 text-xs leading-snug ${
                              !feat.included
                                ? plan.highlighted
                                  ? 'text-white/40'
                                  : 'text-[var(--color-text-muted)]'
                                : plan.highlighted
                                  ? 'text-[#E2EEFF]'
                                  : 'text-[var(--color-text-primary)]'
                            }`}
                          >
                            {feat.included ? (
                              <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${plan.highlighted ? 'text-[#39B8FD]' : 'text-[var(--color-action-primary)]'}`} />
                            ) : (
                              <X className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60" />
                            )}
                            <span>{feat.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-6">
                      <button
                        type="button"
                        onClick={onGoRegister}
                        className={`w-full rounded-xl py-2.5 px-4 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          plan.highlighted
                            ? 'bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-md'
                            : 'bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-container)] text-[var(--color-text-primary)] border border-[var(--color-border-default)]'
                        }`}
                      >
                        {plan.ctaLabel}
                      </button>
                    </div>
                  </article>
                </StaggerItem>
              ))}
            </StaggerGrid>

            <div className="mt-8 mx-auto max-w-3xl rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3 text-center text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
              <p>{PREPAID_EXPIRY_NOTE_COPY}</p>
            </div>
          </div>
        </section>

        {/* SECTION 12 — FAQ & STICKY CTA */}
        <section id="faq" className="w-full bg-[var(--color-bg-surface)] py-16 lg:py-24 border-t border-[var(--color-border-default)]">
          <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
            <RevealSection className="max-w-3xl mb-10">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                {L({ pt: 'Esclarecimentos Imediatos', en: 'Quick Answers', fr: 'Réponses Rapides' })}
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {L({ pt: 'Perguntas Frequentes', en: 'Frequently Asked Questions', fr: 'Questions Fréquentes' })}
              </h2>
              <p className="mt-2 text-base text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Respostas directas sobre funcionamento, privacidade e compatibilidade da Kudula.',
                  en: 'Direct answers about how Kudula works, data privacy, and device compatibility.',
                  fr: 'Réponses directes sur le fonctionnement, la confidentialité et la compatibilité de Kudula.',
                })}
              </p>
            </RevealSection>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              <div className="lg:col-span-7 flex flex-col gap-3">
                {faqItems.map((item) => {
                  const isOpen = openFaqId === item.id;
                  return (
                    <div key={item.id} className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
                      >
                        <span>{item.question}</span>
                        <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform duration-200 ${isOpen ? 'rotate-180 text-[var(--color-action-primary)]' : ''}`} />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className="overflow-hidden"
                          >
                            <p className="px-5 pb-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">{item.answer}</p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              <RevealSection className="lg:col-span-5 lg:sticky lg:top-24">
                <div className="relative overflow-hidden rounded-3xl bg-[#0E1729] px-6 py-10 sm:px-8 sm:py-12 text-left text-white shadow-2xl border border-white/10">
                  <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-[#39B8FD]/20 blur-3xl" />
                  <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-24 h-64 w-64 rounded-full bg-[#006591]/30 blur-3xl" />

                  <div className="relative z-10 flex flex-col items-start gap-5">
                    <p className="font-mono text-xs font-semibold tracking-wide text-[#7DD3FC]">
                      {L({
                        pt: 'Pronto para transformar a forma como aprende e trabalha?',
                        en: 'Ready to transform how you learn and work?',
                        fr: 'Prêt à transformer votre façon d’apprendre et de travailler ?',
                      })}
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white text-balance leading-tight">
                      {L({
                        pt: 'O próximo passo da sua evolução começa aqui.',
                        en: 'The next step in your growth starts here.',
                        fr: 'La prochaine étape de votre évolution commence ici.',
                      })}
                    </h2>
                    <p className="text-sm sm:text-base leading-relaxed text-[#CBD5E1]">
                      {L({
                        pt: 'Experimente gratuitamente com os seus próprios PDFs, converse com o Tutor Kudu e descubra uma rotina de conhecimento muito mais clara e produtiva.',
                        en: 'Try it free with your own PDFs, converse with Tutor Kudu, and discover a clearer, more productive knowledge routine.',
                        fr: 'Essayez gratuitement avec vos propres PDF, échangez avec le Tuteur Kudu et adoptez une routine plus claire et productive.',
                      })}
                    </p>
                    <div className="flex flex-col gap-3 pt-2 w-full">
                      <button
                        type="button"
                        onClick={onGoRegister}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer whitespace-nowrap"
                      >
                        <span>{L({ pt: 'Começar Gratuitamente Agora', en: 'Start Free Now', fr: 'Commencer Gratuitement' })}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={onGoLogin}
                        className="w-full inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/[0.06] hover:bg-white/12 px-6 py-3.5 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {L({ pt: 'Já tenho conta', en: 'I already have an account', fr: 'J’ai déjà un compte' })}
                      </button>
                    </div>
                    <p className="text-xs text-[#94A3B8] pt-1">
                      {L({
                        pt: 'Sem cartão de crédito · Activação imediata · Cancele quando quiser',
                        en: 'No credit card · Instant activation · Cancel anytime',
                        fr: 'Sans carte bancaire · Activation immédiate · Annulation libre',
                      })}
                    </p>
                  </div>
                </div>
              </RevealSection>
            </div>
          </div>
        </section>
      </main>

      {/* INSTITUTIONAL FOOTER */}
      <footer className="w-full border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]">
        <div className="mx-auto w-full max-w-7xl px-6 sm:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 mb-10">
            <div className="lg:col-span-2 space-y-3">
              <BrandLogo variant="full" size="sm" showStudioSubtitle />
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)] max-w-md">
                {L({
                  pt: 'Kudula Learning Studio — Inteligência para Aprender, Orientação para Crescer. Ecossistema cognitivo da Nulongi para estudantes, investigadores, autodidatas e equipas corporativas.',
                  en: 'Kudula Learning Studio — Intelligence to Learn, Guidance to Grow. Cognitive learning ecosystem by Nulongi for students, researchers, self-learners, and corporate teams.',
                  fr: 'Kudula Learning Studio — Intelligence pour Apprendre, Orientation pour Grandir. Écosystème cognitif de Nulongi pour étudiants, chercheurs, autodidactes et entreprises.',
                })}
              </p>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-action-primary)]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {L({
                    pt: 'Conformidade APD Lei n.º 22/11 · Protecção de Dados de Angola',
                    en: 'APD Law No. 22/11 Compliance · Angola Data Protection',
                    fr: 'Conformité APD Loi n° 22/11 · Protection des Données',
                  })}
                </span>
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">{L({ pt: 'Plataforma', en: 'Platform', fr: 'Plateforme' })}</p>
              <ul className="space-y-2 text-xs text-[var(--color-text-secondary)]">
                <li><a href="#smart-library" className="hover:text-[var(--color-text-primary)]">Smart Library</a></li>
                <li><a href="#tutor-kudu" className="hover:text-[var(--color-text-primary)]">{L({ pt: 'Tutor Kudu & Voz', en: 'Tutor Kudu & Voice', fr: 'Tuteur Kudu & Voix' })}</a></li>
                <li><a href="#cursos" className="hover:text-[var(--color-text-primary)]">Learning Studio</a></li>
                <li><a href="#carreira" className="hover:text-[var(--color-text-primary)]">{L({ pt: 'Competências & Carreira', en: 'Skills & Career', fr: 'Compétences & Carrière' })}</a></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">{L({ pt: 'Acesso', en: 'Access', fr: 'Accès' })}</p>
              <ul className="space-y-2 text-xs text-[var(--color-text-secondary)]">
                <li>
                  <button type="button" onClick={onGoRegister} className="hover:text-[var(--color-text-primary)] cursor-pointer">
                    {L({ pt: 'Criar conta gratuita', en: 'Create free account', fr: 'Créer un compte gratuit' })}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onGoLogin} className="hover:text-[var(--color-text-primary)] cursor-pointer">
                    {L({ pt: 'Entrar na conta', en: 'Sign in', fr: 'Se connecter' })}
                  </button>
                </li>
                <li><a href="#acesso-prioritario" className="hover:text-[var(--color-text-primary)]">{L({ pt: 'Cohort Beta Luanda', en: 'Luanda Beta Cohort', fr: 'Cohorte Bêta Luanda' })}</a></li>
                <li><a href="#planos" className="hover:text-[var(--color-text-primary)]">{L({ pt: 'Planos e Preçário', en: 'Plans & Pricing', fr: 'Plans & Tarifs' })}</a></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {L({ pt: 'Legal & Confiança', en: 'Legal & Trust', fr: 'Juridique & Confiance' })}
              </p>
              <ul className="space-y-2 text-xs text-[var(--color-text-secondary)]">
                <li>
                  <a
                    href="/legal/terms"
                    onClick={(e) => {
                      e.preventDefault();
                      openLegalDocument('terms');
                    }}
                    className="hover:text-[var(--color-text-primary)]"
                  >
                    {L({ pt: 'Termos e Condições de Uso', en: 'Terms of Use', fr: 'Conditions d’Utilisation' })}
                  </a>
                </li>
                <li>
                  <a
                    href="/legal/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      openLegalDocument('privacy');
                    }}
                    className="hover:text-[var(--color-text-primary)]"
                  >
                    {L({ pt: 'Política de Privacidade', en: 'Privacy Policy', fr: 'Politique de Confidentialité' })}
                  </a>
                </li>
                <li>
                  <a
                    href="/legal/copyright"
                    onClick={(e) => {
                      e.preventDefault();
                      openLegalDocument('copyright');
                    }}
                    className="hover:text-[var(--color-text-primary)]"
                  >
                    {L({ pt: 'Direitos de Autor (DMCA)', en: 'Copyright & DMCA', fr: 'Droits d’Auteur (DMCA)' })}
                  </a>
                </li>
                <li>
                  <a
                    href="/legal/cookies"
                    onClick={(e) => {
                      e.preventDefault();
                      openLegalDocument('cookies');
                    }}
                    className="hover:text-[var(--color-text-primary)]"
                  >
                    {L({ pt: 'Cookies e Telemetria KUI', en: 'Cookies & KUI Telemetry', fr: 'Cookies & Télémétrie KUI' })}
                  </a>
                </li>
                <li>
                  <a
                    href="/legal/minors"
                    onClick={(e) => {
                      e.preventDefault();
                      openLegalDocument('minors');
                    }}
                    className="hover:text-[var(--color-text-primary)]"
                  >
                    {L({ pt: 'Protecção de Menores', en: 'Minors Protection', fr: 'Protection des Mineurs' })}
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-6 text-xs text-[var(--color-text-muted)]">
            <p>
              © {new Date().getFullYear()} Kudula Learning Studio · Nulongi.{' '}
              {L({ pt: 'Todos os direitos reservados.', en: 'All rights reserved.', fr: 'Tous droits réservés.' })}
            </p>
            <p className="font-mono text-[11px]">
              {L({
                pt: 'Lei n.º 22/11 (APD) · Lei n.º 15/14 · RGPD · Luanda, Angola',
                en: 'Law No. 22/11 (APD) · Law No. 15/14 · GDPR · Luanda, Angola',
                fr: 'Loi n° 22/11 (APD) · Loi n° 15/14 · RGPD · Luanda, Angola',
              })}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
