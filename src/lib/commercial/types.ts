/**
 * Kudula Commercial Foundation — Domain Types & Backend-Ready Contracts
 *
 * Pre-Billing MVP architecture separating:
 * 1. Plan Catalog (configurable commercial definitions)
 * 2. Subscription Management (lifecycle states prepared for future billing)
 * 3. Entitlements (centralized permission evaluation)
 * 4. Usage Metering (honest separation between live measured counters and pending backend metering)
 * 5. Credit Management (AI credit wallet & future operation weighting structure)
 * 6. Billing & Payments (placeholder boundary for future gateway integration)
 *
 * SECURITY NOTICE:
 * Client-side entitlement checks exist strictly for UI visibility and user experience.
 * Authoritative authorization, quota enforcement, subscription activation, and credit
 * debits MUST be enforced server-side when the commercial backend is connected.
 */
import type { AppLocale } from '@/src/types/contracts';

export type PlanCode = 'free' | 'exam_pass_7d' | 'essential' | 'pro' | 'premium';

export type CurrencyCode = 'AOA';

export type SubscriptionStatus =
  | 'free'
  | 'pending'
  | 'pending_verification'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'cancel_scheduled'
  | 'canceled'
  | 'expired';

export type CommercialFeatureCode =
  | 'active_documents'
  | 'ai_credits_monthly'
  | 'courses_monthly'
  | 'quizzes_exercises_monthly'
  | 'deep_analyses_monthly'
  | 'career_explorations_monthly'
  | 'storage_mb'
  | 'history_days';

export type CreditOperationCode =
  | 'tutor_question'
  | 'deep_explanation'
  | 'document_summary'
  | 'deep_analysis'
  | 'source_comparison'
  | 'quiz_generation'
  | 'course_generation'
  | 'other_ai_operation';

export type MeteringStatus = 'live_measured' | 'pending_backend';

export type EnforcementMode = 'advisory_only' | 'enforced';

export type EntitlementAvailability =
  | 'available'
  | 'approaching_limit'
  | 'limit_reached'
  | 'pending_metering';

export type EntitlementAccessState =
  | 'allowed'
  | 'advisory_limit_reached'
  | 'blocked';

export type SubscriptionSubTab = 'my-plan' | 'plans' | 'usage' | 'payments';

export interface LocalizedCopy {
  pt: string;
  ptPT?: string;
  en: string;
  fr: string;
}

export interface PlanLimits {
  active_documents: number;
  ai_credits_monthly: number;
  courses_monthly: number;
  quizzes_exercises_monthly: number;
  deep_analyses_monthly: number;
  career_explorations_monthly: number;
  storage_mb: number;
  history_days: number;
}

/** Conceptual Plan entity prepared for Admin Console & backend persistence */
export interface Plan {
  id: string;
  code: PlanCode;
  name: string;
  audience: LocalizedCopy;
  description: LocalizedCopy;
  monthlyPrice: number;
  currency: CurrencyCode;
  currencySymbol: string;
  recommended: boolean;
  availableNow: boolean;
  limits: PlanLimits;
  features: LocalizedCopy[];
  active: boolean;
  version: string;
}

/** Conceptual Subscription entity prepared for future backend & payment gateways */
export interface Subscription {
  id: string;
  userId: string;
  planId: string;
  planCode: PlanCode;
  status: SubscriptionStatus;
  source: 'local_prebilling' | 'backend_authoritative';
  startedAt: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Conceptual Entitlement entity mapping a Plan to a feature limit */
export interface Entitlement {
  id: string;
  planId: string;
  featureCode: CommercialFeatureCode;
  limit: number;
  enabled: boolean;
}

/** Conceptual UsageRecord entity */
export interface UsageRecord {
  id: string;
  userId: string;
  featureCode: CommercialFeatureCode;
  quantity: number | null;
  period: string; // YYYY-MM or 'active_total'
  meteringStatus: MeteringStatus;
  sourceNote: LocalizedCopy;
  createdAt: string;
}

/** Conceptual CreditWallet entity */
export interface CreditWallet {
  id: string;
  userId: string;
  balance: number | null;
  used: number | null;
  monthlyAllowance: number;
  periodStart: string;
  periodEnd: string;
  rolloverEnabled: boolean;
  meteringStatus: MeteringStatus;
}

/** Conceptual CreditTransaction entity */
export interface CreditTransaction {
  id: string;
  userId: string;
  operation: CreditOperationCode;
  amount: number;
  status: 'pending' | 'committed' | 'reverted' | 'failed';
  createdAt: string;
}

export interface CreditOperationDescriptor {
  code: CreditOperationCode;
  label: LocalizedCopy;
  description: LocalizedCopy;
  /** Explicitly null until final commercial weighting is defined on the backend */
  creditWeight: number | null;
  status: 'pending_configuration' | 'configured';
}

export interface EntitlementEvaluation {
  planCode: PlanCode;
  planName: string;
  featureCode: CommercialFeatureCode;
  limit: number;
  currentUsage: number | null;
  remaining: number | null;
  usagePercent: number | null;
  meteringStatus: MeteringStatus;
  enforcementMode: EnforcementMode;
  availability: EntitlementAvailability;
  accessState: EntitlementAccessState;
  sourceNote: LocalizedCopy;
}

export interface PaymentHistoryRecord {
  id: string;
  date: string;
  planName: string;
  amount: number;
  currencySymbol: string;
  status: 'paid' | 'pending' | 'failed' | 'refunded';
}

export interface CommercialSnapshot {
  subscription: Subscription;
  plan: Plan;
  creditWallet: CreditWallet;
  creditTransactions: CreditTransaction[];
  usageByFeature: Record<CommercialFeatureCode, UsageRecord>;
  paymentHistory: PaymentHistoryRecord[];
  billingReady: boolean;
}

export interface MeasuredUserInputs {
  userId: string;
  userCreatedAt: string;
  activeDocumentsCount: number;
  totalStorageBytes: number;
  coursesThisMonth: number | null;
  exercisesThisMonth: number | null;
}

/**
 * Clean service boundary enabling seamless replacement of the local pre-billing
 * implementation with real backend REST APIs without rewriting UI components.
 */
export interface CommercialDataSource {
  readonly mode: 'local_prebilling' | 'backend_api';
  listPlans(): Plan[];
  getPlanByCode(code: PlanCode): Plan;
  getPlanEntitlements(planCode: PlanCode): Entitlement[];
  getUserSnapshot(inputs: MeasuredUserInputs): CommercialSnapshot;
  ensureFreeSubscription(userId: string, userCreatedAt: string): Subscription;
  formatPrice(amount: number, locale: AppLocale): string;
}
