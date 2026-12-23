/**
 * Kudula Centralized Plan Catalog & Reference Limits
 *
 * All commercial plans, reference prices (Kz), limits, and prepared AI credit operations
 * live here in a single configurable registry so future Admin Console or backend APIs
 * can update plans without scattered hardcoded values across components.
 */
import { pickLocale } from '@/src/lib/i18n';
import type { AppLocale } from '@/src/types/contracts';
import type {
  CommercialFeatureCode,
  CreditOperationDescriptor,
  Entitlement,
  LocalizedCopy,
  Plan,
  PlanCode,
} from './types';

export const COMMERCIAL_CATALOG_VERSION = '2026.2-prepaid';

export const DEFAULT_INITIAL_PLAN_CODE: PlanCode = 'free';

/** Official zero-debt prepaid messaging used across landing, checkout, settings, and dashboard. */
export const PREPAID_BADGE_COPY =
  'Acesso pré-pago • Sem fidelização • Sem dívida acumulada';

export const PREPAID_EXPIRY_NOTE_COPY =
  'Ao fim do prazo (30 dias, ou 7 dias no Modo Exame), se não renovar, a sua conta volta automaticamente para o Plano Grátis. Os seus documentos e histórico ficam sempre guardados.';

/**
 * Formats an ISO timestamp strictly as DD/MM/AAAA (e.g. "21/01/2027") for plan validity badges.
 */
export function formatPrepaidExpiryDatePt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Standalone short-duration pass: "Passe Modo Exame — 7 Dias (5.000 Kz)"
 * Valid for 7 consecutive days (168 hours), prepaid pass, zero auto-renewal, zero debt.
 */
export const EXAM_PASS_7D_PLAN: Plan = {
  id: 'exam_pass_7d',
  code: 'exam_pass_7d',
  name: 'Passe Modo Exame — 7 Dias',
  audience: {
    pt: 'Acesso pré-pago • 7 dias corridos (168h) • Sem fidelização • Sem dívida acumulada',
    en: 'Prepaid access · 7 consecutive days (168h) · No lock-in · No accumulated debt',
    fr: 'Accès prépayé · 7 jours consécutifs (168h) · Sans engagement · Sans dette',
  },
  description: {
    pt: 'Acesso intensivo focado em simulados diagnósticos, revisão rápida de véspera, resolução de enunciados anteriores e PDF Leve (Modo Bolso).',
    en: 'Intensive 7-day access focused on diagnostic mock exams, fast revision, past paper solving, and Pocket PDF downloads.',
    fr: 'Accès intensif de 7 jours axé sur les examens blancs diagnostiques, la révision rapide et les épreuves antérieures.',
  },
  monthlyPrice: 5000,
  currency: 'AOA',
  currencySymbol: 'Kz',
  recommended: true,
  availableNow: true,
  limits: {
    active_documents: 15,
    ai_credits_monthly: 150,
    courses_monthly: 3,
    quizzes_exercises_monthly: 20,
    deep_analyses_monthly: 10,
    career_explorations_monthly: 2,
    storage_mb: 750,
    history_days: 30,
  },
  features: [
    {
      pt: 'Até 15 documentos/sebentas nos 7 dias (máx. 150 págs. por ficheiro)',
      en: 'Up to 15 study documents over 7 days (max 150 pages per file)',
      fr: 'Jusqu’à 15 supports sur 7 jours (max 150 pages par fichier)',
    },
    {
      pt: 'Resolução completa de até 10 Enunciados Anteriores com citações [C1]',
      en: 'Full resolution of up to 10 Past Exam Papers with [C1] citations',
      fr: 'Correction complète de 10 épreuves antérieures avec citations [C1]',
    },
    {
      pt: 'Até 20 gerações (Questionário 20 P&R + Folha de Véspera) + PDF Leve (Modo Bolso)',
      en: 'Up to 20 generations (20 Q&A + Cheat Sheet) + Pocket PDF download',
      fr: 'Jusqu’à 20 générations (20 Q&R + Fiche Veille) + PDF Poche',
    },
    {
      pt: '20 minutos de Kudu Voice incluídos nos 7 dias',
      en: '20 minutes of Kudu Voice included over 7 days',
      fr: '20 minutes de Kudu Voice incluses sur 7 jours',
    },
    {
      pt: 'Até 100 mensagens de texto/dia no Tutor Kudu',
      en: 'Up to 100 Tutor Kudu text messages per day',
      fr: 'Jusqu’à 100 messages texte/jour sur le Tuteur Kudu',
    },
  ],
  active: true,
  version: COMMERCIAL_CATALOG_VERSION,
};

