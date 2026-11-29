import React, { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Check,
  CheckCircle2,
  Compass,
  Eye,
  History,
  Layers,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { formatDateTime, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  KuiAssessmentKind,
  KuiLearningFormatPreference,
  KuiPreferredDepth,
  KuiPreferredPace,
} from '@/src/types/contracts';
import { KuiQuickExplorerModal } from './KuiQuickExplorerModal';

export function KuiSettingsPanel() {
  const { locale, kuiOverview, setKuiOverview, refreshKuiProfile, pushToast } = useApp();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [selectedFormats, setSelectedFormats] = useState<KuiLearningFormatPreference[]>([]);
  const [preferredDepth, setPreferredDepth] = useState<KuiPreferredDepth>('balanced');
  const [preferredPace, setPreferredPace] = useState<KuiPreferredPace>('steady');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [togglingConsent, setTogglingConsent] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [modalKind, setModalKind] = useState<KuiAssessmentKind | null>(null);
  const [showAuditLog, setShowAuditLog] = useState(false);

  useEffect(() => {
    void refreshKuiProfile();
  }, [locale, refreshKuiProfile]);

  useEffect(() => {
    if (!kuiOverview) return;
    const prefs = kuiOverview.profile.declared.preferences;
    setSelectedFormats(prefs.preferredFormats);
    setPreferredDepth(prefs.preferredDepth);
    setPreferredPace(prefs.preferredPace);
  }, [kuiOverview]);

  if (!kuiOverview) {
    return (
      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 flex items-center justify-center gap-2 text-[13px] text-[var(--color-text-secondary)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        {L({
          pt: 'A carregar o Perfil Dinâmico de Inteligência...',
          en: 'Loading Dynamic Learning Intelligence Profile...',
          fr: "Chargement du Profil dynamique d'intelligence...",
        })}
      </div>
    );
  }

  const { profile, catalog } = kuiOverview;
  const { declared, observed, inferred, validated, consent, recentAuditLog, futurePhaseReadiness } =
    profile;

  const toggleFormat = (id: KuiLearningFormatPreference) => {
    setSelectedFormats((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 5) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    try {
      const res = await kudulaApi.updateKuiPreferences({
        preferredFormats: selectedFormats,
        preferredDepth,
        preferredPace,
        origin: 'settings',
      });
      setKuiOverview(res.data);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Preferências declaradas actualizadas',
          en: 'Declared preferences updated',
          fr: 'Préférences déclarées mises à jour',
        }),
        description: L({
          pt: 'O Tutor Kudu e o Kudu Voice aplicam imediatamente a nova calibração.',
          en: 'Tutor Kudu and Kudu Voice apply the new calibration immediately.',
          fr: 'Le Tuteur Kudu et Kudu Voice appliquent immédiatement la nouvelle calibration.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao guardar preferências',
          en: 'Failed to save preferences',
          fr: "Échec de l'enregistrement",
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleToggleBehavioralPersonalization = async () => {
    setTogglingConsent(true);
    try {
      const nextValue = !consent.behavioralPersonalization;
      const res = await kudulaApi.updateKuiConsent({ behavioralPersonalization: nextValue });
      setKuiOverview(res.data);
      pushToast({
        tone: 'info',
        title: nextValue
          ? L({
              pt: 'Adaptação comportamental silenciosa activada',
              en: 'Silent behavioral adaptation enabled',
              fr: 'Adaptation comportementale silencieuse activée',
            })
          : L({
              pt: 'Adaptação comportamental pausada (Opt-out)',
              en: 'Behavioral adaptation paused (Opt-out)',
              fr: 'Adaptation comportementale en pause (Opt-out)',
            }),
        description: nextValue
          ? L({
              pt: 'Padrões recorrentes voltam a ajustar suavemente o Tutor Kudu.',
              en: 'Recurring patterns will gently fine-tune Tutor Kudu again.',
              fr: 'Vos habitudes récurrentes ajusteront de nouveau le Tuteur Kudu en douceur.',
            })
          : L({
              pt: 'Nenhum novo sinal comportamental será recolhido; apenas preferências declaradas permanecem activas.',
              en: 'No new behavioral signals will be collected; only declared preferences stay active.',
              fr: 'Aucun nouveau signal comportemental ne sera collecté ; seules vos préférences déclarées restent actives.',
            }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao actualizar consentimento',
          en: 'Failed to update consent',
          fr: 'Échec de mise à jour du consentement',
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setTogglingConsent(false);
    }
  };

  const handleReviewInference = async (inferenceId: string, decision: 'accepted' | 'dismissed') => {
    try {
      const res = await kudulaApi.reviewKuiInference(inferenceId, decision);
      setKuiOverview(res.data);
      pushToast({
        tone: 'success',
        title:
          decision === 'accepted'
            ? L({ pt: 'Hipótese confirmada', en: 'Hypothesis confirmed', fr: 'Hypothèse confirmée' })
            : L({ pt: 'Hipótese descartada', en: 'Hypothesis dismissed', fr: 'Hypothèse écartée' }),
        description:
          decision === 'accepted'
            ? L({
                pt: 'O Tutor Kudu reforçará esta adaptação silenciosa.',
                en: 'Tutor Kudu will reinforce this silent adaptation.',
                fr: 'Le Tuteur Kudu renforcera cette adaptation silencieuse.',
              })
            : L({
                pt: 'Esta hipótese deixou de influenciar o Tutor Kudu.',
                en: 'This hypothesis will no longer influence Tutor Kudu.',
                fr: "Cette hypothèse n'influencera plus le Tuteur Kudu.",
              }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível actualizar a hipótese',
          en: 'Could not update hypothesis',
          fr: "Impossible de mettre à jour l'hypothèse",
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    }
  };

  const handleClearBehavioralData = async () => {
    setClearingData(true);
    try {
      const res = await kudulaApi.clearKuiBehavioralData();
      setKuiOverview(res.data.overview);
      setConfirmClearOpen(false);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Dados comportamentais limpos',
          en: 'Behavioral data cleared',
          fr: 'Données comportementales effacées',
        }),
        description: L({
          pt: `${res.data.removedEvents} sinais e ${res.data.removedInferences} hipóteses foram removidos. As tuas preferências declaradas foram preservadas.`,
          en: `${res.data.removedEvents} signals and ${res.data.removedInferences} hypotheses were removed. Your declared preferences were preserved.`,
          fr: `${res.data.removedEvents} signaux et ${res.data.removedInferences} hypothèses ont été supprimés. Vos préférences déclarées sont intactes.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao limpar dados',
          en: 'Error clearing data',
          fr: 'Erreur lors de la suppression',
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setClearingData(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Governance Summary */}
      <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-action-primary)]">
              <Sparkles className="w-3.5 h-3.5" />
              {L({
                pt: 'Kudula User Intelligence (KUI) · Transparência & Controlo',
                en: 'Kudula User Intelligence (KUI) · Transparency & Control',
                fr: 'Kudula User Intelligence (KUI) · Transparence & Contrôle',
              })}
            </div>
            <h2 className="mt-1 text-[19px] font-bold text-[var(--color-text-primary)]">
              {profile.immediateInsight.headline}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--color-text-secondary)] max-w-2xl leading-relaxed">
              {L({
                pt: 'A Kudula separa rigorosamente o que declaraste, o que foi observado no teu uso real, o que foi inferido como hipótese evolutiva e o que será validado por evidência futura.',
                en: 'Kudula strictly separates what you declared, what was observed from real study usage, what was inferred as an evolving hypothesis, and what is validated by future evidence.',
                fr: 'Kudula sépare rigoureusement ce que vous avez déclaré, ce qui a été observé dans votre pratique réelle, ce qui est inféré comme hypothèse évolutive et ce qui est validé par des preuves.',
              })}
            </p>
          </div>
          {consent.minorEnhancedProtection && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              {L({
                pt: 'Protecção Reforçada para Menores',
                en: 'Enhanced Minor Protection',
                fr: 'Protection renforcée pour mineurs',
              })}
            </span>
          )}
        </div>
      </div>

      {/* LAYER 1: DECLARED */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--color-action-primary)]">
              {L({
                pt: 'Camada 1 · Declarado por ti',
                en: 'Layer 1 · Declared by You',
                fr: 'Couche 1 · Déclaré par vous',
              })}
            </span>
            <h3 className="text-[15px] font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Preferências de Aprendizagem & Explorações Opcionais',
                en: 'Learning Preferences & Optional Explorations',
                fr: "Préférences d'apprentissage & Explorations optionnelles",
              })}
            </h3>
          </div>
          <button
            type="button"
            disabled={savingPrefs}
            onClick={handleSavePrefs}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] text-[var(--color-action-text)] px-3.5 py-2 text-[12.5px] font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {savingPrefs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            {L({
              pt: 'Guardar preferências',
              en: 'Save preferences',
              fr: 'Enregistrer les préférences',
            })}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {catalog.learningFormats.map((fmt) => {
            const active = selectedFormats.includes(fmt.id);
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => toggleFormat(fmt.id)}
                className={`text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-action-primary)]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-[var(--color-text-primary)]">
                    {fmt.label}
                  </span>
                  {active && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-action-primary)]" />}
                </div>
                <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">{fmt.shortDesc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--color-border-default)]">
          <div>
            <p className="text-[12px] font-semibold text-[var(--color-text-primary)] mb-1.5">
              {L({ pt: 'Profundidade preferida', en: 'Preferred depth', fr: 'Profondeur préférée' })}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['concise', L({ pt: 'Directa', en: 'Concise', fr: 'Concise' })],
                  ['balanced', L({ pt: 'Equilibrada', en: 'Balanced', fr: 'Équilibrée' })],
                  ['deep', L({ pt: 'Profunda', en: 'Deep', fr: 'Approfondie' })],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreferredDepth(id)}
                  className={`rounded-lg border py-1.5 text-[12px] font-medium cursor-pointer ${
                    preferredDepth === id
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                      : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[12px] font-semibold text-[var(--color-text-primary)] mb-1.5">
              {L({ pt: 'Ritmo preferido', en: 'Preferred pace', fr: 'Rythme préféré' })}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['guided', L({ pt: 'Guiado', en: 'Guided', fr: 'Guidé' })],
                  ['steady', L({ pt: 'Constante', en: 'Steady', fr: 'Constant' })],
                  ['accelerated', L({ pt: 'Acelerado', en: 'Fast', fr: 'Accéléré' })],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreferredPace(id)}
                  className={`rounded-lg border py-1.5 text-[12px] font-medium cursor-pointer ${
                    preferredPace === id
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                      : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Exploratory MI & RIASEC Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--color-border-default)]">
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--color-text-primary)]">
                <Brain className="w-4 h-4 text-[var(--color-action-primary)]" />
                {L({
                  pt: 'Inteligências Múltiplas',
                  en: 'Multiple Intelligences',
                  fr: 'Intelligences multiples',
                })}
              </span>
              <button
                type="button"
                onClick={() => setModalKind('multiple_intelligences')}
                className="text-[12px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
              >
                {declared.multipleIntelligences
                  ? L({ pt: 'Refazer', en: 'Retake', fr: 'Refaire' })
                  : L({ pt: 'Explorar (~40s)', en: 'Explore (~40s)', fr: 'Explorer (~40s)' })}
              </button>
            </div>
            {declared.multipleIntelligences ? (
              <p className="text-[12px] text-[var(--color-text-secondary)] leading-relaxed">
                {declared.multipleIntelligences.summaryInsight}
              </p>
            ) : (
              <p className="text-[12px] text-[var(--color-text-muted)]">
                {L({
                  pt: 'Ainda não realizado. Mapa exploratório opcional para variar analogias e explicações.',
                  en: 'Not completed yet. Optional exploratory map to diversify analogies and explanations.',
                  fr: "Pas encore complété. Carte exploratoire optionnelle pour varier les analogies et explications.",
                })}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--color-text-primary)]">
                <Compass className="w-4 h-4 text-[var(--color-action-primary)]" />
                {L({
                  pt: 'Interesses (RIASEC)',
                  en: 'Interests (RIASEC)',
                  fr: 'Intérêts (RIASEC)',
                })}
              </span>
              <button
                type="button"
                onClick={() => setModalKind('riasec')}
                className="text-[12px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
              >
                {declared.riasec
                  ? L({ pt: 'Refazer', en: 'Retake', fr: 'Refaire' })
                  : L({ pt: 'Explorar (~30s)', en: 'Explore (~30s)', fr: 'Explorer (~30s)' })}
              </button>
            </div>
            {declared.riasec ? (
              <p className="text-[12px] text-[var(--color-text-secondary)] leading-relaxed">
                {declared.riasec.summaryInsight}
              </p>
            ) : (
              <p className="text-[12px] text-[var(--color-text-muted)]">
                {L({
                  pt: 'Ainda não realizado. Ajuda a contextualizar exemplos e futuras recomendações de carreira.',
                  en: 'Not completed yet. Helps contextualize examples and future career recommendations.',
                  fr: 'Pas encore complété. Aide à contextualiser les exemples et futures recommandations de carrière.',
                })}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* LAYER 2 & 3: OBSERVED & INFERRED */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Layer 2: Observed */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.06em] text-sky-600 dark:text-sky-400">
                <Eye className="w-3.5 h-3.5" />{' '}
                {L({
                  pt: `Camada 2 · Observado (${observed.windowDays} dias)`,
                  en: `Layer 2 · Observed (${observed.windowDays} days)`,
                  fr: `Couche 2 · Observé (${observed.windowDays} jours)`,
                })}
              </span>
              <h3 className="text-[15px] font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Sinais Reais de Aprendizagem',
                  en: 'Real Learning Signals',
                  fr: "Signaux réels d'apprentissage",
                })}
              </h3>
            </div>
            <span className="text-[12px] font-semibold text-[var(--color-text-secondary)] bg-[var(--color-bg-subtle)] border border-[var(--color-border-default)] rounded-lg px-2.5 py-1">
              {L({
                pt: `${observed.totalSignals} sinais`,
                en: `${observed.totalSignals} signals`,
                fr: `${observed.totalSignals} signaux`,
              })}
            </span>
          </div>

          {observed.topUsedFormats.length > 0 ? (
            <div className="space-y-2">
              {observed.topUsedFormats.map((item) => (
                <div
                  key={item.format}
                  className="flex items-center justify-between rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-[12.5px]"
                >
                  <span className="font-medium text-[var(--color-text-primary)]">{item.label}</span>
                  <span className="text-[var(--color-text-secondary)] font-semibold">
                    {item.count}x
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12.5px] text-[var(--color-text-muted)] leading-relaxed">
              {L({
                pt: `Ainda sem sinais comportamentais suficientes nos últimos ${observed.windowDays} dias. À medida que usas o Estúdio, Tutor Kudu e Kudu Voice, o resumo aparece aqui.`,
                en: `Not enough behavioral signals over the last ${observed.windowDays} days yet. As you use the Studio, Tutor Kudu, and Kudu Voice, your summary will appear here.`,
                fr: `Pas encore assez de signaux comportementaux ces ${observed.windowDays} derniers jours. Votre résumé apparaîtra ici au fil de votre utilisation du Studio, du Tuteur Kudu et de Kudu Voice.`,
              })}
            </p>
          )}
        </section>

        {/* Layer 3: Inferred */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.06em] text-amber-600 dark:text-amber-400">
              <Activity className="w-3.5 h-3.5" />{' '}
              {L({
                pt: 'Camada 3 · Inferido (Adaptação Silenciosa)',
                en: 'Layer 3 · Inferred (Silent Adaptation)',
                fr: 'Couche 3 · Inféré (Adaptation silencieuse)',
              })}
            </span>
            <h3 className="text-[15px] font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Hipóteses Multi-Sinal (mín. 3 sinais)',
                en: 'Multi-Signal Hypotheses (min. 3 signals)',
                fr: 'Hypothèses multi-signaux (min. 3 signaux)',
              })}
            </h3>
          </div>

          {inferred.length > 0 ? (
            <div className="space-y-2.5">
              {inferred.map((hyp) => (
                <div
                  key={hyp.id}
                  className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[var(--color-text-primary)] leading-snug">
                      {hyp.title}
                    </p>
                    <span className="text-[11px] font-semibold text-[var(--color-text-muted)] shrink-0">
                      {Math.round(hyp.confidence * 100)}% ·{' '}
                      {L({
                        pt: `${hyp.signalCount} sinais`,
                        en: `${hyp.signalCount} signals`,
                        fr: `${hyp.signalCount} signaux`,
                      })}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--color-text-secondary)] leading-relaxed">
                    {hyp.description}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      {L({ pt: 'Estado:', en: 'Status:', fr: 'Statut :' })}{' '}
                      <strong className="text-[var(--color-text-primary)]">
                        {hyp.status === 'accepted'
                          ? L({ pt: 'Confirmada', en: 'Confirmed', fr: 'Confirmée' })
                          : hyp.status === 'dismissed'
                            ? L({ pt: 'Descartada', en: 'Dismissed', fr: 'Écartée' })
                            : L({
                                pt: 'Activa silenciosamente',
                                en: 'Silently active',
                                fr: 'Active silencieusement',
                              })}
                      </strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {hyp.status !== 'accepted' && (
                        <button
                          type="button"
                          onClick={() => handleReviewInference(hyp.id, 'accepted')}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />{' '}
                          {L({ pt: 'Confirmar', en: 'Confirm', fr: 'Confirmer' })}
                        </button>
                      )}
                      {hyp.status !== 'dismissed' && (
                        <button
                          type="button"
                          onClick={() => handleReviewInference(hyp.id, 'dismissed')}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />{' '}
                          {L({ pt: 'Descartar', en: 'Dismiss', fr: 'Écarter' })}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12.5px] text-[var(--color-text-muted)] leading-relaxed">
              {L({
                pt: 'Nenhuma hipótese activa ainda. A Kudula nunca tira conclusões de cliques isolados — só cria adaptações silenciosas após pelo menos 3 sinais consistentes.',
                en: 'No active hypotheses yet. Kudula never jumps to conclusions from isolated clicks — silent adaptations require at least 3 consistent signals.',
                fr: "Aucune hypothèse active pour l'instant. Kudula ne conclut jamais sur un clic isolé : au moins 3 signaux cohérents sont requis.",
              })}
            </p>
          )}
        </section>
      </div>

      {/* LAYER 4 + PRIVACY CONTROLS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Privacy & Opt-Out Governance */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Lock className="w-4 h-4" />
            <h3 className="text-[15px] font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Privacidade & Controlo dos Dados',
                en: 'Privacy & Data Controls',
                fr: 'Confidentialité & Contrôle des données',
              })}
            </h3>
          </div>

          <div className="flex items-start justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5">
            <div>
              <p className="text-[13px] font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Adaptação comportamental silenciosa (Fase 2)',
                  en: 'Silent behavioral adaptation (Phase 2)',
                  fr: 'Adaptation comportementale silencieuse (Phase 2)',
                })}
              </p>
              <p className="text-[11.5px] text-[var(--color-text-secondary)] mt-0.5 leading-snug">
                {L({
                  pt: 'Permite que o Tutor Kudu aprenda suavemente com os formatos que mais usas. Podes desactivar a qualquer momento sem perder acesso à plataforma.',
                  en: 'Lets Tutor Kudu gently learn from the formats you use most. You can turn this off anytime without losing access to any feature.',
                  fr: 'Permet au Tuteur Kudu de s’adapter en douceur aux formats que vous utilisez le plus. Désactivable à tout moment sans restriction.',
                })}
              </p>
            </div>
            <button
              type="button"
              disabled={togglingConsent}
              onClick={handleToggleBehavioralPersonalization}
              aria-pressed={consent.behavioralPersonalization}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                consent.behavioralPersonalization
                  ? 'bg-[var(--color-action-primary)]'
                  : 'bg-[var(--color-border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white transition-transform ${
                  consent.behavioralPersonalization ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="pt-1 space-y-2">
            {!confirmClearOpen ? (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/5 px-3.5 py-2 text-[12.5px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {L({
                  pt: 'Limpar histórico comportamental e hipóteses',
                  en: 'Clear behavioral history and hypotheses',
                  fr: "Effacer l'historique comportemental et les hypothèses",
                })}
              </button>
            ) : (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/5 p-3 space-y-2.5">
                <p className="text-[12px] text-[var(--color-text-primary)] leading-snug">
                  {L({
                    pt: 'Confirmas que pretendes apagar todos os sinais observados e hipóteses inferidas? As tuas preferências declaradas permanecem intactas.',
                    en: 'Are you sure you want to delete all observed signals and inferred hypotheses? Your declared preferences remain intact.',
                    fr: 'Confirmez-vous la suppression de tous les signaux observés et hypothèses inférées ? Vos préférences déclarées restent intactes.',
                  })}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={clearingData}
                    onClick={handleClearBehavioralData}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 text-white px-3 py-1.5 text-[12px] font-semibold hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                  >
                    {clearingData && <Loader2 className="w-3 h-3 animate-spin" />}
                    {L({ pt: 'Sim, limpar agora', en: 'Yes, clear now', fr: 'Oui, effacer maintenant' })}
                  </button>
                  <button
                    type="button"
                    disabled={clearingData}
                    onClick={() => setConfirmClearOpen(false)}
                    className="rounded-lg border border-[var(--color-border-default)] px-3 py-1.5 text-[12px] font-medium text-[var(--color-text-secondary)] cursor-pointer"
                  >
                    {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Layer 4 (Validated — Phase 3) & Phases 3-6 Architecture Readiness */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-[var(--color-action-primary)]">
            <Layers className="w-4 h-4" />
            <h3 className="text-[15px] font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Camada 4 · Validado & Evolução Preparada',
                en: 'Layer 4 · Validated & Future Readiness',
                fr: 'Couche 4 · Validé & Évolution prête',
              })}
            </h3>
          </div>
          <p className="text-[12px] text-[var(--color-text-secondary)] leading-relaxed">
            {L({
              pt: `Evidências validadas por testes e domínio real (${validated.length} registadas) ficam separadas das hipóteses comportamentais. A arquitectura está preparada para as próximas fases sem migrações destrutivas:`,
              en: `Evidence validated through assessments and real mastery (${validated.length} recorded) stays separated from behavioral hypotheses. The architecture is ready for upcoming phases with zero breaking migrations:`,
              fr: `Les preuves validées par tests et maîtrise réelle (${validated.length} enregistrées) restent séparées des hypothèses comportementales. L'architecture est prête pour les prochaines phases :`,
            })}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
            <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2.5">
              <p className="font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Fase 3 · Domínio Real',
                  en: 'Phase 3 · Real Mastery',
                  fr: 'Phase 3 · Maîtrise réelle',
                })}
              </p>
              <p className="text-[var(--color-text-muted)]">
                {L({
                  pt: 'Baselines, lacunas e revisão FSRS',
                  en: 'Baselines, gaps & FSRS review',
                  fr: 'Baselines, lacunes & révision FSRS',
                })}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2.5">
              <p className="font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Fase 4 · Adaptação',
                  en: 'Phase 4 · Adaptation',
                  fr: 'Phase 4 · Adaptation',
                })}
              </p>
              <p className="text-[var(--color-text-muted)]">
                {L({ pt: 'Política:', en: 'Policy:', fr: 'Politique :' })}{' '}
                {futurePhaseReadiness.phase4AdaptiveLearning.activePolicyPreview.difficultyAdjustmentMode}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2.5">
              <p className="font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Fase 5 · Carreira & Voz',
                  en: 'Phase 5 · Career & Voice',
                  fr: 'Phase 5 · Carrière & Voix',
                })}
              </p>
              <p className="text-[var(--color-text-muted)]">
                {futurePhaseReadiness.phase5CareerAndVoice.bridge.riasecCode
                  ? L({
                      pt: `Ponte RIASEC ${futurePhaseReadiness.phase5CareerAndVoice.bridge.riasecCode} pronta`,
                      en: `RIASEC ${futurePhaseReadiness.phase5CareerAndVoice.bridge.riasecCode} bridge ready`,
                      fr: `Passerelle RIASEC ${futurePhaseReadiness.phase5CareerAndVoice.bridge.riasecCode} prête`,
                    })
                  : L({
                      pt: 'Ponte IKC / MICK preparada',
                      en: 'IKC / MICK bridge ready',
                      fr: 'Passerelle IKC / MICK prête',
                    })}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-2.5">
              <p className="font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Fase 6 · Firewall B2B',
                  en: 'Phase 6 · B2B Firewall',
                  fr: 'Phase 6 · Pare-feu B2B',
                })}
              </p>
              <p className="text-[var(--color-text-muted)]">
                {L({
                  pt: `Agregação anónima (k ≥ ${futurePhaseReadiness.phase6InstitutionalFirewall.minAnonymityCohortSize})`,
                  en: `Anonymous aggregation (k ≥ ${futurePhaseReadiness.phase6InstitutionalFirewall.minAnonymityCohortSize})`,
                  fr: `Agrégation anonyme (k ≥ ${futurePhaseReadiness.phase6InstitutionalFirewall.minAnonymityCohortSize})`,
                })}
              </p>
            </div>
          </div>

          {/* Collapsible Audit Trail */}
          <div className="pt-1 border-t border-[var(--color-border-default)]">
            <button
              type="button"
              onClick={() => setShowAuditLog((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              {showAuditLog
                ? L({
                    pt: 'Ocultar registo de auditoria',
                    en: 'Hide audit log',
                    fr: "Masquer le journal d'audit",
                  })
                : L({
                    pt: `Ver registo de auditoria (${recentAuditLog.length})`,
                    en: `View audit log (${recentAuditLog.length})`,
                    fr: `Voir le journal d'audit (${recentAuditLog.length})`,
                  })}
            </button>
            {showAuditLog && (
              <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {recentAuditLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-md bg-[var(--color-bg-subtle)] border border-[var(--color-border-default)] px-2.5 py-1.5 text-[11px]"
                  >
                    <p className="text-[var(--color-text-primary)]">{entry.summary}</p>
                    <p className="text-[var(--color-text-muted)]">
                      {formatDateTime(entry.timestamp, locale)} ·{' '}
                      {L({ pt: 'camada:', en: 'layer:', fr: 'couche :' })} {entry.affectedLayer}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <KuiQuickExplorerModal kind={modalKind} onClose={() => setModalKind(null)} />
    </div>
  );
}
