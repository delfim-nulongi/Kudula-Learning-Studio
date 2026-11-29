/**
 * Kudula Commercial Service (Pre-Billing Local/API-Aware Implementation)
 *
 * Isolates subscription state, plan catalog lookup, real resource metering, and
 * credit wallet presentation behind the CommercialDataSource interface.
 *
 * SECURITY & INTEGRITY GUARANTEES:
 * - Every authenticated user starts on the Free plan ('free').
 * - Paid plans CANNOT be activated client-side and paid transactions are NEVER simulated.
 * - Local subscription metadata is strictly partitioned per userId so accounts never mix.
 * - Real usage is computed ONLY from authentic user data (documents, storage, monthly
 *   courses, monthly exercises). Unmetered features explicitly report 'pending_backend'.
 */
import type { AppLocale } from '@/src/types/contracts';
import {
  buildEntitlementsForPlan,
  DEFAULT_INITIAL_PLAN_CODE,
  formatPlanPriceKz,
  getPlanByCodeFromCatalog,
  PLAN_CATALOG,
} from './planCatalog';
import type {
  CommercialDataSource,
  CommercialFeatureCode,
  CommercialSnapshot,
  CreditWallet,
  Entitlement,
  MeasuredUserInputs,
  Plan,
  PlanCode,
  Subscription,
  UsageRecord,
} from './types';

const STORAGE_PREFIX = 'kudula.commercial.subscription.v1:';

function getCurrentMonthPeriod(): {
  periodKey: string;
  periodStart: string;
  periodEnd: string;
} {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59));
  const periodKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  return {
    periodKey,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
  };
}

function readStoredFreeSubscription(userId: string): Subscription | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Subscription>;
    // Enforce integrity: never trust a client-side claim of a paid active subscription
    if (
      parsed.userId !== userId ||
      parsed.planCode !== 'free' ||
      parsed.status !== 'free' ||
      typeof parsed.startedAt !== 'string'
    ) {
      return null;
    }
    return {
      id: typeof parsed.id === 'string' ? parsed.id : `sub_free_${userId}`,
      userId,
      planId: 'plan_free',
      planCode: 'free',
      status: 'free',
      source: 'local_prebilling',
      startedAt: parsed.startedAt,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : parsed.startedAt,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : parsed.startedAt,
    };
  } catch {
    return null;
  }
}

