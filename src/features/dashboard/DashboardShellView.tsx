import React, { useMemo, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Flame,
  Layers,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { ExamModeQuickCards } from '@/src/features/dashboard/ExamModeQuickCards';
import { KuiDashboardCard } from '@/src/features/kui/KuiDashboardCard';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { formatPrepaidExpiryDatePt } from '@/src/lib/commercial/planCatalog';
import { StudentUniversityAccessCard } from '@/src/features/institutional/StudentUniversityAccessCard';
import {
  formatNumber,
  formatRelativeTime as formatLocalizedRelativeTime,
  pickLocale,
  type AppLocale,
} from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { PaidMonetizationPlanId } from '@/src/types/contracts';

function formatHeroDate(locale: AppLocale): string {
  try {
    const formatted = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return pickLocale(locale, { pt: 'Hoje', en: 'Today', fr: "Aujourd'hui" });
  }
}

function getGreeting(locale: AppLocale): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return pickLocale(locale, { pt: 'Bom dia', en: 'Good morning', fr: 'Bonjour' });
  }
  if (hour < 19) {
    return pickLocale(locale, { pt: 'Boa tarde', en: 'Good afternoon', fr: 'Bon après-midi' });
  }
  return pickLocale(locale, { pt: 'Boa noite', en: 'Good evening', fr: 'Bonsoir' });
}

/**
 * Computes 7 vertices for a clean SVG heptagon radar reflecting study coverage
 */
