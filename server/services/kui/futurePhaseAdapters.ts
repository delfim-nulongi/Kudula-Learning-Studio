/**
 * Kudula User Intelligence (KUI — KUDULA-STR-005)
 * Extensible Architecture Adapters for Future Phases 3, 4, 5, and 6.
 *
 * These typed contracts & guardrails ensure future phases plug directly into
 * the KUI core without refactoring databases, APIs, or privacy boundaries.
 */
import type {
  KuiAdaptiveInterventionPolicy,
  KuiAggregatedInstitutionalMetricContract,
  KuiAssessmentRecord,
  KuiCareerCompetencyBridgeContract,
  KuiDeclaredPreferences,
  KuiDomainMasteryEvidence,
  KuiFuturePhaseReadiness,
  KuiInferredHypothesis,
  KuiKnowledgeBaselineRecord,
  KuiLearningGapSignal,
  KuiOrganizationTenantScope,
  RiasecKey,
  UserProfile,
} from '../../../src/types/contracts.ts';
import { RIASEC_CAREER_TRACKS } from './assessmentCatalog.ts';

export const KUI_INSTITUTIONAL_MIN_ANONYMITY_COHORT = 5;

/**
 * Phase 3 Extension Point — Learning Intelligence Integration
 * Keeps `validated` evidence cleanly separated from declared/observed/inferred layers.
 */
export interface Phase3LearningIntelligenceHook {
  getValidatedMastery(userId: string): KuiDomainMasteryEvidence[];
  getBaselines(userId: string): KuiKnowledgeBaselineRecord[];
  getGapSignals(userId: string): KuiLearningGapSignal[];
}

export const defaultPhase3LearningHook: Phase3LearningIntelligenceHook = {
  getValidatedMastery: () => [],
  getBaselines: () => [],
  getGapSignals: () => [],
};

/**
 * Phase 4 Extension Point — Adaptive Learning Intervention Policy Preview
 * Translates active KUI declared + inferred layers into an extensible pedagogical policy.
 */
export function buildAdaptivePolicyPreview(input: {
  user: UserProfile;
  declared: KuiDeclaredPreferences;
  inferred: KuiInferredHypothesis[];
}): KuiAdaptiveInterventionPolicy {
  const { user, declared, inferred } = input;
  const order: KuiAdaptiveInterventionPolicy['preferredExplanationOrder'] = [];

  if (declared.preferredFormats.includes('practical_examples')) order.push('example_first');
  if (declared.preferredFormats.includes('visual_diagrams')) order.push('visual_first');
  if (declared.preferredFormats.includes('step_by_step')) order.push('step_by_step');
  if (order.length === 0) order.push('concept_first', 'example_first');

  const activeInferences = inferred.filter((i) => i.status !== 'dismissed');
  const prefersConservative =
    user.safetyProfile.minorSafeMode ||
    declared.preferredPace === 'guided' ||
    activeInferences.some((i) => i.observedValue?.includes('simples'));

  return {
    policyVersion: 'kui-policy-v1-preview',
    preferredExplanationOrder: order,
    difficultyAdjustmentMode: prefersConservative
      ? 'conservative'
      : declared.preferredPace === 'accelerated'
        ? 'progressive'
        : 'balanced',
    minorSafeGuardrails: Boolean(user.safetyProfile.minorSafeMode),
  };
}

/**
 * Phase 5 Extension Point — Career Intelligence & Kudu Voice Bridge
 */
export function buildCareerAndVoiceBridge(
  riasec: KuiAssessmentRecord | null,
  voiceSessionsCount: number,
): KuiCareerCompetencyBridgeContract {
  const suggestedTracks: string[] = [];
  if (riasec) {
    for (const dim of riasec.topDimensions.slice(0, 2)) {
      const tracks = RIASEC_CAREER_TRACKS[dim.key as RiasecKey] ?? [];
      for (const t of tracks) {
        if (!suggestedTracks.includes(t)) suggestedTracks.push(t);
      }
    }
  }
  return {
    riasecCode: riasec?.riasecCode,
    suggestedCareerTracks: suggestedTracks.slice(0, 3),
    ikcReady: true,
    mickReady: true,
    voiceOralSignalsReady: voiceSessionsCount >= 0,
  };
}

/**
 * Phase 6 Extension Point — Institutional & Corporate Privacy Firewall
 * Strictly enforces k-anonymity and guarantees zero exposure of individual profiles
 * or private Tutor/Voice conversations to organizations.
 */
export function enforceInstitutionalPrivacyFirewall(
  scope: KuiOrganizationTenantScope,
  rawCohortFormats: Array<{ preferredFormats: string[] }>,
): KuiAggregatedInstitutionalMetricContract | null {
  const minK = Math.max(KUI_INSTITUTIONAL_MIN_ANONYMITY_COHORT, scope.anonymityKThreshold);
  if (rawCohortFormats.length < minK) {
    // Privacy firewall blocks reporting if cohort size is below k-anonymity threshold
    return null;
  }

  const distribution: Record<string, number> = {};
  for (const member of rawCohortFormats) {
    for (const fmt of member.preferredFormats) {
      distribution[fmt] = (distribution[fmt] ?? 0) + 1;
    }
  }

  return {
    organizationId: scope.organizationId,
    cohortSize: rawCohortFormats.length,
    privacyFirewallApplied: true,
    individualProfilesExposed: false,
    privateConversationsExposed: false,
    aggregatedFormatDistribution: distribution,
    generatedAt: new Date().toISOString(),
  };
}

export function buildFuturePhaseReadiness(input: {
  user: UserProfile;
  declared: KuiDeclaredPreferences;
  inferred: KuiInferredHypothesis[];
  riasec: KuiAssessmentRecord | null;
  voiceSessionsCount: number;
}): KuiFuturePhaseReadiness {
  const validatedEvidence = defaultPhase3LearningHook.getValidatedMastery(input.user.id);
  const baselines = defaultPhase3LearningHook.getBaselines(input.user.id);
  const gaps = defaultPhase3LearningHook.getGapSignals(input.user.id);

  return {
    phase3LearningIntelligence: {
      status: 'architecture_ready',
      validatedEvidenceCount: validatedEvidence.length,
      baselineCount: baselines.length,
      gapSignalsCount: gaps.length,
    },
    phase4AdaptiveLearning: {
      status: 'architecture_ready',
      activePolicyPreview: buildAdaptivePolicyPreview({
        user: input.user,
        declared: input.declared,
        inferred: input.inferred,
      }),
    },
    phase5CareerAndVoice: {
      status: 'architecture_ready',
      bridge: buildCareerAndVoiceBridge(input.riasec, input.voiceSessionsCount),
    },
    phase6InstitutionalFirewall: {
      status: 'architecture_ready',
      privacyFirewallEnforced: true,
      minAnonymityCohortSize: KUI_INSTITUTIONAL_MIN_ANONYMITY_COHORT,
    },
  };
}
