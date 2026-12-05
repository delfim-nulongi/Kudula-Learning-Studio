import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { kudulaApi } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type {
  BillingStatusSnapshot,
  PaidMonetizationPlanId,
} from '@/src/types/contracts';
import { commercialService } from './commercialService';
import { evaluateAllEntitlements } from './entitlementsEngine';
import {
  DEFAULT_INITIAL_PLAN_CODE,
  EXAM_PASS_7D_PLAN,
  getPlanByCodeFromCatalog,
} from './planCatalog';
import type {
  CommercialFeatureCode,
  CommercialSnapshot,
  CreditWallet,
  EntitlementEvaluation,
  PaymentHistoryRecord,
  Plan,
  Subscription,
  SubscriptionStatus,
  SubscriptionSubTab,
} from './types';

interface CommercialContextValue {
  plans: Plan[];
  examPassPlan: Plan;
  currentPlan: Plan;
  subscription: Subscription | null;
  billingStatus: BillingStatusSnapshot | null;
  loadingBilling: boolean;
  creditWallet: CreditWallet | null;
  snapshot: CommercialSnapshot | null;
  entitlements: Record<CommercialFeatureCode, EntitlementEvaluation> | null;
  loadingUsage: boolean;
  isAdmin: boolean;
  checkoutModalOpen: boolean;
  checkoutInitialPlanId: PaidMonetizationPlanId | null;
  checkoutTriggerReason: string | null;
  openCheckoutModal: (opts?: { planId?: PaidMonetizationPlanId; reason?: string }) => void;
  closeCheckoutModal: () => void;
  applyBillingSnapshot: (billing: BillingStatusSnapshot) => void;
  refreshBillingStatus: () => Promise<void>;
  getEntitlement: (featureCode: CommercialFeatureCode) => EntitlementEvaluation | null;
  refreshUsage: () => Promise<void>;
  activateFreePlan: () => void;
  openSubscriptionArea: (subTab?: SubscriptionSubTab) => void;
}

const CommercialContext = createContext<CommercialContextValue | null>(null);

function isInCurrentUtcMonth(isoDate: string): boolean {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const now = new Date();
  return (
    parsed.getUTCFullYear() === now.getUTCFullYear() &&
    parsed.getUTCMonth() === now.getUTCMonth()
  );
}