function buildRadarPolygon(values: number[], cx: number, cy: number, maxR: number): string {
  return values
    .map((val, idx) => {
      const angle = (Math.PI * 2 * idx) / values.length - Math.PI / 2;
      const r = (Math.max(12, Math.min(100, val)) / 100) * maxR;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function DashboardShellView() {
  const {
    user,
    locale,
    activeWorkspace,
    documents,
    navigate,
    openDocumentReader,
    openOnboarding,
    onboardingBannerDismissed,
    dismissOnboardingBanner,
  } = useApp();
  const { currentPlan, billingStatus, openCheckoutModal, openSubscriptionArea } = useCommercial();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const planCode = billingStatus?.planCode ?? currentPlan.code;
  const isPaidPlan = planCode !== 'free';
  const isUnlimitedPlan = Boolean(billingStatus?.isUnlimited);
  const wasPreviouslyPaid = Boolean(billingStatus?.wasPreviouslyPaid && !isPaidPlan);
  const formattedPlanExpiry = formatPrepaidExpiryDatePt(billingStatus?.expiresAt);

  const handlePlanQuickAction = () => {
    if (isPaidPlan) {
      openCheckoutModal({ planId: planCode as PaidMonetizationPlanId });
      return;
    }
    const lastTier = billingStatus?.lastPaidPlanTier;
    const suggested: PaidMonetizationPlanId | undefined =
      lastTier === 'exam_mode'
        ? 'exam_pass_7d'
        : lastTier === 'academic'
          ? 'essential'
          : lastTier === 'pro'
            ? 'pro'
            : lastTier === 'premium'
              ? 'premium'
              : undefined;
    openCheckoutModal(suggested ? { planId: suggested } : undefined);
  };

  const onboardingCompleted = Boolean(
    user?.onboardingCompleted || user?.onboarding?.status === 'completed',
  );
  const onboardingPending = Boolean(user) && !onboardingCompleted;
  const showOnboardingResume = onboardingPending && !onboardingBannerDismissed;
  const totalOnboardingSteps = user?.profileType === 'university' ? 2 : 5;
  const currentOnboardingStep = Math.min(
    totalOnboardingSteps,
    Math.max(1, user?.onboardingStep ?? user?.onboarding?.currentStep ?? 1),
  );

  const carouselRef = useRef<HTMLDivElement | null>(null);

  const readyDocs = useMemo(() => documents.filter((d) => d.status === 'ready'), [documents]);
  const failedDocs = useMemo(() => documents.filter((d) => d.status === 'failed'), [documents]);
  const pdfCount = useMemo(() => documents.filter((d) => d.format === 'pdf').length, [documents]);
  const txtCount = useMemo(() => documents.filter((d) => d.format === 'txt').length, [documents]);

  const totalWords = useMemo(
    () => readyDocs.reduce((acc, d) => acc + d.wordCount, 0),
    [readyDocs],
  );

  const avgReadingProgress = useMemo(() => {
    if (readyDocs.length === 0) return 0;
    const sum = readyDocs.reduce((acc, d) => acc + d.readingProgress, 0);
    return Math.round(sum / readyDocs.length);
  }, [readyDocs]);

  const disciplineMetrics = useMemo(() => {
    if (documents.length === 0) {
      return [
        {
          label: pickLocale(locale, {
            pt: 'Acervo Digital (PDF / TXT)',
            en: 'Digital Library (PDF / TXT)',
            fr: 'Fonds numérique (PDF / TXT)',
          }),
          value: 0,
        },
        {
          label: pickLocale(locale, {
            pt: 'Leitura Activa Iniciada',
            en: 'Active Reading Started',
            fr: 'Lecture active initiée',
          }),
          value: 0,
        },
        {
          label: pickLocale(locale, {
            pt: 'Consistência de Estudo',
            en: 'Study Consistency',
            fr: "Régularité d'étude",
          }),
          value: 15,
        },
        {
          label: pickLocale(locale, {
            pt: 'Organização por Disciplina',
            en: 'Subject Organization',
            fr: 'Organisation par matière',
          }),
          value: 0,
        },
        {
          label: pickLocale(locale, {
            pt: 'Indexação de Conteúdos',
            en: 'Content Indexing',
            fr: 'Indexation des contenus',
          }),
          value: 0,
        },
        {
          label: pickLocale(locale, {
            pt: 'Prontidão de Revisão',
            en: 'Review Readiness',
            fr: 'Préparation aux révisions',
          }),
          value: 10,
        },
      ];
    }

    const byDiscipline = new Map<string, { count: number; totalProgress: number }>();
    for (const d of documents) {
      const entry = byDiscipline.get(d.discipline) ?? { count: 0, totalProgress: 0 };
      entry.count += 1;
      entry.totalProgress += d.status === 'ready' ? Math.max(20, d.readingProgress) : 10;
      byDiscipline.set(d.discipline, entry);
    }

    const items = Array.from(byDiscipline.entries())
      .map(([label, stat]) => ({
        label,
        value: Math.round(stat.totalProgress / stat.count),
      }))
      .slice(0, 6);

    if (items.length < 4) {
      items.push({
        label: pickLocale(locale, {
          pt: 'Taxa de Ingestão Sem Erros',
          en: 'Error-Free Ingestion Rate',
          fr: "Taux d'ingestion sans erreur",
        }),
        value: Math.round((readyDocs.length / documents.length) * 100),
      });
      items.push({
        label: pickLocale(locale, {
          pt: 'Progresso Médio de Leitura',
          en: 'Average Reading Progress',
          fr: 'Progression moyenne de lecture',
        }),
        value: avgReadingProgress,
      });
    }
    return items.slice(0, 6);
  }, [documents, readyDocs.length, avgReadingProgress, locale]);

  const radarValues = useMemo(() => {
    const base = disciplineMetrics.map((m) => m.value);
    while (base.length < 7) {
      base.push(documents.length > 0 ? Math.max(25, avgReadingProgress) : 18);
    }
    return base.slice(0, 7);
  }, [disciplineMetrics, documents.length, avgReadingProgress]);

  const latestDoc = documents[0] ?? null;
  const unreadDocs = useMemo(
    () => readyDocs.filter((d) => d.readingProgress < 100),
    [readyDocs],
  );

  // Weekly consistency strip (real current weekday highlighted)
  const todayIdx = (new Date().getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const weekDays = L({
    pt: ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'],
    en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    fr: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
  });

  const scrollCarousel = (dir: 'left' | 'right') => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({
      left: dir === 'left' ? -300 : 300,
      behavior: 'smooth',
    });
  };

  const profileLabel =
    user?.profileType === 'general_education'
      ? L({ pt: 'Ensino Geral', en: 'General Education', fr: 'Enseignement général' })
      : user?.profileType === 'autodidact'
        ? L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' })
        : user?.profileType === 'professional'
          ? L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' })
          : L({ pt: 'Universitário', en: 'University', fr: 'Universitaire' });

  const onboardingProfileLine =
    user?.profileType === 'general_education'
      ? L({
          pt: `Ensino Geral · Passo ${currentOnboardingStep} de 5`,
          en: `General Education · Step ${currentOnboardingStep} of 5`,
          fr: `Enseignement général · Étape ${currentOnboardingStep} sur 5`,
        })
      : user?.profileType === 'autodidact'
        ? L({
            pt: `Autodidata · Passo ${currentOnboardingStep} de 5`,
            en: `Self-Learner · Step ${currentOnboardingStep} of 5`,
            fr: `Autodidacte · Étape ${currentOnboardingStep} sur 5`,
          })
        : user?.profileType === 'professional'
          ? L({
              pt: `Profissional / Executivo · Passo ${currentOnboardingStep} de 5`,
              en: `Professional / Executive · Step ${currentOnboardingStep} of 5`,
              fr: `Professionnel / Cadre · Étape ${currentOnboardingStep} sur 5`,
            })
          : L({
              pt: `Universitário · Passo ${currentOnboardingStep} de 2`,
              en: `University · Step ${currentOnboardingStep} of 2`,
              fr: `Universitaire · Étape ${currentOnboardingStep} sur 2`,
            });

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Resume Onboarding Card when deferred or in progress */}
      {showOnboardingResume && (
        <section className="rounded-2xl border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-container-high)] text-[var(--color-action-primary)]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-action-primary)]">
                {L({
                  pt: 'Calibração inicial pendente',
                  en: 'Initial calibration pending',
                  fr: 'Calibration initiale en attente',
                })}{' '}
                · {onboardingProfileLine}
              </p>
              <p className="mt-0.5 text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Retoma a configuração do teu espaço de aprendizagem',
                  en: 'Resume setting up your learning workspace',
                  fr: "Reprenez la configuration de votre espace d'apprentissage",
                })}
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'O teu progresso parcial foi guardado. Podes concluir agora ou ajustar mais tarde nas Configurações.',
                  en: 'Your partial progress was saved. You can finish now or adjust later in Settings.',
                  fr: 'Votre progression partielle a été enregistrée. Vous pouvez terminer maintenant ou ajuster plus tard dans les Paramètres.',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openOnboarding()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>
                {L({
                  pt: 'Retomar Calibração',
                  en: 'Resume Calibration',
                  fr: 'Reprendre la calibration',
                })}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={dismissOnboardingBanner}
              aria-label={L({
                pt: 'Dispensar aviso de calibração',
                en: 'Dismiss calibration notice',
                fr: "Ignorer l'avis de calibration",
              })}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* ROW 1: Welcome Hero + Deep Navy Tutor Kudu Insight (Strict SCR-07 layout) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 8-col Welcome Card */}
        <div className="lg:col-span-8 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--color-accent-cyan-soft)]" />
              <span>
                {L({
                  pt: 'ESPAÇO DE TRABALHO ACTIVO',
                  en: 'ACTIVE WORKSPACE',
                  fr: 'ESPACE DE TRAVAIL ACTIF',
                })}{' '}
                ·{' '}
                {activeWorkspace?.name ??
                  L({
                    pt: 'Workspace Principal',
                    en: 'Main Workspace',
                    fr: 'Espace principal',
                  })}
              </span>
            </div>

            <h1 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {getGreeting(locale)},{' '}
              {user?.name ?? L({ pt: 'Estudante', en: 'Learner', fr: 'Apprenant' })}
            </h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {formatHeroDate(locale)} ·{' '}
              <strong className="font-semibold text-[var(--color-text-primary)]">
                {user?.institution ?? 'Kudula Core 1.0'}
              </strong>
              {user?.courseOrFocus ? ` (${user.courseOrFocus})` : ''}
              {user?.safetyProfile?.minorSafeMode
                ? L({
                    pt: ' · Modo Seguro Activo',
                    en: ' · Safe Mode Active',
                    fr: ' · Mode sécurisé actif',
                  })
                : ''}
            </p>

            {/* Compact Prepaid Plan Validity Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                <button
                  type="button"
                  onClick={() => openSubscriptionArea('my-plan')}
                  className="font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
                >
                  {billingStatus?.planName || currentPlan.name}
                </button>
                <span className="text-[var(--color-border-strong)]">·</span>
                <span className="text-[var(--color-text-secondary)] tabular-nums">
                  {isUnlimitedPlan
                    ? L({ pt: 'Acesso vitalício', en: 'Lifetime access', fr: 'Accès illimité' })
                    : isPaidPlan && formattedPlanExpiry
                      ? `Válido até ${formattedPlanExpiry}`
                      : wasPreviouslyPaid
                        ? L({
                            pt: 'Ciclo anterior concluído · Sem dívida acumulada',
                            en: 'Previous pass ended · Zero debt',
                            fr: 'Cycle précédent terminé · Sans dette',
                          })
                        : L({
                            pt: 'Acesso pré-pago • Sem fidelização • Sem dívida acumulada',
                            en: 'Prepaid access · No lock-in · Zero debt',
                            fr: 'Accès prépayé · Sans engagement · Sans dette',
                          })}
                </span>
              </div>

              {!isUnlimitedPlan && (
                <button
                  type="button"
                  disabled={billingStatus?.status === 'pending_verification'}
                  onClick={handlePlanQuickAction}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-action-primary)] px-3 py-1 text-[11px] font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <span>
                    {isPaidPlan
                      ? L({ pt: 'Renovar', en: 'Renew', fr: 'Renouveler' })
                      : wasPreviouslyPaid
                        ? L({ pt: 'Reativar Plano', en: 'Reactivate Plan', fr: 'Réactiver le Plan' })
                        : L({ pt: 'Ver Planos', en: 'View Plans', fr: 'Voir les Plans' })}
                  </span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* 3 Compact Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-3 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Fontes na Biblioteca',
                    en: 'Library Sources',
                    fr: 'Sources en bibliothèque',
                  })}
                </p>
                <p className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                  {formatNumber(documents.length, locale)}{' '}
                  {documents.length === 1
                    ? L({ pt: 'documento', en: 'document', fr: 'document' })
                    : L({ pt: 'documentos', en: 'documents', fr: 'documents' })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                <BookOpen className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Leitura Média',
                    en: 'Average Reading',
                    fr: 'Lecture moyenne',
                  })}
                </p>
                <p className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                  {L({
                    pt: `${avgReadingProgress}% concluído`,
                    en: `${avgReadingProgress}% completed`,
                    fr: `${avgReadingProgress}% terminé`,
                  })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] text-[var(--color-action-primary)]">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Texto Indexado',
                    en: 'Indexed Text',
                    fr: 'Texte indexé',
                  })}
                </p>
                <p className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                  {formatNumber(totalWords, locale)}{' '}
                  {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4-col Deep Navy Tutor Kudu Card */}
        <div className="lg:col-span-4 rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#39B8FD]">
                <Sparkles className="h-3 w-3" />
                {L({
                  pt: 'TUTOR KUDU · COPILOTO',
                  en: 'TUTOR KUDU · COPILOT',
                  fr: 'TUTEUR KUDU · COPILOTE',
                })}
              </span>
              <span className="font-mono text-[10px] text-slate-400">CORE F1</span>
            </div>

            <h2 className="mt-4 text-base font-bold text-white">
              {failedDocs.length > 0
                ? L({
                    pt: 'Documento aguarda reprocessamento',
                    en: 'Document awaiting reprocessing',
                    fr: 'Document en attente de retraitement',
                  })
                : latestDoc
                  ? L({
                      pt: 'Retomar leitura da biblioteca',
                      en: 'Resume library reading',
                      fr: 'Reprendre la lecture',
                    })
                  : L({
                      pt: 'Comece a construir a sua biblioteca',
                      en: 'Start building your library',
                      fr: 'Commencez à bâtir votre bibliothèque',
                    })}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {failedDocs.length > 0
                ? L({
                    pt: `"${failedDocs[0].title}" encontrou uma falha na Etapa 02. Pode reprocessar o ficheiro agora mesmo ou consultar o detalhe do erro.`,
                    en: `"${failedDocs[0].title}" encountered an issue at Step 02. You can reprocess the file right now or inspect the error details.`,
                    fr: `« ${failedDocs[0].title} » a rencontré une erreur à l'Étape 02. Vous pouvez retraiter le fichier maintenant ou consulter le détail.`,
                  })
                : latestDoc
                  ? L({
                      pt: `"${latestDoc.title}" está pronto com ${formatNumber(latestDoc.wordCount, locale)} palavras extraídas (${latestDoc.readingProgress}% lido). Retome de onde parou.`,
                      en: `"${latestDoc.title}" is ready with ${formatNumber(latestDoc.wordCount, locale)} extracted words (${latestDoc.readingProgress}% read). Pick up where you left off.`,
                      fr: `« ${latestDoc.title} » est prêt avec ${formatNumber(latestDoc.wordCount, locale)} mots extraits (${latestDoc.readingProgress}% lu). Reprenez là où vous vous êtes arrêté.`,
                    })
                  : L({
                      pt: 'Importe o seu primeiro ficheiro PDF ou apontamento TXT. A Kudula extrai o texto, guarda na sua conta e permite recuperar em qualquer sessão.',
                      en: 'Import your first PDF file or TXT notes. Kudula extracts the text, saves it to your account, and keeps it accessible across sessions.',
                      fr: 'Importez votre premier fichier PDF ou vos notes TXT. Kudula extrait le texte, le sauvegarde sur votre compte et le rend accessible à chaque session.',
                    })}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              {latestDoc
                ? formatLocalizedRelativeTime(latestDoc.updatedAt, locale)
                : L({ pt: 'Pronto a importar', en: 'Ready to import', fr: 'Prêt à importer' })}
            </span>
            <button
              type="button"
              onClick={() => {
                if (failedDocs.length > 0) {
                  openDocumentReader(failedDocs[0].id);
                } else if (latestDoc) {
                  openDocumentReader(latestDoc.id);
                } else {
                  navigate('import');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#006591] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0079ad] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>
                {failedDocs.length > 0
                  ? L({ pt: 'Inspecionar Erro', en: 'Inspect Error', fr: "Inspecter l'erreur" })
                  : latestDoc
                    ? L({ pt: 'Abrir Leitor', en: 'Open Reader', fr: 'Ouvrir le lecteur' })
                    : L({ pt: 'Importar PDF/TXT', en: 'Import PDF/TXT', fr: 'Importer PDF/TXT' })}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* BLOCO 1 — MOTOR DE ESTUDO RÁPIDO (MODO EXAME) */}
      <ExamModeQuickCards />

      {/* KUDULA USER INTELLIGENCE (KUI) — Insights & Quick Exploratory Assessments */}
      <KuiDashboardCard />

      {/* ROW 2: Study Mastery Matrix (8-col) + Library Summary & Consistency (4-col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 8-col Radar + Bars Card */}
        <div className="lg:col-span-8 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {L({
                  pt: 'MATRIZ DE CONHECIMENTO · COBERTURA DA BIBLIOTECA',
                  en: 'KNOWLEDGE MATRIX · LIBRARY COVERAGE',
                  fr: 'MATRICE DE CONNAISSANCES · COUVERTURE BIBLIOTHÈQUE',
                })}
              </p>
              <h2 className="mt-1 text-lg font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Heptágono Cognitivo & Progresso por Disciplina',
                  en: 'Cognitive Heptagon & Subject Progress',
                  fr: 'Heptagone cognitif & progression par discipline',
                })}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
              {formatNumber(readyDocs.length, locale)}{' '}
              {readyDocs.length === 1
                ? L({ pt: 'fonte pronta', en: 'source ready', fr: 'source prête' })
                : L({ pt: 'fontes prontas', en: 'sources ready', fr: 'sources prêtes' })}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* SVG Heptagon */}
            <div className="md:col-span-5 flex flex-col items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] p-4">
              <svg viewBox="0 0 220 200" className="w-full max-w-[210px] h-auto">
                {[100, 72, 44].map((ring) => (
                  <polygon
                    key={ring}
                    points={buildRadarPolygon([ring, ring, ring, ring, ring, ring, ring], 110, 96, 74)}
                    fill="none"
                    stroke="var(--color-border-strong)"
                    strokeWidth="0.9"
                    strokeOpacity="0.45"
                  />
                ))}
                <polygon
                  points={buildRadarPolygon(radarValues, 110, 96, 74)}
                  fill="var(--color-accent-cyan-soft)"
                  fillOpacity="0.22"
                  stroke="var(--color-action-primary)"
                  strokeWidth="2"
                />
                {radarValues.map((val, idx) => {
                  const angle = (Math.PI * 2 * idx) / radarValues.length - Math.PI / 2;
                  const r = (Math.max(12, Math.min(100, val)) / 100) * 74;
                  const x = 110 + Math.cos(angle) * r;
                  const y = 96 + Math.sin(angle) * r;
                  return (
                    <circle
                      key={idx}
                      cx={x}
                      cy={y}
                      r="3"
                      fill="var(--color-action-primary)"
                    />
                  );
                })}
              </svg>
              <span className="mt-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                {L({
                  pt: 'Projecção Multidimensional da Biblioteca',
                  en: 'Multidimensional Library Projection',
                  fr: 'Projection multidimensionnelle de la bibliothèque',
                })}
              </span>
            </div>

            {/* Horizontal Progress Bars */}
            <div className="md:col-span-7 space-y-3.5">
              {disciplineMetrics.map((metric) => (
                <div key={metric.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--color-text-primary)] truncate pr-2">
                      {metric.label}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)] tabular-nums">
                      {metric.value} / 100
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-bg-container)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-action-primary)] transition-all duration-300"
                      style={{ width: `${Math.max(4, metric.value)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 4-col Stacked Cards */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Library Health Card */}
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: 'SMART LIBRARY · ESTADO DO ACERVO',
                    en: 'SMART LIBRARY · COLLECTION STATUS',
                    fr: 'SMART LIBRARY · ÉTAT DU FONDS',
                  })}
                </p>
                <BookOpen className="h-4 w-4 text-[var(--color-action-primary)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                  {formatNumber(documents.length, locale)}
                </span>
                <span className="font-mono text-xs text-[var(--color-text-muted)]">
                  {L({ pt: 'fontes guardadas', en: 'saved sources', fr: 'sources enregistrées' })}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: `${pdfCount} PDF · ${txtCount} Texto (TXT) · ${failedDocs.length} com erro`,
                  en: `${pdfCount} PDF · ${txtCount} Text (TXT) · ${failedDocs.length} failed`,
                  fr: `${pdfCount} PDF · ${txtCount} Texte (TXT) · ${failedDocs.length} en erreur`,
                })}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs">
              <span className="font-medium text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Persistência de Sessão',
                  en: 'Session Persistence',
                  fr: 'Persistance de session',
                })}
              </span>
              <span className="font-mono text-[11px] font-semibold text-[var(--color-status-success)]">
                {L({ pt: 'Activa · Privada', en: 'Active · Private', fr: 'Active · Privée' })}
              </span>
            </div>
          </div>

          {/* Weekly Consistency Card */}
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {L({
                  pt: 'CONSISTÊNCIA SEMANAL',
                  en: 'WEEKLY CONSISTENCY',
                  fr: 'RÉGULARITÉ HEBDOMADAIRE',
                })}
              </p>
              <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                {L({ pt: 'Sessão Activa', en: 'Active Session', fr: 'Session active' })}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {weekDays.map((day, idx) => {
                const isToday = idx === todayIdx;
                const isPastActive =
                  idx < todayIdx && documents.length > 0 && idx >= Math.max(0, todayIdx - 2);
                return (
                  <div key={`${day}-${idx}`} className="flex flex-col items-center gap-1.5">
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {day}
                    </span>
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold ${
                        isToday
                          ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] shadow-xs'
                          : isPastActive
                            ? 'bg-[var(--color-bg-container-high)] text-[var(--color-action-primary)]'
                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                      }`}
                    >
                      {isToday || isPastActive ? <Check className="h-3.5 w-3.5" /> : '–'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3.5 flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
              <span>
                {L({ pt: 'Perfil:', en: 'Profile:', fr: 'Profil :' })}{' '}
                <strong className="font-semibold text-[var(--color-text-primary)]">
                  {profileLabel}
                </strong>
              </span>
              <Flame className="h-4 w-4 text-[var(--color-action-primary)]" />
            </div>
          </div>
        </div>
      </section>

      {/* ROW 3: Matriz Tripartite de Ações Prioritárias */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[var(--color-action-primary)]" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Matriz Tripartite de Acções Prioritárias',
                en: 'Tripartite Priority Action Matrix',
                fr: "Matrice tripartite d'actions prioritaires",
              })}
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
            {L({
              pt: 'Priorização baseada no estado real dos teus documentos',
              en: 'Prioritized based on the real status of your documents',
              fr: "Priorisation basée sur l'état réel de vos documents",
            })}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Column 1: Red Top Border — Immediate Actions */}
          <div className="rounded-2xl border border-[var(--color-border-default)] border-t-[3px] border-t-[var(--color-status-error)] bg-[var(--color-bg-surface)] p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-status-error)]">
                •{' '}
                {L({
                  pt: 'ACÇÕES IMEDIATAS',
                  en: 'IMMEDIATE ACTIONS',
                  fr: 'ACTIONS IMMÉDIATES',
                })}
              </span>
              <span className="rounded bg-[var(--color-status-error-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-status-error)]">
                {failedDocs.length > 0
                  ? L({
                      pt: `${failedDocs.length} alerta`,
                      en: `${failedDocs.length} alert`,
                      fr: `${failedDocs.length} alerte`,
                    })
                  : L({ pt: 'Em dia', en: 'Up to date', fr: 'À jour' })}
              </span>
            </div>

            {failedDocs.length > 0 ? (
              failedDocs.slice(0, 2).map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-xl border border-[var(--color-status-error)]/25 bg-[var(--color-bg-subtle)] p-3.5 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-status-error)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{doc.title}</span>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2">
                    {doc.errorMessage ||
                      L({
                        pt: 'Erro na extracção de texto. Reprocesse para recuperar.',
                        en: 'Text extraction error. Reprocess to recover.',
                        fr: "Erreur d'extraction du texte. Retraitez pour récupérer.",
                      })}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => openDocumentReader(doc.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-dark)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-dark-text)] hover:opacity-90 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{L({ pt: 'Reprocessar', en: 'Reprocess', fr: 'Retraiter' })}</span>
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {documents.length === 0
                      ? L({
                          pt: 'Importar o primeiro PDF ou TXT',
                          en: 'Import your first PDF or TXT',
                          fr: 'Importer votre premier PDF ou TXT',
                        })
                      : L({
                          pt: 'Nenhuma falha de processamento',
                          en: 'No processing failures',
                          fr: 'Aucune erreur de traitement',
                        })}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {documents.length === 0
                      ? L({
                          pt: 'Carregue um manual, artigo ou apontamento para activar a sua biblioteca pessoal.',
                          en: 'Upload a textbook, article, or notes to activate your personal library.',
                          fr: 'Téléversez un manuel, article ou des notes pour activer votre bibliothèque personnelle.',
                        })
                      : L({
                          pt: 'Todos os documentos importados foram extraídos e guardados sem erros.',
                          en: 'All imported documents were extracted and saved without errors.',
                          fr: 'Tous les documents importés ont été extraits et enregistrés sans erreur.',
                        })}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate('import')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-dark)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-dark-text)] hover:opacity-90 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {L({ pt: 'Importar Fonte', en: 'Import Source', fr: 'Importer une source' })}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Column 2: Secondary Teal Top Border — Necessary Study Actions */}
          <div className="rounded-2xl border border-[var(--color-border-default)] border-t-[3px] border-t-[var(--color-action-primary)] bg-[var(--color-bg-surface)] p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                •{' '}
                {L({
                  pt: 'ACÇÕES NECESSÁRIAS',
                  en: 'ESSENTIAL ACTIONS',
                  fr: 'ACTIONS ESSENTIELLES',
                })}
              </span>
              <span className="rounded bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                {L({ pt: 'Hoje', en: 'Today', fr: "Aujourd'hui" })}
              </span>
            </div>

            {unreadDocs.length > 0 ? (
              unreadDocs.slice(0, 2).map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-action-primary)]">
                      {doc.discipline}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {L({
                        pt: `${doc.readingProgress}% lido`,
                        en: `${doc.readingProgress}% read`,
                        fr: `${doc.readingProgress}% lu`,
                      })}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                    {doc.title}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2">
                    {doc.excerpt}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => openDocumentReader(doc.id)}
                      className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                    >
                      {L({
                        pt: 'Continuar Leitura',
                        en: 'Continue Reading',
                        fr: 'Continuer la lecture',
                      })}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Organizar a Smart Library',
                      en: 'Organize Smart Library',
                      fr: 'Organiser la Smart Library',
                    })}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Pesquise por texto integral, filtre por disciplina ou acompanhe o progresso de leitura dos seus documentos.',
                      en: 'Run full-text search, filter by subject, or track reading progress across your documents.',
                      fr: 'Recherchez en texte intégral, filtrez par discipline ou suivez la progression de lecture de vos documents.',
                    })}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate('library')}
                    className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    {L({
                      pt: 'Abrir Biblioteca',
                      en: 'Open Library',
                      fr: 'Ouvrir la bibliothèque',
                    })}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Column 3: Cyan Top Border — Profile & Platform Setup */}
          <div className="rounded-2xl border border-[var(--color-border-default)] border-t-[3px] border-t-[var(--color-accent-cyan-soft)] bg-[var(--color-bg-surface)] p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                •{' '}
                {L({
                  pt: 'PERFIL & CONFIGURAÇÃO',
                  en: 'PROFILE & SETTINGS',
                  fr: 'PROFIL & PARAMÈTRES',
                })}
              </span>
              <span className="rounded bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                {L({ pt: 'Opcional', en: 'Optional', fr: 'Optionnel' })}
              </span>
            </div>

            <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5 space-y-2 flex-1 flex flex-col justify-between">
              <div>
                <p className="font-mono text-[10px] text-[var(--color-action-primary)]">
                  {L({
                    pt: 'Configurações da Plataforma (SCR-94)',
                    en: 'Platform Settings (SCR-94)',
                    fr: 'Paramètres de la plateforme (SCR-94)',
                  })}
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Personalizar ambiente, perfil e idioma',
                    en: 'Customize workspace, profile, and language',
                    fr: "Personnaliser l'espace, le profil et la langue",
                  })}
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Ajuste o modo Canónico Claro / Obsidian Navy, a sua instituição ou exporte os dados da conta em JSON.',
                    en: 'Switch between Canonical Light / Obsidian Navy themes, update your institution, or export your account data as JSON.',
                    fr: 'Basculez entre le thème Clair Canonique et Obsidian Navy, mettez à jour votre institution ou exportez vos données en JSON.',
                  })}
                </p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                >
                  {L({
                    pt: 'Abrir Configurações',
                    en: 'Open Settings',
                    fr: 'Ouvrir les paramètres',
                  })}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROW 4: Núcleos de Aprendizagem Instrumental (4 cards matching SCR-07) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'ESPAÇOS DE ACÇÃO DIRECTA',
                en: 'DIRECT ACTION WORKSPACES',
                fr: "ESPACES D'ACTION DIRECTE",
              })}
            </p>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Núcleos de Aprendizagem Instrumental',
                en: 'Instrumental Learning Hubs',
                fr: "Pôles d'apprentissage instrumental",
              })}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: L({
                pt: 'Biblioteca Pessoal',
                en: 'Personal Library',
                fr: 'Bibliothèque personnelle',
              }),
              desc: L({
                pt: 'Consulta todos os teus PDFs e apontamentos TXT com pesquisa, filtros e progresso guardado.',
                en: 'Browse all your PDFs and TXT notes with full-text search, filters, and saved progress.',
                fr: 'Consultez tous vos PDF et notes TXT avec recherche, filtres et progression sauvegardée.',
              }),
              cta: L({
                pt: 'Abrir Biblioteca',
                en: 'Open Library',
                fr: 'Ouvrir la bibliothèque',
              }),
              route: 'library' as const,
              icon: <BookOpen className="h-4 w-4" />,
            },
            {
              title: L({
                pt: 'Importação PDF & TXT',
                en: 'PDF & TXT Import',
                fr: 'Importation PDF & TXT',
              }),
              desc: L({
                pt: 'Carrega documentos académicos ou cola apontamentos com pipeline transparente de 6 etapas.',
                en: 'Upload academic documents or paste notes through a transparent 6-stage ingestion pipeline.',
                fr: 'Téléversez des documents académiques ou collez vos notes via un pipeline transparent en 6 étapes.',
              }),
              cta: L({
                pt: 'Importar Fonte',
                en: 'Import Source',
                fr: 'Importer une source',
              }),
              route: 'import' as const,
              icon: <Upload className="h-4 w-4" />,
            },
            {
              title: L({
                pt: 'Estúdio de Aprendizagem',
                en: 'Learning Studio',
                fr: "Studio d'apprentissage",
              }),
              desc: L({
                pt: 'Área preparada para leitura concentrada, síntese e verificação de fontes do workspace.',
                en: 'Dedicated workspace for focused reading, synthesis, and source verification.',
                fr: 'Espace conçu pour la lecture concentrée, la synthèse et la vérification des sources.',
              }),
              cta: L({
                pt: 'Abrir Estúdio',
                en: 'Open Studio',
                fr: 'Ouvrir le Studio',
              }),
              route: 'studio' as const,
              icon: <Layers className="h-4 w-4" />,
            },
            {
              title: L({
                pt: 'Configurações & Perfil',
                en: 'Settings & Profile',
                fr: 'Paramètres & Profil',
              }),
              desc: L({
                pt: 'Gere o teu perfil académico, alterna Light/Dark e exporta os teus dados com soberania.',
                en: 'Manage your academic profile, toggle Light/Dark mode, and export your data with full sovereignty.',
                fr: 'Gérez votre profil académique, basculez Clair/Sombre et exportez vos données en toute souveraineté.',
              }),
              cta: L({
                pt: 'Gerir Conta',
                en: 'Manage Account',
                fr: 'Gérer le compte',
              }),
              route: 'settings' as const,
              icon: <Settings className="h-4 w-4" />,
            },
          ].map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => navigate(item.route)}
              className="group rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 text-left shadow-xs hover:border-[var(--color-action-primary)]/50 hover:shadow-sm transition-all flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)] group-hover:bg-[var(--color-bg-container)]">
                  {item.icon}
                </div>
                <h3 className="mt-3.5 text-sm font-bold text-[var(--color-text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.desc}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-action-primary)]">
                <span>{item.cta}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* ROW 5: Os Teus Materiais em Estudo Ativo (Horizontal Carousel matching SCR-07) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'ACERVO COGNITIVO ACTIVO',
                en: 'ACTIVE COGNITIVE COLLECTION',
                fr: 'FONDS COGNITIF ACTIF',
              })}
            </p>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Os Teus Materiais em Estudo Activo',
                en: 'Your Active Study Materials',
                fr: "Vos supports d'étude actifs",
              })}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline font-mono text-[11px] text-[var(--color-text-muted)]">
              {formatNumber(documents.length, locale)}{' '}
              {documents.length === 1
                ? L({ pt: 'documento', en: 'document', fr: 'document' })
                : L({ pt: 'documentos', en: 'documents', fr: 'documents' })}
            </span>
            <button
              type="button"
              aria-label={L({
                pt: 'Deslocar para a esquerda',
                en: 'Scroll left',
                fr: 'Défiler vers la gauche',
              })}
              onClick={() => scrollCarousel('left')}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={L({
                pt: 'Deslocar para a direita',
                en: 'Scroll right',
                fr: 'Défiler vers la droite',
              })}
              onClick={() => scrollCarousel('right')}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div ref={carouselRef} className="flex gap-4 overflow-x-auto pb-2 snap-x">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="w-[290px] shrink-0 snap-start rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden shadow-xs hover:border-[var(--color-action-primary)]/50 transition-all flex flex-col justify-between"
            >
              {/* Top Visual Band */}
              <div className="relative h-28 bg-[var(--color-bg-container)] p-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white">
                    <FileText className="h-3 w-3" />
                    {doc.format}
                  </span>
                  {doc.status === 'failed' ? (
                    <span className="rounded bg-[var(--color-status-error-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-status-error)]">
                      {L({ pt: 'Erro', en: 'Error', fr: 'Erreur' })}
                    </span>
                  ) : (
                    <span className="rounded bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)] tabular-nums">
                      {L({
                        pt: `${doc.readingProgress}% Concluído`,
                        en: `${doc.readingProgress}% Completed`,
                        fr: `${doc.readingProgress}% Terminé`,
                      })}
                    </span>
                  )}
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-surface)]/70">
                  <div
                    className={`h-full rounded-full ${
                      doc.status === 'failed'
                        ? 'bg-[var(--color-status-error)]'
                        : 'bg-[var(--color-action-primary)]'
                    }`}
                    style={{
                      width: `${doc.status === 'failed' ? 28 : Math.max(8, doc.readingProgress)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 flex flex-col justify-between flex-1 gap-3">
                <div>
                  <p className="font-mono text-[10px] text-[var(--color-text-muted)] truncate">
                    {doc.discipline} · {formatNumber(doc.wordCount, locale)}{' '}
                    {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[var(--color-text-primary)] line-clamp-1">
                    {doc.title}
                  </h3>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    {formatLocalizedRelativeTime(doc.updatedAt, locale)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openDocumentReader(doc.id)}
                    className="rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    {doc.status === 'failed'
                      ? L({ pt: 'Resolver', en: 'Resolve', fr: 'Résoudre' })
                      : L({ pt: 'Continuar', en: 'Continue', fr: 'Continuer' })}
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* Quick Import Card in Carousel */}
          <button
            type="button"
            onClick={() => navigate('import')}
            className="w-[260px] shrink-0 snap-start rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/70 p-5 flex flex-col items-center justify-center text-center hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer min-h-[210px]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-xs">
              <Plus className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Importar PDF ou TXT',
                en: 'Import PDF or TXT',
                fr: 'Importer un PDF ou TXT',
              })}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Adiciona materiais à tua biblioteca pessoal',
                en: 'Add study materials to your personal library',
                fr: 'Ajoutez des supports à votre bibliothèque personnelle',
              })}
            </p>
          </button>
        </div>
      </section>

      {/* University Class Join Code & Institutional Voucher Redemption */}
      <StudentUniversityAccessCard />
    </div>
  );
}
