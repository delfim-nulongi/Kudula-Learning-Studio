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
import { commercialService } from './commercialService';
import { evaluateAllEntitlements } from './entitlementsEngine';
import { DEFAULT_INITIAL_PLAN_CODE } from './planCatalog';
import type {
  CommercialFeatureCode,
  CommercialSnapshot,
  CreditWallet,
  EntitlementEvaluation,
  Plan,
  Subscription,
  SubscriptionSubTab,
} from './types';

interface CommercialContextValue {
  plans: Plan[];
  currentPlan: Plan;
  subscription: Subscription | null;
  creditWallet: CreditWallet | null;
  snapshot: CommercialSnapshot | null;
  entitlements: Record<CommercialFeatureCode, EntitlementEvaluation> | null;
  loadingUsage: boolean;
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
  const [refreshTick, setRefreshTick] = useState(0);

  const plans = useMemo(() => commercialService.listPlans(), []);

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
      return;
    }
    void refreshUsage();
  }, [isAuthenticated, user?.id, refreshUsage]);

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
    // refreshTick allows re-evaluating subscription after explicit ensureFreeSubscription call
    void refreshTick;
    return commercialService.getUserSnapshot({
      userId: user.id,
      userCreatedAt: user.createdAt,
      activeDocumentsCount,
      totalStorageBytes,
      coursesThisMonth,
      exercisesThisMonth,
    });
  }, [
    isAuthenticated,
    user,
    activeDocumentsCount,
    totalStorageBytes,
    coursesThisMonth,
    exercisesThisMonth,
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
      enforcementMode: 'advisory_only',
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

  const value = useMemo<CommercialContextValue>(
    () => ({
      plans,
      currentPlan,
      subscription: snapshot?.subscription ?? null,
      creditWallet: snapshot?.creditWallet ?? null,
      snapshot,
      entitlements,
      loadingUsage,
      getEntitlement,
      refreshUsage,
      activateFreePlan,
      openSubscriptionArea,
    }),
    [
      plans,
      currentPlan,
      snapshot,
      entitlements,
      loadingUsage,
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