export function CommercialProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, documents, openSettingsAtSection } = useApp();

  const [coursesThisMonth, setCoursesThisMonth] = useState<number | null>(null);
  const [exercisesThisMonth, setExercisesThisMonth] = useState<number | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [billingStatus, setBillingStatus] = useState<BillingStatusSnapshot | null>(null);
  const [loadingBilling, setLoadingBilling] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  // Global Plans & Multicaixa Express 2-Step Checkout Modal state
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutInitialPlanId, setCheckoutInitialPlanId] =
    useState<PaidMonetizationPlanId | null>(null);
  const [checkoutTriggerReason, setCheckoutTriggerReason] = useState<string | null>(null);

  const plans = useMemo(() => commercialService.listPlans(), []);

  const refreshBillingStatus = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setBillingStatus(null);
      return;
    }
    setLoadingBilling(true);
    try {
      const res = await kudulaApi.getBillingStatus();
      setBillingStatus(res.data);
    } catch {
      // Keep previous status gracefully if offline
    } finally {
      setLoadingBilling(false);
    }
  }, [isAuthenticated, user]);

  const refreshUsage = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setCoursesThisMonth(null);
      setExercisesThisMonth(null);
      return;
    }

    setLoadingUsage(true);
    try {
      const [coursesRes, exercisesRes] = await Promise.allSettled([
        kudulaApi.listCourses(),
        kudulaApi.listExercises(),
      ]);

      if (coursesRes.status === 'fulfilled') {
        const monthlyCount = coursesRes.value.data.filter((c) =>
          isInCurrentUtcMonth(c.createdAt),
        ).length;
        setCoursesThisMonth(monthlyCount);
      }

      if (exercisesRes.status === 'fulfilled') {
        const monthlyCount = exercisesRes.value.data.filter((ex) =>
          isInCurrentUtcMonth(ex.createdAt),
        ).length;
        setExercisesThisMonth(monthlyCount);
      }
    } finally {
      setLoadingUsage(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setCoursesThisMonth(null);
      setExercisesThisMonth(null);
      setBillingStatus(null);
      return;
    }
    void refreshUsage();
    void refreshBillingStatus();
  }, [isAuthenticated, user?.id, refreshUsage, refreshBillingStatus]);

  const activeDocumentsCount = useMemo(
    () => documents.filter((d) => d.status !== 'failed').length,
    [documents],
  );

  const totalStorageBytes = useMemo(
    () => documents.reduce((acc, doc) => acc + (doc.sizeBytes || 0), 0),
    [documents],
  );

  const snapshot = useMemo<CommercialSnapshot | null>(() => {
    if (!isAuthenticated || !user) return null;
    void refreshTick;
    const base = commercialService.getUserSnapshot({
      userId: user.id,
      userCreatedAt: user.createdAt,
      activeDocumentsCount,
      totalStorageBytes,
      coursesThisMonth,
      exercisesThisMonth,
    });

    if (!billingStatus) return base;

    const authoritativePlan = getPlanByCodeFromCatalog(billingStatus.planCode);
    const mappedStatus: SubscriptionStatus =
      billingStatus.status === 'pending_verification'
        ? 'pending_verification'
        : billingStatus.status === 'active'
          ? 'active'
          : billingStatus.status === 'expired'
            ? 'expired'
            : 'free';

    const authoritativeSubscription: Subscription = {
      ...base.subscription,
      id: `sub_${billingStatus.planCode}_${user.id}`,
      planId: authoritativePlan.id,
      planCode: billingStatus.planCode,
      status: mappedStatus,
      source: 'backend_authoritative',
      startedAt: billingStatus.startedAt ?? base.subscription.startedAt,
      currentPeriodStart: billingStatus.startedAt,
      currentPeriodEnd: billingStatus.expiresAt,
      updatedAt: new Date().toISOString(),
    };

    const paymentHistory: PaymentHistoryRecord[] = billingStatus.paymentProofs.map((proof) => ({
      id: proof.id,
      date: proof.createdAt,
      planName: proof.planName,
      amount: proof.amountKz,
      currencySymbol: 'Kz',
      status:
        proof.status === 'approved'
          ? 'paid'
          : proof.status === 'rejected'
            ? 'failed'
            : 'pending',
    }));

    return {
      ...base,
      subscription: authoritativeSubscription,
      plan: authoritativePlan,
      paymentHistory,
      billingReady: true,
    };
  }, [
    isAuthenticated,
    user,
    activeDocumentsCount,
    totalStorageBytes,
    coursesThisMonth,
    exercisesThisMonth,
    billingStatus,
    refreshTick,
  ]);

  const currentPlan = useMemo(
    () => snapshot?.plan ?? commercialService.getPlanByCode(DEFAULT_INITIAL_PLAN_CODE),
    [snapshot],
  );

  const entitlements = useMemo(() => {
    if (!snapshot) return null;
    return evaluateAllEntitlements({
      plan: snapshot.plan,
      usageByFeature: snapshot.usageByFeature,
      enforcementMode: 'enforced',
    });
  }, [snapshot]);

  const getEntitlement = useCallback(
    (featureCode: CommercialFeatureCode): EntitlementEvaluation | null => {
      return entitlements ? entitlements[featureCode] : null;
    },
    [entitlements],
  );

  const activateFreePlan = useCallback(() => {
    if (!user) return;
    commercialService.ensureFreeSubscription(user.id, user.createdAt);
    setRefreshTick((n) => n + 1);
  }, [user]);

  const openSubscriptionArea = useCallback(
    (subTab: SubscriptionSubTab = 'my-plan') => {
      openSettingsAtSection(`subscription:${subTab}`);
    },
    [openSettingsAtSection],
  );

  const openCheckoutModal = useCallback(
    (opts?: { planId?: PaidMonetizationPlanId; reason?: string }) => {
      setCheckoutInitialPlanId(opts?.planId ?? null);
      setCheckoutTriggerReason(opts?.reason ?? null);
      setCheckoutModalOpen(true);
    },
    [],
  );

  const closeCheckoutModal = useCallback(() => {
    setCheckoutModalOpen(false);
    setCheckoutInitialPlanId(null);
    setCheckoutTriggerReason(null);
  }, []);

  const applyBillingSnapshot = useCallback((nextBilling: BillingStatusSnapshot) => {
    setBillingStatus(nextBilling);
  }, []);

  const isAdmin = Boolean(billingStatus?.isAdmin || user?.role === 'admin');

  const value = useMemo<CommercialContextValue>(
    () => ({
      plans,
      examPassPlan: EXAM_PASS_7D_PLAN,
      currentPlan,
      subscription: snapshot?.subscription ?? null,
      billingStatus,
      loadingBilling,
      creditWallet: snapshot?.creditWallet ?? null,
      snapshot,
      entitlements,
      loadingUsage,
      isAdmin,
      checkoutModalOpen,
      checkoutInitialPlanId,
      checkoutTriggerReason,
      openCheckoutModal,
      closeCheckoutModal,
      applyBillingSnapshot,
      refreshBillingStatus,
      getEntitlement,
      refreshUsage,
      activateFreePlan,
      openSubscriptionArea,
    }),
    [
      plans,
      currentPlan,
      snapshot,
      billingStatus,
      loadingBilling,
      entitlements,
      loadingUsage,
      isAdmin,
      checkoutModalOpen,
      checkoutInitialPlanId,
      checkoutTriggerReason,
      openCheckoutModal,
      closeCheckoutModal,
      applyBillingSnapshot,
      refreshBillingStatus,
      getEntitlement,
      refreshUsage,
      activateFreePlan,
      openSubscriptionArea,
    ],
  );

  return <CommercialContext.Provider value={value}>{children}</CommercialContext.Provider>;
}

export function useCommercial(): CommercialContextValue {
  const ctx = useContext(CommercialContext);
  if (!ctx) {
    throw new Error('useCommercial must be used inside CommercialProvider.');
  }
  return ctx;
}
