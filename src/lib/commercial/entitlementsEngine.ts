/**
 * Kudula Centralized Entitlements Engine
 *
 * Evaluates plan limits against real usage records in one place so commercial rules
 * are never duplicated across UI components.
 *
 * PRE-BILLING POLICY:
 * - Enforcement defaults to 'advisory_only' so the first 10-20 early users are never
 *   blocked from testing core learning flows while backend metering and billing are
 *   being built.
 * - Features whose backend metering is not yet connected explicitly evaluate as
 *   'pending_metering' with currentUsage = null (never fabricated numbers).
 * - Authoritative enforcement MUST be performed server-side in a future phase.
 */
import { FEATURE_DISPLAY_ORDER } from './planCatalog';
import type {
  CommercialFeatureCode,
  EnforcementMode,
  EntitlementAccessState,
  EntitlementAvailability,
  EntitlementEvaluation,
  Plan,
  UsageRecord,
} from './types';

export const DEFAULT_PREBILLING_ENFORCEMENT: EnforcementMode = 'advisory_only';

const APPROACHING_LIMIT_RATIO = 0.8;

export function evaluateFeatureEntitlement(params: {
  plan: Plan;
  featureCode: CommercialFeatureCode;
  usageRecord: UsageRecord;
  enforcementMode?: EnforcementMode;
}): EntitlementEvaluation {
  const {
    plan,
    featureCode,
    usageRecord,
    enforcementMode = DEFAULT_PREBILLING_ENFORCEMENT,
  } = params;

  const limit = plan.limits[featureCode];

  if (usageRecord.meteringStatus !== 'live_measured' || usageRecord.quantity === null) {
    return {
      planCode: plan.code,
      planName: plan.name,
      featureCode,
      limit,
      currentUsage: null,
      remaining: null,
      usagePercent: null,
      meteringStatus: 'pending_backend',
      enforcementMode,
      availability: 'pending_metering',
      accessState: 'allowed',
      sourceNote: usageRecord.sourceNote,
    };
  }

  const currentUsage = Math.max(0, usageRecord.quantity);
  const remaining = Math.max(0, limit - currentUsage);
  const rawPercent = limit > 0 ? (currentUsage / limit) * 100 : 100;
  const usagePercent = Math.min(100, Math.round(rawPercent));

  let availability: EntitlementAvailability = 'available';
  if (currentUsage >= limit) {
    availability = 'limit_reached';
  } else if (limit > 0 && currentUsage / limit >= APPROACHING_LIMIT_RATIO) {
    availability = 'approaching_limit';
  }

  let accessState: EntitlementAccessState = 'allowed';
  if (availability === 'limit_reached') {
    accessState = enforcementMode === 'enforced' ? 'blocked' : 'advisory_limit_reached';
  }

  return {
    planCode: plan.code,
    planName: plan.name,
    featureCode,
    limit,
    currentUsage,
    remaining,
    usagePercent,
    meteringStatus: 'live_measured',
    enforcementMode,
    availability,
    accessState,
    sourceNote: usageRecord.sourceNote,
  };
}

export function evaluateAllEntitlements(params: {
  plan: Plan;
  usageByFeature: Record<CommercialFeatureCode, UsageRecord>;
  enforcementMode?: EnforcementMode;
}): Record<CommercialFeatureCode, EntitlementEvaluation> {
  const result = {} as Record<CommercialFeatureCode, EntitlementEvaluation>;
  for (const featureCode of FEATURE_DISPLAY_ORDER) {
    result[featureCode] = evaluateFeatureEntitlement({
      plan: params.plan,
      featureCode,
      usageRecord: params.usageByFeature[featureCode],
      enforcementMode: params.enforcementMode,
    });
  }
  return result;
}