export const PLAN_CATALOG: readonly Plan[] = [
  {
    id: 'plan_free',
    code: 'free',
    name: 'Plano Grátis (Free)',
    audience: {
      pt: 'Acesso base limitado para teste e retenção de histórico',
      en: 'Core free access for testing and keeping your study history',
      fr: 'Accès de base gratuit pour tester et conserver votre historique',
    },
    description: {
      pt: 'Acesso base gratuito para explorar a Kudula, guardar os teus documentos e manter todo o histórico de estudo sempre seguro.',
      en: 'Core free access to explore Kudula, keep your documents, and retain your full study history at no cost.',
      fr: 'Accès gratuit pour découvrir Kudula, conserver vos documents et garder votre historique en sécurité.',
    },
    monthlyPrice: 0,
    currency: 'AOA',
    currencySymbol: 'Kz',
    recommended: false,
    availableNow: true,
    limits: {
      active_documents: 3,
      ai_credits_monthly: 20,
      courses_monthly: 1,
      quizzes_exercises_monthly: 5,
      deep_analyses_monthly: 2,
      career_explorations_monthly: 1,
      storage_mb: 100,
      history_days: 30,
    },
    features: [
      {
        pt: 'Até 3 documentos activos na Smart Library',
        ptPT: 'Até 3 documentos ativos na Smart Library',
        en: 'Up to 3 active documents in Smart Library',
        fr: 'Jusqu’à 3 documents actifs dans Smart Library',
      },
      {
        pt: '20 créditos de IA por mês (referência)',
        en: '20 AI credits per month (reference)',
        fr: '20 crédits IA par mois (référence)',
      },
      {
        pt: '1 curso ou percurso gerado por mês',
        en: '1 generated course or pathway per month',
        fr: '1 cours ou parcours généré par mois',
      },
      {
        pt: '5 quizzes ou exercícios gerados por mês',
        en: '5 generated quizzes or exercises per month',
        fr: '5 quiz ou exercices générés par mois',
      },
      {
        pt: '2 análises aprofundadas e 1 exploração de carreira/mês',
        en: '2 deep analyses and 1 career exploration/month',
        fr: '2 analyses approfondies et 1 exploration carrière/mois',
      },
      {
        pt: '100 MB de armazenamento e 30 dias de histórico',
        en: '100 MB storage and 30-day history',
        fr: '100 Mo de stockage et 30 jours d’historique',
      },
    ],
    active: true,
    version: COMMERCIAL_CATALOG_VERSION,
  },
  {
    id: 'plan_essential',
    code: 'essential',
    name: 'Base / Académico',
    audience: {
      pt: 'Acesso pré-pago • 30 dias • Sem fidelização • Sem dívida acumulada',
      en: 'Prepaid access · 30 days · No lock-in · No accumulated debt',
      fr: 'Accès prépayé · 30 jours · Sans engagement · Sans dette',
    },
    description: {
      pt: 'Mais capacidade documental, prática orientada e organização de conhecimento para acompanhar várias cadeiras durante 30 dias.',
      en: 'Expanded document capacity, guided practice, and knowledge organization across multiple courses for 30 days.',
      fr: 'Capacité documentaire étendue, pratique guidée et organisation des connaissances pendant 30 jours.',
    },
    monthlyPrice: 15000,
    currency: 'AOA',
    currencySymbol: 'Kz',
    recommended: false,
    availableNow: true,
    limits: {
      active_documents: 20,
      ai_credits_monthly: 100,
      courses_monthly: 5,
      quizzes_exercises_monthly: 25,
      deep_analyses_monthly: 10,
      career_explorations_monthly: 3,
      storage_mb: 1024,
      history_days: 90,
    },
    features: [
      {
        pt: 'Até 20 documentos activos na Smart Library',
        ptPT: 'Até 20 documentos ativos na Smart Library',
        en: 'Up to 20 active documents in Smart Library',
        fr: 'Jusqu’à 20 documents actifs dans Smart Library',
      },
      {
        pt: '100 créditos de IA por mês',
        en: '100 AI credits per month',
        fr: '100 crédits IA par mois',
      },
      {
        pt: '5 cursos ou percursos gerados por mês',
        en: '5 generated courses or pathways per month',
        fr: '5 cours ou parcours générés par mois',
      },
      {
        pt: '25 quizzes ou exercícios gerados por mês',
        en: '25 generated quizzes or exercises per month',
        fr: '25 quiz ou exercices générés par mois',
      },
      {
        pt: '10 análises aprofundadas e 3 explorações de carreira/mês',
        en: '10 deep analyses and 3 career explorations/month',
        fr: '10 analyses approfondies et 3 explorations carrière/mois',
      },
      {
        pt: '1 GB de armazenamento e 90 dias de histórico',
        en: '1 GB storage and 90-day history',
        fr: '1 Go de stockage et 90 jours d’historique',
      },
    ],
    active: true,
    version: COMMERCIAL_CATALOG_VERSION,
  },
  {
    id: 'plan_pro',
    code: 'pro',
    name: 'Pro / Avançado',
    audience: {
      pt: 'Acesso pré-pago • 30 dias • Sem fidelização • Sem dívida acumulada',
      en: 'Prepaid access · 30 days · No lock-in · No accumulated debt',
      fr: 'Accès prépayé · 30 jours · Sans engagement · Sans dette',
    },
    description: {
      pt: 'Equilíbrio ideal entre capacidade documental, simulados diagnósticos, análises avançadas e produtividade contínua por 30 dias.',
      en: 'Balanced capacity for heavy document study, diagnostic exams, deeper analyses, and sustained productivity for 30 days.',
      fr: 'Équilibre idéal entre capacité documentaire, examens diagnostiques et analyses avancées pendant 30 jours.',
    },
    monthlyPrice: 20000,
    currency: 'AOA',
    currencySymbol: 'Kz',
    recommended: true,
    availableNow: true,
    limits: {
      active_documents: 50,
      ai_credits_monthly: 300,
      courses_monthly: 12,
      quizzes_exercises_monthly: 60,
      deep_analyses_monthly: 30,
      career_explorations_monthly: 10,
      storage_mb: 5120,
      history_days: 365,
    },
    features: [
      {
        pt: 'Até 50 documentos activos na Smart Library',
        ptPT: 'Até 50 documentos ativos na Smart Library',
        en: 'Up to 50 active documents in Smart Library',
        fr: 'Jusqu’à 50 documents actifs dans Smart Library',
      },
      {
        pt: '300 créditos de IA por mês',
        en: '300 AI credits per month',
        fr: '300 crédits IA par mois',
      },
      {
        pt: '12 cursos ou percursos gerados por mês',
        en: '12 generated courses or pathways per month',
        fr: '12 cours ou parcours générés par mois',
      },
      {
        pt: '60 quizzes ou exercícios gerados por mês',
        en: '60 generated quizzes or exercises per month',
        fr: '60 quiz ou exercices générés par mois',
      },
      {
        pt: '30 análises aprofundadas e 10 explorações de carreira/mês',
        en: '30 deep analyses and 10 career explorations/month',
        fr: '30 analyses approfondies et 10 explorations carrière/mois',
      },
      {
        pt: '5 GB de armazenamento e 12 meses de histórico',
        en: '5 GB storage and 12-month history',
        fr: '5 Go de stockage et 12 mois d’historique',
      },
    ],
    active: true,
    version: COMMERCIAL_CATALOG_VERSION,
  },
  {
    id: 'plan_premium',
    code: 'premium',
    name: 'Premium / Profissional',
    audience: {
      pt: 'Acesso pré-pago • 30 dias • Sem fidelização • Sem dívida acumulada',
      en: 'Prepaid access · 30 days · No lock-in · No accumulated debt',
      fr: 'Accès prépayé · 30 jours · Sans engagement · Sans dette',
    },
    description: {
      pt: 'Máxima capacidade de armazenamento, histórico alargado e acesso prioritário para utilização intensiva, investigação e trabalho profissional.',
      en: 'Maximum document capacity, extended retention, and priority access for intensive research and executive workflows.',
      fr: 'Capacité maximale, historique étendu et accès prioritaire pour la recherche et les professionnels.',
    },
    monthlyPrice: 30000,
    currency: 'AOA',
    currencySymbol: 'Kz',
    recommended: false,
    availableNow: true,
    limits: {
      active_documents: 100,
      ai_credits_monthly: 600,
      courses_monthly: 25,
      quizzes_exercises_monthly: 150,
      deep_analyses_monthly: 60,
      career_explorations_monthly: 20,
      storage_mb: 15360,
      history_days: 730,
    },
    features: [
      {
        pt: 'Até 100 documentos activos na Smart Library',
        ptPT: 'Até 100 documentos ativos na Smart Library',
        en: 'Up to 100 active documents in Smart Library',
        fr: 'Jusqu’à 100 documents actifs dans Smart Library',
      },
      {
        pt: '600 créditos de IA por mês',
        en: '600 AI credits per month',
        fr: '600 crédits IA par mois',
      },
      {
        pt: '25 cursos ou percursos gerados por mês',
        en: '25 generated courses or pathways per month',
        fr: '25 cours ou parcours générés par mois',
      },
      {
        pt: '150 quizzes ou exercícios gerados por mês',
        en: '150 generated quizzes or exercises per month',
        fr: '150 quiz ou exercices générés par mois',
      },
      {
        pt: '60 análises aprofundadas e 20 explorações de carreira/mês',
        en: '60 deep analyses and 20 career explorations/month',
        fr: '60 analyses approfondies et 20 explorations carrière/mois',
      },
      {
        pt: '15 GB de armazenamento e 24 meses de histórico',
        en: '15 GB storage and 24-month history',
        fr: '15 Go de stockage et 24 mois d’historique',
      },
    ],
    active: true,
    version: COMMERCIAL_CATALOG_VERSION,
  },
];

