/**
 * Kudula User Intelligence (KUI — KUDULA-STR-005)
 * Central Orchestration Service — Phases 0, 1, and 2 + Extensible Architecture (Phases 3-6).
 *
 * Responsibilities:
 * - Phase 0: Initialize separated KUI profile layers, consent defaults, minor protection, audit log.
 * - Phase 1: Manage declared preferences, optional MI & RIASEC exploratory assessments, immediate useful insights.
 * - Phase 2: Ingest consent-checked behavioral events, compute observed summaries & multi-signal hypotheses,
 *            and generate silent adaptation directives for Tutor Kudu (text + Kudu Voice).
 */
import crypto from 'node:crypto';
import type {
  KuiAssessmentKind,
  KuiAssessmentRecord,
  KuiBehavioralEvent,
  KuiBehavioralEventType,
  KuiConsentRecord,
  KuiDeclaredPreferences,
  KuiImmediateInsight,
  KuiInferredHypothesis,
  KuiLearningFormatPreference,
  KuiModuleName,
  KuiOverviewResponse,
  KuiPreferredDepth,
  KuiPreferredPace,
  KuiProfileUpdateLogEntry,
  RiasecKey,
  UserIntelligenceProfile,
  UserProfile,
} from '../../../src/types/contracts.ts';
import { foundationStore } from '../../repositories/store.ts';
import {
  getDefaultFormatsForProfile,
  getFormatLabel,
  getKuiAssessmentsCatalog,
  getKuiLearningFormatsCatalog,
  getRiasecCareerTracks,
  localizeKuiAssessmentRecord,
  resolveKuiLang,
  scoreKuiAssessment,
} from './assessmentCatalog.ts';
import { computeObservedSummary, evaluateBehavioralHypotheses } from './behavioralEngine.ts';
import { buildFuturePhaseReadiness, defaultPhase3LearningHook } from './futurePhaseAdapters.ts';

