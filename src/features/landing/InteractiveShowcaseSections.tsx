import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  FileUp,
  Layers,
  Pause,
  Play,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getLocaleNativeName, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import {
  DEMO_WORKSPACE_BACKDROP_URL,
  getDemoChapters,
  getSampleFlashcards,
  getTutorScenarios,
  type TutorPerspectiveId,
} from './landingData';
import { RevealSection } from './LandingMotion';

interface InteractiveShowcaseSectionsProps {
  onGoRegister: () => void;
}

export function InteractiveShowcaseSections({
  onGoRegister,
}: InteractiveShowcaseSectionsProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  const prefersReduced = useReducedMotion();

  const demoChapters = useMemo(() => getDemoChapters(locale), [locale]);
  const sampleFlashcards = useMemo(() => getSampleFlashcards(locale), [locale]);
  const tutorScenarios = useMemo(() => getTutorScenarios(locale), [locale]);

  const [activeDemoId, setActiveDemoId] = useState<number>(1);
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false);
  const [demoElapsed, setDemoElapsed] = useState<number>(18);
  const [backdropFailed, setBackdropFailed] = useState(false);

  const activeDemo =
    demoChapters.find((c) => c.id === activeDemoId) ?? demoChapters[0];

  useEffect(() => {
    setDemoElapsed(Math.round((activeDemo.progressPercent / 100) * activeDemo.durationSeconds));
    setDemoPlaying(false);
  }, [activeDemo.id, activeDemo.durationSeconds, activeDemo.progressPercent]);

  useEffect(() => {
    if (!demoPlaying) return;
    const timer = window.setInterval(() => {
      setDemoElapsed((prev) => {
        if (prev + 1 >= activeDemo.durationSeconds) {
          setDemoPlaying(false);
          return activeDemo.durationSeconds;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [demoPlaying, activeDemo.durationSeconds]);

  const formatSec = (s: number) => {
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };
  const liveProgressRatio = Math.min(1, demoElapsed / activeDemo.durationSeconds);

  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [fsrsRating, setFsrsRating] = useState<'hard' | 'good' | 'easy' | null>(null);
  const activeCard = sampleFlashcards[flashcardIndex] ?? sampleFlashcards[0];

  const fsrsFeedback = fsrsRating
    ? {
        hard: L({
          pt: 'Agendado pelo FSRS para revisão em 1 dia — reforço prioritário.',
          en: 'Scheduled by FSRS for review in 1 day — priority reinforcement.',
          fr: 'Programmé par FSRS pour révision dans 1 jour — renforcement prioritaire.',
        }),
        good: L({
          pt: 'Excelente retenção — próxima revisão agendada para 3 dias.',
          en: 'Great retention — next review scheduled in 3 days.',
          fr: 'Excellente rétention — prochaine révision prévue dans 3 jours.',
        }),
        easy: L({
          pt: 'Conceito consolidado — próxima revisão agendada para 7 dias.',
          en: 'Concept mastered — next review scheduled in 7 days.',
          fr: 'Concept consolidé — prochaine révision prévue dans 7 jours.',
        }),
      }[fsrsRating]
    : null;

  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [perspective, setPerspective] = useState<TutorPerspectiveId>('exemplos');
  const activeScenario = tutorScenarios[scenarioIdx] ?? tutorScenarios[0];
  const activeResponse = activeScenario.responses[perspective];

  const librarySteps = [
    {
      icon: FileUp,
      title: L({
        pt: '01. Importe qualquer ficheiro',
        en: '01. Import any file',
        fr: '01. Importez tout type de fichier',
      }),
      body: L({
        pt: 'Arraste PDFs (mesmo digitalizados com OCR), Word, PowerPoint, folhas Excel ou texto simples com preservação de páginas.',
        en: 'Drag PDFs (including scanned OCR), Word, PowerPoint, Excel sheets, or plain text while preserving exact pages.',
        fr: 'Glissez vos PDF (même scannés avec OCR), Word, PowerPoint, Excel ou texte brut tout en préservant les pages.',
      }),
    },
    {
      icon: Layers,
      title: L({
        pt: '02. Leia e organize com conforto',
        en: '02. Read and organize effortlessly',
        fr: '02. Lisez et organisez confortablement',
      }),
      body: L({
        pt: 'Texto limpo de borda a borda com formatação manual estilo Word, índice estruturado e passagens rastreáveis.',
        en: 'Clean edge-to-edge text with Word-style manual formatting, structured outline, and traceable passages.',
        fr: 'Texte bord à bord avec mise en forme manuelle style Word, plan structuré et passages traçables.',
      }),
    },
    {
      icon: BookOpen,
      title: L({
        pt: '03. Transforme em domínio prático',
        en: '03. Turn reading into real mastery',
        fr: '03. Transformez la lecture en maîtrise',
      }),
      body: L({
        pt: 'Com um clique, gere resumos em 3 níveis, áudio síncrono, flashcards FSRS e comparações entre várias fontes.',
        en: 'In one click, generate 3-level summaries, synced audio, FSRS flashcards, and multi-source comparisons.',
        fr: 'En un clic, générez résumés à 3 niveaux, audio synchronisé, flashcards FSRS et comparaisons multi-sources.',
      }),
    },
  ];

  const perspectiveOptions = [
    {
      id: 'exemplos' as const,
      label: L({ pt: 'Exemplos da vida real', en: 'Real-life examples', fr: 'Exemples concrets' }),
    },
    {
      id: 'simples' as const,
      label: L({ pt: 'Ainda mais simples', en: 'Even simpler', fr: 'Encore plus simple' }),
    },
    {
      id: 'passos' as const,
      label: L({ pt: 'Passo a passo técnico', en: 'Technical step-by-step', fr: 'Étape par étape technique' }),
    },
  ];

  return (
    <>
      <section
        id="demonstracoes"
        className="w-full bg-[var(--color-bg-subtle)] py-16 lg:py-24 border-t border-[var(--color-border-default)]"
      >
        <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
          <RevealSection className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                {L({ pt: 'Demonstração Interactiva', en: 'Interactive Demonstration', fr: 'Démonstration Interactive' })}
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                {L({ pt: 'Veja a Kudula em acção', en: 'See Kudula in action', fr: 'Découvrez Kudula en action' })}
              </h2>
              <p className="mt-2.5 text-base leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Explore os 5 fluxos reais da plataforma em cenários autênticos de estudo, investigação e trabalho corporativo.',
                  en: 'Explore 5 real platform workflows across authentic study, research, and corporate scenarios.',
                  fr: 'Explorez 5 parcours réels de la plateforme dans des scénarios d’étude, de recherche et d’entreprise.',
                })}
              </p>
            </div>
            <p className="font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
              {L({
                pt: '5 capítulos interactivos · Interface real',
                en: '5 interactive chapters · Live interface',
                fr: '5 chapitres interactifs · Interface réelle',
              })}
            </p>
          </RevealSection>

          <RevealSection className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-6 shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-4 flex flex-col">
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--color-border-default)]">
                  <span className="text-xs font-bold text-[var(--color-text-primary)]">
                    {L({ pt: 'Lista de Demonstrações', en: 'Demo Chapters', fr: 'Liste des Démonstrations' })}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                    {String(activeDemoId).padStart(2, '0')} / {String(demoChapters.length).padStart(2, '0')}
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label={L({ pt: 'Capítulos da demonstração', en: 'Demonstration chapters', fr: 'Chapitres de démonstration' })}
                  aria-orientation="vertical"
                  className="flex flex-col gap-2 max-h-[300px] lg:max-h-[430px] overflow-y-auto pr-1"
                >
                  {demoChapters.map((chapter) => {
                    const active = chapter.id === activeDemoId;
                    return (
                      <button
                        key={chapter.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveDemoId(chapter.id)}
                        className={`relative w-full text-left rounded-xl p-3.5 transition-colors cursor-pointer border ${
                          active
                            ? 'border-[var(--color-bg-navy)] dark:border-[var(--color-action-primary)] text-white dark:text-[#001E2F]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] hover:bg-[var(--color-bg-container)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="demo-chapter-active"
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 rounded-xl bg-[var(--color-bg-navy)] dark:bg-[var(--color-action-primary)]"
                          />
                        )}
                        <div className="relative z-10 flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <p className={`text-xs font-bold leading-snug ${active ? 'text-white dark:text-[#001E2F]' : 'text-[var(--color-text-primary)]'}`}>
                              {chapter.tabLabel}
                            </p>
                            <p className={`text-[11px] leading-snug line-clamp-2 ${active ? 'text-[#CBD5E1] dark:text-[#002B42]/80' : 'text-[var(--color-text-secondary)]'}`}>
                              {chapter.previewBadge} · {chapter.previewDocument}
                            </p>
                          </div>
                          <span className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${active ? 'text-[#7DD3FC] dark:text-[#001E2F]' : 'text-[var(--color-text-muted)]'}`}>
                            {chapter.timecode}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-8 relative w-full overflow-hidden rounded-xl bg-[#0D1526] text-white min-h-[360px] sm:min-h-[430px] flex flex-col justify-between p-5 sm:p-8">
                {!backdropFailed && (
                  <img
                    src={DEMO_WORKSPACE_BACKDROP_URL}
                    alt={L({ pt: 'Ambiente de trabalho cognitivo da Kudula', en: 'Kudula cognitive workspace', fr: 'Espace cognitif Kudula' })}
                    referrerPolicy="no-referrer"
                    onError={() => setBackdropFailed(true)}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
                  />
                )}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0A1324]/92 via-[#0F1E36]/84 to-[#081529]/94" />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#C9E6FF]">
                    <span className="font-semibold text-white">{activeDemo.previewBadge}</span>
                    <span aria-hidden="true" className="text-white/40">·</span>
                    <span className="font-mono text-[11px]">{activeDemo.previewDocument}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#94A3B8]">
                    {getLocaleNativeName(locale)}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activeDemo.id}-${locale}`}
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 my-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center"
                  >
                    <div className="xl:col-span-8 space-y-3">
                      <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white text-balance">
                        {activeDemo.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#CBD5E1]">{activeDemo.previewHighlight}</p>
                      <ul className="space-y-1.5 pt-1">
                        {activeDemo.previewBullets.map((item) => (
                          <li key={item} className="flex items-start gap-2 text-xs sm:text-sm text-[#E2EEFF]">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#39B8FD]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="xl:col-span-4 flex flex-col items-start xl:items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setDemoPlaying((p) => !p)}
                        aria-label={demoPlaying ? L({ pt: 'Pausar pré-visualização', en: 'Pause preview', fr: 'Mettre en pause l’aperçu' }) : L({ pt: 'Reproduzir pré-visualização', en: 'Play preview', fr: 'Lire l’aperçu' })}
                        className="group inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#006591] hover:bg-[#0284C7] text-white shadow-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                      >
                        {demoPlaying ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 ml-0.5" />}
                      </button>
                      <span className="text-xs font-medium text-[#C9E6FF] text-left xl:text-center">
                        {demoPlaying
                          ? L({ pt: 'A simular percurso interactivo...', en: 'Simulating interactive walkthrough...', fr: 'Simulation du parcours interactif...' })
                          : L({ pt: 'Clique para simular este fluxo', en: 'Click to simulate this workflow', fr: 'Cliquez pour simuler ce parcours' })}
                      </span>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="relative z-10 rounded-lg border border-white/10 bg-black/35 px-4 py-3 backdrop-blur-md space-y-2">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <motion.div className="h-full w-full origin-left bg-[#39B8FD]" animate={{ scaleX: liveProgressRatio }} transition={{ duration: 0.35, ease: 'easeOut' }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#CBD5E1] tabular-nums">
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => setDemoPlaying((p) => !p)} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                        {demoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        <span>{demoPlaying ? L({ pt: 'Pausar', en: 'Pause', fr: 'Pause' }) : L({ pt: 'Reproduzir', en: 'Play', fr: 'Lire' })}</span>
                      </button>
                      <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                        <Volume2 className="h-3.5 w-3.5" />
                        {formatSec(demoElapsed)} / {formatSec(activeDemo.durationSeconds)}
                      </span>
                    </div>
                    <button type="button" onClick={onGoRegister} className="font-sans text-xs font-semibold text-[#7DD3FC] hover:text-white transition-colors cursor-pointer">
                      {L({ pt: 'Testar com os seus ficheiros →', en: 'Try with your own files →', fr: 'Essayer avec vos fichiers →' })}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-[var(--color-bg-subtle)] p-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">{activeDemo.headline}</p>
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">{activeDemo.desc}</p>
              </div>
              <a
                href={`#${activeDemo.targetSectionId}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors whitespace-nowrap"
              >
                <span>{L({ pt: 'Explorar secção', en: 'Explore section', fr: 'Explorer la section' })}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </RevealSection>
        </div>
      </section>

      <section id="smart-library" className="w-full bg-[var(--color-bg-canvas)] py-16 lg:py-24 border-t border-[var(--color-border-default)]">
        <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <RevealSection className="lg:col-span-6 flex flex-col gap-6">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
                  {L({ pt: 'Smart Library Multimodal', en: 'Multimodal Smart Library', fr: 'Smart Library Multimodale' })}
                </p>
                <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
                  {L({
                    pt: 'Os seus documentos podem ser muito mais do que páginas estáticas para ler.',
                    en: 'Your documents can be far more than static pages to read.',
                    fr: 'Vos documents peuvent être bien plus que des pages statiques à parcourir.',
                  })}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Importe livros densos, teses, normas corporativas, apresentações ou apontamentos digitalizados. A Kudula compreende a estrutura de cada argumento e prepara tudo para estudo activo.',
                    en: 'Import dense books, theses, corporate regulations, slide decks, or scanned notes. Kudula maps the structure of every argument and prepares everything for active learning.',
                    fr: 'Importez livres denses, thèses, normes d’entreprise, présentations ou notes scannées. Kudula comprend la structure de chaque argument pour un apprentissage actif.',
                  })}
                </p>
              </div>

              <div className="flex flex-col gap-5">
                {librarySteps.map(({ icon: Icon, title, body }) => (
                  <div key={title} className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-secondary)]">{body}</p>
                    </div>
                  </div>
                ))}
              </div>

              <p className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-action-primary)]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {L({
                    pt: 'Conformidade APD Lei n.º 22/11 · Documentos privados por padrão',
                    en: 'APD Law No. 22/11 compliance · Documents private by default',
                    fr: 'Conformité APD Loi n° 22/11 · Documents privés par défaut',
                  })}
                </span>
              </p>
            </RevealSection>

            <RevealSection delay={0.08} className="lg:col-span-6">
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 flex flex-col gap-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--color-border-default)]">
                  <span className="text-xs font-bold text-[var(--color-text-primary)]">
                    {L({ pt: 'Repositório Activo', en: 'Active Repository', fr: 'Dépôt Actif' })}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--color-action-primary)] tabular-nums">
                    {L({ pt: '18 documentos indexados', en: '18 indexed documents', fr: '18 documents indexés' })}
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {L({ pt: 'Manual de Direito Constitucional.pdf', en: 'Constitutional_Law_Handbook.pdf', fr: 'Manuel_Droit_Constitutionnel.pdf' })}
                    </p>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      {L({ pt: '520 págs · Indexado', en: '520 pages · Indexed', fr: '520 pages · Indexé' })}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {L({
                      pt: '«O princípio da separação de poderes no ordenamento jurídico estrutura a relação de cooperação e fiscalização mútua entre os órgãos de soberania...»',
                      en: '“The principle of separation of powers in the constitutional order structures mutual cooperation and oversight among sovereign branches...”',
                      fr: '« Le principe de séparation des pouvoirs structure la coopération et le contrôle mutuel entre les organes de souveraineté... »',
                    })}
                  </p>
                  <p className="text-xs text-[var(--color-action-primary)] font-medium">
                    {L({
                      pt: 'Conceitos extraídos: Órgãos de Soberania · Limites Constitucionais · Fiscalização Preventiva',
                      en: 'Extracted concepts: Sovereign Branches · Constitutional Limits · Preventive Review',
                      fr: 'Concepts extraits : Organes de Souveraineté · Limites Constitutionnelles · Contrôle Préventif',
                    })}
                  </p>
                </div>

                <div className="rounded-xl bg-[#131B2E] text-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#94A3B8]">
                    <span className="text-[#7DD3FC]">
                      {L({ pt: 'Flashcard FSRS · Teste agora', en: 'FSRS Flashcard · Try now', fr: 'Flashcard FSRS · Testez maintenant' })}
                    </span>
                    <span className="tabular-nums">{activeCard.retentionLabel}</span>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${activeCard.id}-${locale}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22 }}
                      className="space-y-2"
                    >
                      <h4 className="text-sm sm:text-base font-bold leading-snug text-white">{activeCard.question}</h4>
                      <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">{activeCard.answer}</p>
                      <p className="font-mono text-[11px] text-[#7DD3FC]">{activeCard.sourceRef}</p>
                    </motion.div>
                  </AnimatePresence>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => setFsrsRating('hard')} className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap">
                        {L({ pt: 'Difícil (1 dia)', en: 'Hard (1 day)', fr: 'Difficile (1 jour)' })}
                      </button>
                      <button type="button" onClick={() => setFsrsRating('good')} className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap">
                        {L({ pt: 'Bom (3 dias)', en: 'Good (3 days)', fr: 'Bien (3 jours)' })}
                      </button>
                      <button type="button" onClick={() => setFsrsRating('easy')} className="rounded-lg bg-[#006591] hover:bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap">
                        {L({ pt: 'Fácil (7 dias)', en: 'Easy (7 days)', fr: 'Facile (7 jours)' })}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setFlashcardIndex((i) => (i + 1) % sampleFlashcards.length);
                        setFsrsRating(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      <span>{L({ pt: 'Próximo cartão', en: 'Next card', fr: 'Carte suivante' })}</span>
                    </button>
                  </div>

                  {fsrsFeedback && <p className="text-xs text-[#7DD3FC] pt-1">{fsrsFeedback}</p>}
                </div>
              </div>
            </RevealSection>
          </div>
        </div>
      </section>

      <section id="tutor-kudu" className="w-full bg-[var(--color-bg-subtle)] py-16 lg:py-24 border-t border-[var(--color-border-default)]">
        <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
          <RevealSection className="text-center max-w-3xl mx-auto mb-12">
            <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
              {L({ pt: 'Tutor Kudu Contextual', en: 'Contextual Tutor Kudu', fr: 'Tuteur Kudu Contextuel' })}
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
              {L({
                pt: 'Quando uma explicação não chega, experimente outra forma de compreender.',
                en: 'When one explanation isn’t enough, try another way to understand.',
                fr: 'Quand une explication ne suffit pas, explorez une autre façon de comprendre.',
              })}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
              {L({
                pt: 'O Tutor Kudu não faz trabalhos por si nem inventa fontes. Ele guia o seu raciocínio, adapta a linguagem ao seu ritmo e cita exactamente onde está cada argumento.',
                en: 'Tutor Kudu never does your work for you or invents sources. It guides your reasoning, adapts to your pace, and cites exactly where each argument comes from.',
                fr: 'Le Tuteur Kudu ne fait pas le travail à votre place et n’invente aucune source. Il guide votre raisonnement, s’adapte à votre rythme et cite chaque argument.',
              })}
            </p>
          </RevealSection>

          <RevealSection className="mx-auto max-w-4xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-8 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-[var(--color-border-default)]">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-action-primary)] text-white">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({ pt: 'Tutor Kudu', en: 'Tutor Kudu', fr: 'Tuteur Kudu' })}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {L({ pt: 'Ancoragem socrática com citações verificadas', en: 'Socratic grounding with verified citations', fr: 'Ancrage socratique avec citations vérifiées' })}
                  </p>
                </div>
              </div>

              <div role="tablist" aria-label={L({ pt: 'Escolher tema de demonstração', en: 'Choose demo topic', fr: 'Choisir le thème de démonstration' })} className="inline-flex rounded-lg bg-[var(--color-bg-subtle)] p-1">
                {tutorScenarios.map((sc, idx) => {
                  const active = idx === scenarioIdx;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setScenarioIdx(idx)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-xs'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {sc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-5 mb-6">
              <div className="flex justify-end">
                <div className="max-w-xl rounded-2xl rounded-tr-sm bg-[var(--color-bg-navy)] text-white px-5 py-3.5">
                  <p className="text-[11px] font-mono text-[#94A3B8] mb-1">
                    {L({ pt: 'A sua pergunta', en: 'Your question', fr: 'Votre question' })}
                  </p>
                  <p className="text-sm leading-relaxed">«{activeScenario.question}»</p>
                </div>
              </div>

              <div className="flex justify-start">
                <div className="w-full max-w-2xl rounded-2xl rounded-tl-sm border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--color-action-primary)]">
                      {L({ pt: 'Tutor Kudu', en: 'Tutor Kudu', fr: 'Tuteur Kudu' })} · {activeResponse.heading}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">{activeScenario.sourceCitation}</span>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${activeScenario.id}-${perspective}-${locale}`}
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-2.5 text-sm leading-relaxed text-[var(--color-text-primary)]"
                    >
                      {activeResponse.body.map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                    </motion.div>
                  </AnimatePresence>

                  <div className="pt-2 border-t border-[var(--color-border-default)] flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[var(--color-text-muted)] mr-1">
                      {L({ pt: 'Mudar perspectiva:', en: 'Switch perspective:', fr: 'Changer de perspective :' })}
                    </span>
                    {perspectiveOptions.map((opt) => {
                      const active = perspective === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPerspective(opt.id)}
                          className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'text-white dark:text-[#001E2F]'
                              : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-[var(--color-border-default)]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="tutor-perspective-active"
                              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                              className="absolute inset-0 rounded-lg bg-[var(--color-action-primary)]"
                            />
                          )}
                          <span className="relative z-10">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-2">
              <p className="flex-1 truncate px-2.5 text-xs sm:text-sm text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Quer fazer uma pergunta sobre os seus próprios PDFs ao Tutor Kudu?',
                  en: 'Want to ask Tutor Kudu a question about your own PDFs?',
                  fr: 'Envie de poser une question au Tuteur Kudu sur vos propres PDF ?',
                })}
              </p>
              <button
                type="button"
                onClick={onGoRegister}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] dark:bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-white dark:text-[#001E2F] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span>{L({ pt: 'Experimentar grátis', en: 'Try for free', fr: 'Essayer gratuitement' })}</span>
                <ArrowUp className="h-3.5 w-3.5 rotate-45" />
              </button>
            </div>
          </RevealSection>
        </div>
      </section>
    </>
  );
}