function writeStoredFreeSubscription(subscription: Subscription): void {
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${subscription.userId}`,
      JSON.stringify(subscription),
    );
  } catch {
    // Ignore storage write errors in restricted frames
  }
}

class LocalPreBillingCommercialService implements CommercialDataSource {
  public readonly mode = 'local_prebilling' as const;

  public listPlans(): Plan[] {
    return [...PLAN_CATALOG];
  }

  public getPlanByCode(code: PlanCode): Plan {
    return getPlanByCodeFromCatalog(code);
  }

  public getPlanEntitlements(planCode: PlanCode): Entitlement[] {
    return buildEntitlementsForPlan(this.getPlanByCode(planCode));
  }

  public ensureFreeSubscription(userId: string, userCreatedAt: string): Subscription {
    const existing = readStoredFreeSubscription(userId);
    if (existing) return existing;

    const now = new Date().toISOString();
    const freePlan = this.getPlanByCode(DEFAULT_INITIAL_PLAN_CODE);
    const created: Subscription = {
      id: `sub_free_${userId}`,
      userId,
      planId: freePlan.id,
      planCode: freePlan.code,
      status: 'free',
      source: 'local_prebilling',
      startedAt: userCreatedAt || now,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      createdAt: userCreatedAt || now,
      updatedAt: now,
    };
    writeStoredFreeSubscription(created);
    return created;
  }

  public getUserSnapshot(inputs: MeasuredUserInputs): CommercialSnapshot {
    const subscription = this.ensureFreeSubscription(inputs.userId, inputs.userCreatedAt);
    const plan = this.getPlanByCode(subscription.planCode);
    const { periodKey, periodStart, periodEnd } = getCurrentMonthPeriod();
    const now = new Date().toISOString();

    const storageMb = Math.round((inputs.totalStorageBytes / (1024 * 1024)) * 10) / 10;

    const usageByFeature: Record<CommercialFeatureCode, UsageRecord> = {
      ai_credits_monthly: {
        id: `usg_${inputs.userId}_ai_credits_${periodKey}`,
        userId: inputs.userId,
        featureCode: 'ai_credits_monthly',
        quantity: null,
        period: periodKey,
        meteringStatus: 'pending_backend',
        sourceNote: {
          pt: 'Pendente de integração com o motor de medição de créditos no backend.',
          en: 'Pending integration with the backend AI credit metering engine.',
          fr: 'En attente d’intégration avec le moteur de mesure des crédits IA côté serveur.',
        },
        createdAt: now,
      },
      active_documents: {
        id: `usg_${inputs.userId}_docs`,
        userId: inputs.userId,
        featureCode: 'active_documents',
        quantity: inputs.activeDocumentsCount,
        period: 'active_total',
        meteringStatus: 'live_measured',
        sourceNote: {
          pt: 'Medição real a partir dos documentos activos na tua Smart Library.',
          ptPT: 'Medição real a partir dos documentos ativos na tua Smart Library.',
          en: 'Live count from active documents in your Smart Library.',
          fr: 'Mesure réelle issue des documents actifs dans votre Smart Library.',
        },
        createdAt: now,
      },
      courses_monthly: {
        id: `usg_${inputs.userId}_courses_${periodKey}`,
        userId: inputs.userId,
        featureCode: 'courses_monthly',
        quantity: inputs.coursesThisMonth,
        period: periodKey,
        meteringStatus: inputs.coursesThisMonth !== null ? 'live_measured' : 'pending_backend',
        sourceNote:
          inputs.coursesThisMonth !== null
            ? {
                pt: 'Medição real dos cursos criados na tua conta neste mês.',
                en: 'Live count of courses created in your account this month.',
                fr: 'Mesure réelle des cours créés sur votre compte ce mois-ci.',
              }
            : {
                pt: 'A sincronizar contagem real de cursos deste mês.',
                en: 'Syncing live course count for this month.',
                fr: 'Synchronisation du nombre réel de cours pour ce mois.',
              },
        createdAt: now,
      },
      quizzes_exercises_monthly: {
        id: `usg_${inputs.userId}_exercises_${periodKey}`,
        userId: inputs.userId,
        featureCode: 'quizzes_exercises_monthly',
        quantity: inputs.exercisesThisMonth,
        period: periodKey,
        meteringStatus: inputs.exercisesThisMonth !== null ? 'live_measured' : 'pending_backend',
        sourceNote:
          inputs.exercisesThisMonth !== null
            ? {
                pt: 'Medição real dos quizzes e flashcards criados neste mês.',
                en: 'Live count of quizzes and flashcards created this month.',
                fr: 'Mesure réelle des quiz et flashcards créés ce mois-ci.',
              }
            : {
                pt: 'A sincronizar contagem real de quizzes e exercícios.',
                en: 'Syncing live quiz and exercise count.',
                fr: 'Synchronisation du nombre réel de quiz et exercices.',
              },
        createdAt: now,
      },
      deep_analyses_monthly: {
        id: `usg_${inputs.userId}_analyses_${periodKey}`,
        userId: inputs.userId,
        featureCode: 'deep_analyses_monthly',
        quantity: null,
        period: periodKey,
        meteringStatus: 'pending_backend',
        sourceNote: {
          pt: 'Medição mensal de análises aprofundadas pendente de integração no backend.',
          en: 'Monthly deep analysis metering pending backend integration.',
          fr: 'Mesure mensuelle des analyses approfondies en attente d’intégration serveur.',
        },
        createdAt: now,
      },
      career_explorations_monthly: {
        id: `usg_${inputs.userId}_career_${periodKey}`,
        userId: inputs.userId,
        featureCode: 'career_explorations_monthly',
        quantity: null,
        period: periodKey,
        meteringStatus: 'pending_backend',
        sourceNote: {
          pt: 'Medição mensal de explorações de carreira pendente de integração no backend.',
          en: 'Monthly career exploration metering pending backend integration.',
          fr: 'Mesure mensuelle des explorations carrière en attente d’intégration serveur.',
        },
        createdAt: now,
      },
      storage_mb: {
        id: `usg_${inputs.userId}_storage`,
        userId: inputs.userId,
        featureCode: 'storage_mb',
        quantity: storageMb,
        period: 'active_total',
        meteringStatus: 'live_measured',
        sourceNote: {
          pt: 'Espaço real ocupado pelos ficheiros carregados na Smart Library.',
          en: 'Live storage used by your uploaded Smart Library files.',
          fr: 'Espace réel occupé par vos fichiers importés dans Smart Library.',
        },
        createdAt: now,
      },
      history_days: {
        id: `usg_${inputs.userId}_history`,
        userId: inputs.userId,
        featureCode: 'history_days',
        quantity: null,
        period: 'policy',
        meteringStatus: 'pending_backend',
        sourceNote: {
          pt: 'Política de retenção configurada por plano; aplicação automática prevista no backend.',
          en: 'Retention window configured per plan; automated enforcement planned on backend.',
          fr: 'Fenêtre de conservation configurée par plan ; application automatique prévue côté serveur.',
        },
        createdAt: now,
      },
    };

    const creditWallet: CreditWallet = {
      id: `wallet_${inputs.userId}`,
      userId: inputs.userId,
      balance: null,
      used: null,
      monthlyAllowance: plan.limits.ai_credits_monthly,
      periodStart,
      periodEnd,
      rolloverEnabled: false,
      meteringStatus: 'pending_backend',
    };

    return {
      subscription,
      plan,
      creditWallet,
      creditTransactions: [],
      usageByFeature,
      paymentHistory: [],
      billingReady: false,
    };
  }

  public formatPrice(amount: number, locale: AppLocale): string {
    return formatPlanPriceKz(amount, locale);
  }
}

export const commercialService: CommercialDataSource = new LocalPreBillingCommercialService();