function appendAudit(input: {
  userId: string;
  action: KuiProfileUpdateLogEntry['action'];
  actor: 'user' | 'system';
  affectedLayer: KuiProfileUpdateLogEntry['affectedLayer'];
  summary: string;
}): void {
  foundationStore.kuiAuditRepo.append({
    id: `kui_log_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    userId: input.userId,
    timestamp: new Date().toISOString(),
    action: input.action,
    actor: input.actor,
    affectedLayer: input.affectedLayer,
    summary: input.summary,
  });
}

export function ensureKuiConsent(user: UserProfile): KuiConsentRecord {
  const existing = foundationStore.kuiConsentRepo.findByUser(user.id);
  const mustProtectMinor = Boolean(user.safetyProfile?.minorSafeMode);
  if (existing) {
    if (mustProtectMinor && !existing.minorEnhancedProtection) {
      const hardened: KuiConsentRecord = {
        ...existing,
        minorEnhancedProtection: true,
        updatedAt: new Date().toISOString(),
      };
      return foundationStore.kuiConsentRepo.save(hardened);
    }
    return existing;
  }

  const created: KuiConsentRecord = {
    userId: user.id,
    essentialLearningProfile: true,
    behavioralPersonalization: true,
    exploratoryAssessmentsConsent: true,
    minorEnhancedProtection: mustProtectMinor,
    updatedAt: new Date().toISOString(),
  };
  return foundationStore.kuiConsentRepo.save(created);
}

export function ensureKuiDeclaredPreferences(user: UserProfile): KuiDeclaredPreferences {
  const existing = foundationStore.kuiPrefsRepo.findByUser(user.id);
  if (existing) {
    const { userId: _ignored, ...prefs } = existing;
    return prefs;
  }

  const now = new Date().toISOString();
  const persistedKui = user.onboardingData?.kuiPreferences ?? user.onboarding?.kuiPreferences;
  const hasPersistedKui = Boolean(
    persistedKui &&
      Array.isArray(persistedKui.preferredFormats) &&
      persistedKui.preferredFormats.length > 0,
  );
  const defaultPrefs: KuiDeclaredPreferences = {
    preferredFormats: hasPersistedKui
      ? persistedKui!.preferredFormats!
      : getDefaultFormatsForProfile(user.profileType),
    preferredDepth:
      (hasPersistedKui ? persistedKui?.preferredDepth : undefined) ??
      (user.profileType === 'professional' ? 'concise' : 'balanced'),
    preferredPace:
      (hasPersistedKui ? persistedKui?.preferredPace : undefined) ??
      (user.profileType === 'general_education' ? 'guided' : 'steady'),
    motivationFocus: user.onboarding?.goal30Days || '',
    epistemicState: 'declared',
    origin: hasPersistedKui ? 'onboarding' : 'default',
    updatedAt: now,
  };

  foundationStore.kuiPrefsRepo.save({ userId: user.id, ...defaultPrefs });
  appendAudit({
    userId: user.id,
    action: 'profile_initialized',
    actor: 'system',
    affectedLayer: 'declared',
    summary: hasPersistedKui
      ? 'Perfil Dinâmico de Inteligência (KUI) restaurado a partir da calibração guardada na conta.'
      : 'Perfil Dinâmico de Inteligência (KUI) inicializado com calibração base do teu perfil.',
  });
  return defaultPrefs;
}

export function buildImmediateInsight(input: {
  user: UserProfile;
  declared: KuiDeclaredPreferences;
  mi: KuiAssessmentRecord | null;
  riasec: KuiAssessmentRecord | null;
  activeInferencesCount: number;
  locale?: string;
}): KuiImmediateInsight {
  const { user, declared, mi, riasec, activeInferencesCount, locale } = input;
  const effectiveLocale = locale ?? user.preferences?.locale;
  const lang = resolveKuiLang(effectiveLocale);
  const pick = (pt: string, en: string, fr: string) =>
    lang === 'en' ? en : lang === 'fr' ? fr : pt;

  const formatLabels = declared.preferredFormats
    .slice(0, 3)
    .map((fmt) => getFormatLabel(fmt, effectiveLocale));

  const depthLabel =
    declared.preferredDepth === 'concise'
      ? pick('respostas directas e objectivas', 'direct, concise answers', 'réponses directes et concises')
      : declared.preferredDepth === 'deep'
        ? pick('explicações aprofundadas e rigorosas', 'in-depth, rigorous explanations', 'explications approfondies et rigoureuses')
        : pick('equilíbrio entre clareza e profundidade', 'balance between clarity and depth', 'équilibre entre clarté et profondeur');

  const paceLabel =
    declared.preferredPace === 'guided'
      ? pick('ritmo guiado passo a passo', 'guided step-by-step pace', 'rythme guidé étape par étape')
      : declared.preferredPace === 'accelerated'
        ? pick('ritmo ágil orientado a resultados', 'fast, outcome-driven pace', 'rythme rapide orienté résultats')
        : pick('ritmo constante e progressivo', 'steady, progressive pace', 'rythme constant et progressif');

  const bullets: string[] = [];
  if (formatLabels.length > 0) {
    bullets.push(
      pick(
        `Explicações priorizam ${formatLabels.join(' + ')}.`,
        `Explanations prioritize ${formatLabels.join(' + ')}.`,
        `Les explications privilégient ${formatLabels.join(' + ')}.`,
      ),
    );
  }
  bullets.push(
    pick(
      `Calibração de ritmo: ${depthLabel}, em ${paceLabel}.`,
      `Pace calibration: ${depthLabel}, at a ${paceLabel}.`,
      `Calibration du rythme : ${depthLabel}, à un ${paceLabel}.`,
    ),
  );

  if (mi && mi.topDimensions.length > 0) {
    const dims = mi.topDimensions
      .slice(0, 2)
      .map((d) => d.label)
      .join(pick(' e ', ' and ', ' et '));
    bullets.push(
      pick(
        `Afinidade exploratória em ${dims} reforça o ângulo das analogias.`,
        `Exploratory affinity in ${dims} enriches the angle of analogies.`,
        `L’affinité exploratoire en ${dims} enrichit l’angle des analogies.`,
      ),
    );
  }
  if (riasec?.riasecCode) {
    bullets.push(
      pick(
        `Interesses exploratórios ${riasec.riasecCode} orientam exemplos ligados às áreas que mais te motivam.`,
        `Exploratory interests ${riasec.riasecCode} guide examples toward fields that motivate you most.`,
        `Les intérêts exploratoires ${riasec.riasecCode} orientent les exemples vers vos domaines les plus motivants.`,
      ),
    );
  }
  if (activeInferencesCount > 0) {
    bullets.push(
      pick(
        'Adaptação silenciosa activa: o Tutor ajusta-se suavemente aos padrões observados no teu estudo.',
        'Silent adaptation active: the Tutor smoothly adapts to patterns observed in your study.',
        'Adaptation silencieuse active : le Tuteur s’ajuste en douceur aux habitudes observées.',
      ),
    );
  }

  const pendingExplorations: KuiAssessmentKind[] = [];
  if (!mi) pendingExplorations.push('multiple_intelligences');
  if (!riasec) pendingExplorations.push('riasec');

  let completionScore = declared.origin === 'default' ? 35 : 55;
  if (mi) completionScore += 25;
  if (riasec) completionScore += 20;

  let headline = pick(
    'O Tutor Kudu já está calibrado para o teu estilo de estudo',
    'Tutor Kudu is calibrated to your study style',
    'Tuteur Kudu est calibré sur votre style d’étude',
  );
  if (riasec?.riasecCode && mi) {
    headline = pick(
      `Perfil activo: ${mi.topDimensions[0]?.label ?? 'Multimodal'} · Interesses ${riasec.riasecCode}`,
      `Active profile: ${mi.topDimensions[0]?.label ?? 'Multimodal'} · Interests ${riasec.riasecCode}`,
      `Profil actif : ${mi.topDimensions[0]?.label ?? 'Multimodal'} · Intérêts ${riasec.riasecCode}`,
    );
  } else if (mi && mi.topDimensions[0]) {
    headline = pick(
      `Calibrado com destaque para ${mi.topDimensions[0].label}`,
      `Calibrated with focus on ${mi.topDimensions[0].label}`,
      `Calibré avec un accent sur ${mi.topDimensions[0].label}`,
    );
  } else if (riasec?.riasecCode) {
    headline = pick(
      `Calibrado com interesses exploratórios ${riasec.riasecCode}`,
      `Calibrated with exploratory interests ${riasec.riasecCode}`,
      `Calibré avec les intérêts exploratoires ${riasec.riasecCode}`,
    );
  } else if (formatLabels[0]) {
    headline = pick(
      `Calibrado para aprender com ${formatLabels[0]}`,
      `Calibrated to learn with ${formatLabels[0]}`,
      `Calibré pour apprendre avec ${formatLabels[0]}`,
    );
  }

  const summary =
    user.profileType === 'general_education'
      ? pick(
          'As tuas explicações no Estúdio e no Kudu Voice adaptam-se ao teu ano escolar com clareza, exemplos práticos e protecção reforçada.',
          'Your explanations in Studio and Kudu Voice adapt to your school grade with clarity, practical examples, and enhanced minor protection.',
          'Vos explications dans le Studio et Kudu Voice s’adaptent à votre niveau scolaire avec clarté, exemples pratiques et protection renforcée.',
        )
      : user.profileType === 'professional'
        ? pick(
            'O Tutor Kudu foca-se em síntese executiva, aplicabilidade prática e decisões com rigor sobre os teus documentos.',
            'Tutor Kudu focuses on executive synthesis, practical applicability, and rigorous decision support from your documents.',
            'Tuteur Kudu privilégie la synthèse exécutive, l’applicabilité concrète et l’aide à la décision sur vos documents.',
          )
        : user.profileType === 'autodidact'
          ? pick(
              'O teu espaço privilegia exploração livre, ligações transversais e progressão ao teu próprio ritmo.',
              'Your workspace prioritizes open exploration, cross-domain links, and self-paced mastery.',
              'Votre espace privilégie l’exploration libre, les liens transversaux et la progression à votre rythme.',
            )
          : pick(
              'O Tutor Kudu combina rigor académico, citações verificadas das tuas fontes e explicações ajustadas ao teu estilo.',
              'Tutor Kudu combines academic rigor, verified source citations, and explanations tuned to your style.',
              'Tuteur Kudu associe rigueur académique, citations vérifiées de vos sources et explications adaptées à votre style.',
            );

  return {
    headline,
    summary,
    tutorCalibrationBullets: bullets.slice(0, 4),
    exploratoryNote: pick(
      'Este perfil é evolutivo e exploratório — nunca limita as tuas opções e pode ser editado ou limpo a qualquer momento nas Definições.',
      'This profile is evolving and exploratory — it never limits your options and can be edited or cleared anytime in Settings.',
      'Ce profil est évolutif et exploratoire — il ne limite jamais vos choix et peut être modifié ou effacé à tout moment dans les Paramètres.',
    ),
    completionScore: Math.min(100, completionScore),
    pendingExplorations,
  };
}

export function getKuiProfileForUser(
  user: UserProfile,
  localeOverride?: string,
): UserIntelligenceProfile {
  const effectiveLocale = localeOverride ?? user.preferences?.locale;
  const consent = ensureKuiConsent(user);
  const declaredPreferences = ensureKuiDeclaredPreferences(user);
  const rawMi =
    foundationStore.kuiAssessmentRepo.findLatestByUserAndKind(
      user.id,
      'multiple_intelligences',
    ) ?? null;
  const rawRiasec =
    foundationStore.kuiAssessmentRepo.findLatestByUserAndKind(user.id, 'riasec') ?? null;

  const mi = localizeKuiAssessmentRecord(rawMi, effectiveLocale);
  const riasec = localizeKuiAssessmentRecord(rawRiasec, effectiveLocale);

  const events = foundationStore.kuiEventRepo.listByUser(user.id);
  const observedRaw = computeObservedSummary(events);
  const observed = {
    ...observedRaw,
    topUsedFormats: observedRaw.topUsedFormats.map((item) => ({
      ...item,
      label: getFormatLabel(item.format, effectiveLocale),
    })),
  };

  const inferred = foundationStore.kuiInferenceRepo.listByUser(user.id);
  const activeInferences = inferred.filter((i) => i.status !== 'dismissed');
  const validated = defaultPhase3LearningHook.getValidatedMastery(user.id);
  const voiceUsage = foundationStore.voiceSessionRepo.getUsageSummaryByOwner(user.id);

  const immediateInsight = buildImmediateInsight({
    user,
    declared: declaredPreferences,
    mi,
    riasec,
    activeInferencesCount: consent.behavioralPersonalization ? activeInferences.length : 0,
    locale: effectiveLocale,
  });

  const readiness = buildFuturePhaseReadiness({
    user,
    declared: declaredPreferences,
    inferred,
    riasec,
    voiceSessionsCount: voiceUsage.sessionsCount,
  });

  if (riasec) {
    const localizedTracks: string[] = [];
    for (const dim of riasec.topDimensions.slice(0, 2)) {
      for (const track of getRiasecCareerTracks(dim.key as RiasecKey, effectiveLocale)) {
        if (!localizedTracks.includes(track)) localizedTracks.push(track);
      }
    }
    readiness.phase5CareerAndVoice.bridge.suggestedCareerTracks = localizedTracks.slice(0, 3);
  }

  return {
    userId: user.id,
    schemaVersion: 'kui-v1',
    declared: {
      preferences: declaredPreferences,
      multipleIntelligences: mi,
      riasec,
    },
    observed,
    inferred,
    validated,
    consent,
    immediateInsight,
    silentTutorAdaptationActive:
      consent.behavioralPersonalization && activeInferences.length > 0,
    recentAuditLog: foundationStore.kuiAuditRepo.listByUser(user.id, 15),
    futurePhaseReadiness: readiness,
    updatedAt: new Date().toISOString(),
  };
}

export function getKuiOverviewForUser(
  user: UserProfile,
  localeOverride?: string,
): KuiOverviewResponse {
  const effectiveLocale = localeOverride ?? user.preferences?.locale;
  return {
    profile: getKuiProfileForUser(user, effectiveLocale),
    catalog: {
      learningFormats: getKuiLearningFormatsCatalog(effectiveLocale),
      assessments: getKuiAssessmentsCatalog(effectiveLocale),
    },
  };
}

export function updateDeclaredPreferencesForUser(
  user: UserProfile,
  patch: {
    preferredFormats?: KuiLearningFormatPreference[];
    preferredDepth?: KuiPreferredDepth;
    preferredPace?: KuiPreferredPace;
    motivationFocus?: string;
    origin?: 'onboarding' | 'settings';
  },
  localeOverride?: string,
): KuiOverviewResponse {
  const effectiveLocale = localeOverride ?? user.preferences?.locale;
  const current = ensureKuiDeclaredPreferences(user);
  const nextFormats =
    patch.preferredFormats && patch.preferredFormats.length > 0
      ? Array.from(new Set(patch.preferredFormats)).slice(0, 5)
      : current.preferredFormats;

  const updated: KuiDeclaredPreferences = {
    preferredFormats: nextFormats,
    preferredDepth: patch.preferredDepth ?? current.preferredDepth,
    preferredPace: patch.preferredPace ?? current.preferredPace,
    motivationFocus:
      patch.motivationFocus !== undefined ? patch.motivationFocus.trim() : current.motivationFocus,
    epistemicState: 'declared',
    origin: patch.origin ?? 'settings',
    updatedAt: new Date().toISOString(),
  };

  foundationStore.kuiPrefsRepo.save({ userId: user.id, ...updated });
  appendAudit({
    userId: user.id,
    action: 'preferences_updated',
    actor: 'user',
    affectedLayer: 'declared',
    summary: `Preferences updated (${updated.preferredFormats
      .slice(0, 3)
      .map((f) => getFormatLabel(f, effectiveLocale))
      .join(', ')}).`,
  });

  const consent = ensureKuiConsent(user);
  if (consent.behavioralPersonalization) {
    recomputeBehavioralInferences(user, updated);
  }

  return getKuiOverviewForUser(user, effectiveLocale);
}

export function submitAssessmentForUser(
  user: UserProfile,
  input: {
    kind: KuiAssessmentKind;
    answers: Record<string, number>;
  },
  localeOverride?: string,
): KuiOverviewResponse {
  const effectiveLocale = localeOverride ?? user.preferences?.locale;
  const definition = getKuiAssessmentsCatalog(effectiveLocale)[input.kind];
  const scored = scoreKuiAssessment(input.kind, input.answers, effectiveLocale);
  const record: KuiAssessmentRecord = {
    id: `kui_asm_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    userId: user.id,
    kind: input.kind,
    assessmentVersion: definition.version,
    answers: input.answers,
    scores: scored.scores,
    topDimensions: scored.topDimensions,
    riasecCode: scored.riasecCode,
    summaryInsight: scored.summaryInsight,
    epistemicState: 'declared',
    completedAt: new Date().toISOString(),
  };

  foundationStore.kuiAssessmentRepo.save(record);
  appendAudit({
    userId: user.id,
    action: 'assessment_completed',
    actor: 'user',
    affectedLayer: 'declared',
    summary:
      input.kind === 'riasec'
        ? `RIASEC (${definition.version}) — ${record.riasecCode}.`
        : `MI (${definition.version}) — ${record.topDimensions
            .slice(0, 2)
            .map((d) => d.label)
            .join(', ')}.`,
  });

  return getKuiOverviewForUser(user, effectiveLocale);
}

function recomputeBehavioralInferences(
  user: UserProfile,
  declaredOverride?: KuiDeclaredPreferences,
): void {
  const declared = declaredOverride ?? ensureKuiDeclaredPreferences(user);
  const events = foundationStore.kuiEventRepo.listByUser(user.id);
  const observed = computeObservedSummary(events);
  const existing = foundationStore.kuiInferenceRepo.listByUser(user.id);

  const { updated, newlyCreated } = evaluateBehavioralHypotheses({
    userId: user.id,
    declared,
    observed,
    existingInferences: existing,
  });

  for (const item of updated) {
    foundationStore.kuiInferenceRepo.save(item);
  }
  for (const created of newlyCreated) {
    appendAudit({
      userId: user.id,
      action: 'inference_generated',
      actor: 'system',
      affectedLayer: 'inferred',
      summary: `Multi-signal hypothesis (${created.signalCount}): ${created.title}.`,
    });
  }
}

export function recordBehavioralEventForUser(
  user: UserProfile,
  input: {
    eventType: KuiBehavioralEventType;
    module: KuiModuleName;
    activityId?: string;
    contextId?: string;
    sessionId?: string;
    properties?: Record<string, string | number | boolean>;
    source: 'frontend' | 'backend';
  },
): { recorded: boolean; event?: KuiBehavioralEvent } {
  const consent = ensureKuiConsent(user);
  if (!consent.behavioralPersonalization) {
    return { recorded: false };
  }

  ensureKuiDeclaredPreferences(user);

  const event: KuiBehavioralEvent = {
    eventId: `kui_evt_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
    userId: user.id,
    eventType: input.eventType,
    timestamp: new Date().toISOString(),
    module: input.module,
    activityId: input.activityId,
    contextId: input.contextId,
    sessionId: input.sessionId,
    properties: input.properties ?? {},
    source: input.source,
    consentContext: {
      behavioralPersonalization: consent.behavioralPersonalization,
      minorEnhancedProtection: consent.minorEnhancedProtection,
    },
    schemaVersion: 'kui-event-v1',
  };

  foundationStore.kuiEventRepo.append(event);
  recomputeBehavioralInferences(user);
  return { recorded: true, event };
}

export function updateKuiConsentForUser(
  user: UserProfile,
  patch: {
    behavioralPersonalization?: boolean;
    exploratoryAssessmentsConsent?: boolean;
  },
  localeOverride?: string,
): KuiOverviewResponse {
  const current = ensureKuiConsent(user);
  const updated: KuiConsentRecord = {
    ...current,
    behavioralPersonalization:
      patch.behavioralPersonalization !== undefined
        ? patch.behavioralPersonalization
        : current.behavioralPersonalization,
    exploratoryAssessmentsConsent:
      patch.exploratoryAssessmentsConsent !== undefined
        ? patch.exploratoryAssessmentsConsent
        : current.exploratoryAssessmentsConsent,
    minorEnhancedProtection: Boolean(user.safetyProfile?.minorSafeMode)
      ? true
      : current.minorEnhancedProtection,
    updatedAt: new Date().toISOString(),
  };

  foundationStore.kuiConsentRepo.save(updated);
  appendAudit({
    userId: user.id,
    action: 'consent_updated',
    actor: 'user',
    affectedLayer: 'consent',
    summary: updated.behavioralPersonalization
      ? 'Silent behavioral adaptation enabled.'
      : 'Silent behavioral adaptation paused (opt-out active).',
  });

  return getKuiOverviewForUser(user, localeOverride);
}

export function reviewKuiInferenceForUser(
  user: UserProfile,
  inferenceId: string,
  decision: 'accepted' | 'dismissed',
  localeOverride?: string,
): KuiOverviewResponse | null {
  const existing = foundationStore.kuiInferenceRepo.findById(inferenceId);
  if (!existing || existing.userId !== user.id) return null;

  const updated: KuiInferredHypothesis = {
    ...existing,
    status: decision,
    updatedAt: new Date().toISOString(),
  };
  foundationStore.kuiInferenceRepo.save(updated);
  appendAudit({
    userId: user.id,
    action: 'inference_reviewed',
    actor: 'user',
    affectedLayer: 'inferred',
    summary: `${decision}: "${existing.title}".`,
  });

  return getKuiOverviewForUser(user, localeOverride);
}

export function clearKuiBehavioralDataForUser(
  user: UserProfile,
  localeOverride?: string,
): {
  removedEvents: number;
  removedInferences: number;
  overview: KuiOverviewResponse;
} {
  const removedEvents = foundationStore.kuiEventRepo.clearByUser(user.id);
  const removedInferences = foundationStore.kuiInferenceRepo.clearByUser(user.id);

  appendAudit({
    userId: user.id,
    action: 'behavioral_data_cleared',
    actor: 'user',
    affectedLayer: 'observed',
    summary: `Cleared ${removedEvents} signals and ${removedInferences} inferred hypotheses.`,
  });

  return {
    removedEvents,
    removedInferences,
    overview: getKuiOverviewForUser(user, localeOverride),
  };
}

/**
 * Silent Tutor Kudu Adaptation Directive (injected into both Tutor Kudu text AND Kudu Voice).
 * Uses declared preferences + optional exploratory assessments + (only when consented)
 * active multi-signal behavioral hypotheses, without ever nagging or exposing raw telemetry.
 */
export function buildSilentKuiTutorDirective(user: UserProfile): string {
  const effectiveLocale = user.preferences?.locale;
  const consent = ensureKuiConsent(user);
  const declared = ensureKuiDeclaredPreferences(user);
  const mi = localizeKuiAssessmentRecord(
    foundationStore.kuiAssessmentRepo.findLatestByUserAndKind(
      user.id,
      'multiple_intelligences',
    ) ?? null,
    effectiveLocale,
  );
  const riasec = localizeKuiAssessmentRecord(
    foundationStore.kuiAssessmentRepo.findLatestByUserAndKind(user.id, 'riasec') ?? null,
    effectiveLocale,
  );

  const lines: string[] = [];
  const formatLabels = declared.preferredFormats
    .map((f) => getFormatLabel(f, effectiveLocale))
    .join(', ');
  lines.push(
    `[KUI DECLARED] Preferred formats: ${formatLabels}. Depth: ${declared.preferredDepth}. Pace: ${declared.preferredPace}.`,
  );

  if (mi && mi.topDimensions.length > 0) {
    lines.push(
      `[KUI EXPLORATORY · MULTIPLE INTELLIGENCES] Highlighted affinities (non-deterministic): ${mi.topDimensions
        .slice(0, 2)
        .map((d) => d.label)
        .join(', ')}. Use these cues only to enrich analogies and pedagogical variety.`,
    );
  }

  if (riasec?.riasecCode) {
    lines.push(
      `[KUI EXPLORATORY · RIASEC INTERESTS] Exploratory code ${riasec.riasecCode} (${riasec.topDimensions
        .slice(0, 2)
        .map((d) => d.label)
        .join(', ')}). When creating illustrative examples, you may subtly connect them to these contexts.`,
    );
  }

  if (consent.behavioralPersonalization) {
    const activeInferences = foundationStore.kuiInferenceRepo
      .listByUser(user.id)
      .filter((i) => i.status !== 'dismissed');
    if (activeInferences.length > 0) {
      lines.push(
        `[KUI SILENT ADAPTATION · MULTI-SIGNAL] Adapt teaching style pedagogically WITHOUT mentioning telemetry: ${activeInferences
          .map((i) => i.tutorAdaptationHint)
          .join(' ')}`,
      );
    }
  }

  if (consent.minorEnhancedProtection) {
    lines.push(
      '[KUI ENHANCED MINOR PROTECTION] Keep language strictly educational, safe, encouraging, and free of fixed psychological or vocational labeling.',
    );
  }

  return lines.join('\n');
}