export const COMMERCIAL_FEATURE_META: Record<
  CommercialFeatureCode,
  {
    label: LocalizedCopy;
    shortLabel: LocalizedCopy;
    description: LocalizedCopy;
    area: LocalizedCopy;
    formatLimit: (limit: number, locale: AppLocale) => string;
    formatUsage: (usage: number, locale: AppLocale) => string;
  }
> = {
  ai_credits_monthly: {
    label: {
      pt: 'Créditos de IA mensais',
      en: 'Monthly AI credits',
      fr: 'Crédits IA mensuels',
    },
    shortLabel: {
      pt: 'Créditos de IA',
      en: 'AI credits',
      fr: 'Crédits IA',
    },
    description: {
      pt: 'Unidade comercial mensal para operações de inteligência artificial.',
      en: 'Monthly allowance for AI-assisted learning operations.',
      fr: 'Quota mensuel pour les opérations assistées par IA.',
    },
    area: {
      pt: 'Tutor Kudu & Studio',
      en: 'Tutor Kudu & Studio',
      fr: 'Tuteur Kudu & Studio',
    },
    formatLimit: (limit, locale) =>
      `${new Intl.NumberFormat(locale).format(limit)} ${pickLocale(locale, {
        pt: 'créditos/mês',
        en: 'credits/mo',
        fr: 'crédits/mois',
      })}`,
    formatUsage: (usage, locale) => `${new Intl.NumberFormat(locale).format(usage)}`,
  },
  active_documents: {
    label: {
      pt: 'Documentos activos',
      ptPT: 'Documentos ativos',
      en: 'Active documents',
      fr: 'Documents actifs',
    },
    shortLabel: {
      pt: 'Documentos',
      en: 'Documents',
      fr: 'Documents',
    },
    description: {
      pt: 'Número de fontes activas indexadas na Smart Library.',
      en: 'Number of active sources indexed in Smart Library.',
      fr: 'Nombre de sources actives indexées dans Smart Library.',
    },
    area: {
      pt: 'Smart Library',
      en: 'Smart Library',
      fr: 'Smart Library',
    },
    formatLimit: (limit, locale) =>
      `${new Intl.NumberFormat(locale).format(limit)} ${pickLocale(locale, {
        pt: 'documentos',
        en: 'documents',
        fr: 'documents',
      })}`,
    formatUsage: (usage, locale) => `${new Intl.NumberFormat(locale).format(usage)}`,
  },
  courses_monthly: {
    label: {
      pt: 'Cursos ou percursos por mês',
      en: 'Courses or pathways per month',
      fr: 'Cours ou parcours par mois',
    },
    shortLabel: {
      pt: 'Cursos gerados',
      en: 'Generated courses',
      fr: 'Cours générés',
    },
    description: {
      pt: 'Cursos estruturados e percursos gerados a partir das tuas fontes.',
      en: 'Structured courses and pathways generated from your sources.',
      fr: 'Cours structurés et parcours générés à partir de vos sources.',
    },
    area: {
      pt: 'Course Builder',
      en: 'Course Builder',
      fr: 'Course Builder',
    },
    formatLimit: (limit, locale) =>
      `${new Intl.NumberFormat(locale).format(limit)} ${pickLocale(locale, {
        pt: limit === 1 ? 'curso/mês' : 'cursos/mês',
        en: limit === 1 ? 'course/mo' : 'courses/mo',
        fr: 'cours/mois',
      })}`,
    formatUsage: (usage, locale) => `${new Intl.NumberFormat(locale).format(usage)}`,
  },
  quizzes_exercises_monthly: {
    label: {
      pt: 'Quizzes e exercícios por mês',
      en: 'Quizzes & exercises per month',
      fr: 'Quiz et exercices par mois',
    },
    shortLabel: {
      pt: 'Quizzes e exercícios',
      en: 'Quizzes & exercises',
      fr: 'Quiz et exercices',
    },
    description: {
      pt: 'Conjuntos de quizzes e flashcards gerados no mês corrente.',
      en: 'Quiz and flashcard sets generated in the current month.',
      fr: 'Séries de quiz et flashcards générées ce mois-ci.',
    },
    area: {
      pt: 'Prática Activa',
      ptPT: 'Prática Ativa',
      en: 'Active Practice',
      fr: 'Pratique Active',
    },
    formatLimit: (limit, locale) =>
      `${new Intl.NumberFormat(locale).format(limit)} ${pickLocale(locale, {
        pt: 'por mês',
        en: 'per month',
        fr: 'par mois',
      })}`,
    formatUsage: (usage, locale) => `${new Intl.NumberFormat(locale).format(usage)}`,
  },
  deep_analyses_monthly: {
    label: {
      pt: 'Análises aprofundadas por mês',
      en: 'Deep analyses per month',
      fr: 'Analyses approfondies par mois',
    },
    shortLabel: {
      pt: 'Análises aprofundadas',
      en: 'Deep analyses',
      fr: 'Analyses approfondies',
    },
    description: {
      pt: 'Sínteses críticas, matrizes de comparação e grafos avançados.',
      en: 'Critical syntheses, comparison matrices, and advanced knowledge graphs.',
      fr: 'Synthèses critiques, matrices comparatives et graphes avancés.',
    },
    area: {
      pt: 'Learning Studio',
      en: 'Learning Studio',
      fr: 'Learning Studio',
    },
    formatLimit: (limit, locale) =>
      `${new Intl.NumberFormat(locale).format(limit)} ${pickLocale(locale, {
        pt: 'análises/mês',
        en: 'analyses/mo',
        fr: 'analyses/mois',
      })}`,
    formatUsage: (usage, locale) => `${new Intl.NumberFormat(locale).format(usage)}`,
  },
  career_explorations_monthly: {
    label: {
      pt: 'Explorações de carreira por mês',
      en: 'Career explorations per month',
      fr: 'Explorations carrière par mois',
    },
    shortLabel: {
      pt: 'Explorações de carreira',
      en: 'Career explorations',
      fr: 'Explorations carrière',
    },
    description: {
      pt: 'Sessões de orientação de competências e trilhas no Career Hub.',
      en: 'Competency guidance and pathway explorations in Career Hub.',
      fr: 'Sessions d’orientation de compétences dans le Career Hub.',
    },
    area: {
      pt: 'Career Hub',
      en: 'Career Hub',
      fr: 'Career Hub',
    },
    formatLimit: (limit, locale) =>
      `${new Intl.NumberFormat(locale).format(limit)} ${pickLocale(locale, {
        pt: limit === 1 ? 'exploração/mês' : 'explorações/mês',
        en: limit === 1 ? 'exploration/mo' : 'explorations/mo',
        fr: 'par mois',
      })}`,
    formatUsage: (usage, locale) => `${new Intl.NumberFormat(locale).format(usage)}`,
  },
  storage_mb: {
    label: {
      pt: 'Armazenamento documental',
      en: 'Document storage',
      fr: 'Stockage documentaire',
    },
    shortLabel: {
      pt: 'Armazenamento',
      en: 'Storage',
      fr: 'Stockage',
    },
    description: {
      pt: 'Espaço ocupado pelos ficheiros carregados na Smart Library.',
      en: 'Space used by uploaded files in your Smart Library.',
      fr: 'Espace occupé par les fichiers importés dans Smart Library.',
    },
    area: {
      pt: 'Smart Library',
      en: 'Smart Library',
      fr: 'Smart Library',
    },
    formatLimit: (limitMb, locale) => {
      if (limitMb >= 1024) {
        const gb = limitMb / 1024;
        const unit = locale === 'fr-FR' ? 'Go' : 'GB';
        return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(gb)} ${unit}`;
      }
      const unit = locale === 'fr-FR' ? 'Mo' : 'MB';
      return `${new Intl.NumberFormat(locale).format(limitMb)} ${unit}`;
    },
    formatUsage: (usageMb, locale) => {
      if (usageMb >= 1024) {
        const gb = usageMb / 1024;
        const unit = locale === 'fr-FR' ? 'Go' : 'GB';
        return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(gb)} ${unit}`;
      }
      const unit = locale === 'fr-FR' ? 'Mo' : 'MB';
      return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(usageMb)} ${unit}`;
    },
  },
  history_days: {
    label: {
      pt: 'Retenção de histórico',
      en: 'History retention',
      fr: 'Conservation de l’historique',
    },
    shortLabel: {
      pt: 'Histórico',
      en: 'History',
      fr: 'Historique',
    },
    description: {
      pt: 'Janela de retenção prevista para sessões e registos de estudo.',
      en: 'Planned retention window for study sessions and activity logs.',
      fr: 'Fenêtre de conservation prévue pour les sessions et journaux d’étude.',
    },
    area: {
      pt: 'Plataforma',
      en: 'Platform',
      fr: 'Plateforme',
    },
    formatLimit: (days, locale) => {
      if (days >= 365) {
        const months = Math.round(days / 30.4);
        return `${months} ${pickLocale(locale, { pt: 'meses', en: 'months', fr: 'mois' })}`;
      }
      return `${days} ${pickLocale(locale, { pt: 'dias', en: 'days', fr: 'jours' })}`;
    },
    formatUsage: (days, locale) =>
      `${days} ${pickLocale(locale, { pt: 'dias', en: 'days', fr: 'jours' })}`,
  },
};

export const FEATURE_DISPLAY_ORDER: readonly CommercialFeatureCode[] = [
  'ai_credits_monthly',
  'active_documents',
  'courses_monthly',
  'quizzes_exercises_monthly',
  'deep_analyses_monthly',
  'career_explorations_monthly',
  'storage_mb',
  'history_days',
];

/**
 * Prepared registry of AI operations eligible for future credit accounting.
 * Weights are intentionally left null until validated and activated on the backend.
 */
export const CREDIT_OPERATIONS_CATALOG: readonly CreditOperationDescriptor[] = [
  {
    code: 'tutor_question',
    label: {
      pt: 'Perguntas ao Tutor Kudu',
      en: 'Tutor Kudu questions',
      fr: 'Questions au Tuteur Kudu',
    },
    description: {
      pt: 'Interacções no chat contextual e modo socrático.',
      ptPT: 'Interações no chat contextual e modo socrático.',
      en: 'Contextual chat turns and Socratic guidance.',
      fr: 'Échanges dans le chat contextuel et mode socratique.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
  {
    code: 'deep_explanation',
    label: {
      pt: 'Explicações aprofundadas',
      en: 'Deep explanations',
      fr: 'Explications approfondies',
    },
    description: {
      pt: 'Decomposição detalhada de conceitos, fórmulas e provas.',
      en: 'Detailed breakdowns of concepts, formulas, and proofs.',
      fr: 'Décomposition détaillée de concepts, formules et démonstrations.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
  {
    code: 'document_summary',
    label: {
      pt: 'Resumos estruturados',
      en: 'Structured summaries',
      fr: 'Résumés structurés',
    },
    description: {
      pt: 'Visão geral e resumos em camadas a partir de fontes da biblioteca.',
      en: 'Overviews and layered summaries from library sources.',
      fr: 'Vues d’ensemble et résumés en couches à partir des sources.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
  {
    code: 'deep_analysis',
    label: {
      pt: 'Análises aprofundadas',
      en: 'Deep analyses',
      fr: 'Analyses approfondies',
    },
    description: {
      pt: 'Sínteses críticas, mapas mentais e grafos conceptuais.',
      en: 'Critical syntheses, mind maps, and conceptual graphs.',
      fr: 'Synthèses critiques, cartes mentales et graphes conceptuels.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
  {
    code: 'source_comparison',
    label: {
      pt: 'Comparação entre fontes',
      en: 'Source comparisons',
      fr: 'Comparaison de sources',
    },
    description: {
      pt: 'Matrizes comparativas entre múltiplos documentos.',
      en: 'Comparative matrices across multiple linked documents.',
      fr: 'Matrices comparatives entre plusieurs documents liés.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
  {
    code: 'quiz_generation',
    label: {
      pt: 'Geração de quizzes e exercícios',
      en: 'Quiz & exercise generation',
      fr: 'Génération de quiz et exercices',
    },
    description: {
      pt: 'Criação de questões justificadas e conjuntos de flashcards.',
      en: 'Creation of justified questions and flashcard decks.',
      fr: 'Création de questions justifiées et séries de flashcards.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
  {
    code: 'course_generation',
    label: {
      pt: 'Geração de cursos e percursos',
      en: 'Course & pathway generation',
      fr: 'Génération de cours et parcours',
    },
    description: {
      pt: 'Estruturação de módulos, lições e objectivos no Course Builder.',
      ptPT: 'Estruturação de módulos, lições e objetivos no Course Builder.',
      en: 'Structuring modules, lessons, and learning goals in Course Builder.',
      fr: 'Structuration de modules, leçons et objectifs dans le Course Builder.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
  {
    code: 'other_ai_operation',
    label: {
      pt: 'Outras operações de IA',
      en: 'Other AI operations',
      fr: 'Autres opérations IA',
    },
    description: {
      pt: 'Sessões de voz, orientação de carreira e casos práticos.',
      en: 'Voice sessions, career guidance, and practical case generation.',
      fr: 'Sessions vocales, orientation carrière et cas pratiques.',
    },
    creditWeight: null,
    status: 'pending_configuration',
  },
];

export function getPlanByCodeFromCatalog(code: PlanCode): Plan {
  if (code === 'exam_pass_7d') return EXAM_PASS_7D_PLAN;
  return PLAN_CATALOG.find((p) => p.code === code) ?? PLAN_CATALOG[0];
}

export function buildEntitlementsForPlan(plan: Plan): Entitlement[] {
  return FEATURE_DISPLAY_ORDER.map((featureCode) => ({
    id: `ent_${plan.code}_${featureCode}`,
    planId: plan.id,
    featureCode,
    limit: plan.limits[featureCode],
    enabled: plan.limits[featureCode] > 0,
  }));
}

/**
 * Formats reference prices in Angolan Kwanza (Kz) respecting locale grouping rules.
 */
export function formatPlanPriceKz(amount: number, locale: AppLocale): string {
  const formattedNumber = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).format(amount);
  return `${formattedNumber} Kz`;
}
