import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  Gift,
  Infinity as InfinityIcon,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type {
  AdminAccountScope,
  AdminOrganizationRecord,
  AdminOverviewMetrics,
  AdminPaymentProofRecord,
  AdminSubscriptionDuration,
  AdminSubscriptionPlanInput,
  AdminTelemetryOverview,
  AdminUserRecord,
  MonetizationPlanId,
  PaymentProofStatus,
  UserRole,
} from '@/src/types/contracts';
import { AdminOrganizationsPanel } from './AdminOrganizationsPanel';

type AdminTabId = 'overview' | 'payments' | 'users' | 'organizations' | 'telemetry' | 'demo';

const FRONTEND_DEMO_DOMAINS = [
  '@kudula.ao',
  '@demo.kudula.ao',
  '@test.kudula.ao',
  '@preview.kudula.local',
  '@twtwins.ao',
  '@fec.uan.ao',
  '@estudante.uan.ao',
];

const FRONTEND_LEGACY_DEMO_EMAILS = new Set([
  'reitoria@uan.ao',
  'coordenador.financas@uan.ao',
  'orientador.financas@uan.ao',
  'claudia.ndala@uan.ao',
  'mateus.kiala@uan.ao',
  'diag@kudula.ao',
]);

function isDemoOrTestClientAccount(email: string, userId?: string): boolean {
  const idLower = (userId ?? '').trim().toLowerCase();
  if (idLower.startsWith('usr_uan_') || idLower.startsWith('usr_tw_')) {
    return true;
  }
  const emailLower = (email ?? '').trim().toLowerCase();
  if (!emailLower) return false;
  if (FRONTEND_LEGACY_DEMO_EMAILS.has(emailLower)) return true;
  if (FRONTEND_DEMO_DOMAINS.some((d) => emailLower.endsWith(d))) return true;
  if (/^(g9\.student|smoke\.verify|compliance_|gestor\.\d+@)/i.test(emailLower)) return true;
  return false;
}

const USERS_PAGE_SIZE = 25;

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'student', label: 'Estudante (student)' },
  { value: 'teacher', label: 'Professor (teacher)' },
  { value: 'researcher', label: 'Investigador (researcher)' },
  { value: 'admin', label: 'Administrador (admin)' },
];

function buildPaginationItems(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages = new Set<number>([
    1,
    totalPages,
    currentPage,
    Math.max(1, currentPage - 1),
    Math.min(totalPages, currentPage + 1),
  ]);
  if (currentPage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  } else if (currentPage >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }
  const sorted = Array.from(pages)
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);

  const result: Array<number | 'ellipsis'> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push('ellipsis');
    }
    result.push(sorted[i]);
  }
  return result;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  lesson_opened: 'Lição aberta',
  lesson_completed: 'Lição concluída',
  quiz_started: 'Quiz iniciado',
  quiz_submitted: 'Quiz submetido',
  quiz_completed: 'Quiz concluído',
  flashcard_reviewed: 'Flashcard revisto',
  flashcard_completed: 'Sessão de flashcards concluída',
  exam_solve: 'Enunciado resolvido',
  exam_material: 'Material Modo Exame gerado',
};

function formatKz(amount: number): string {
  return `${new Intl.NumberFormat('pt-AO').format(Math.round(amount))} Kz`;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('pt-AO').format(value);
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-AO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-AO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function formatNumericDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatPlanShortLabel(planCode: MonetizationPlanId): string {
  switch (planCode) {
    case 'exam_pass_7d':
      return 'Passe 7d';
    case 'essential':
      return 'Essential';
    case 'pro':
      return 'Pro';
    case 'premium':
      return 'Premium';
    default:
      return 'Gratuito';
  }
}

const MANAGE_PLAN_OPTIONS: Array<{
  code: Exclude<AdminSubscriptionPlanInput, 'free' | 'exam_pass_7d'>;
  label: string;
  subtitle: string;
  elevated?: boolean;
}> = [
  {
    code: 'pass_7d',
    label: 'Passe Modo Exame — 7 Dias',
    subtitle: '5.000 Kz / 7 dias · Simulados diagnósticos e revisão rápida',
  },
  {
    code: 'essential',
    label: 'Plano Base / Académico',
    subtitle: '15.000 Kz / 30 dias · Pré-pago académico',
  },
  {
    code: 'pro',
    label: 'Plano Pro / Avançado',
    subtitle: '20.000 Kz / 30 dias · Pré-pago avançado e docentes',
  },
  {
    code: 'premium',
    label: 'Plano Premium / Profissional',
    subtitle: '30.000 Kz / 30 dias · Nível máximo da plataforma',
    elevated: true,
  },
];

const MANAGE_DURATION_OPTIONS: Array<{
  value: Exclude<AdminSubscriptionDuration, 'revoke'>;
  label: string;
  hint: string;
  elevated?: boolean;
}> = [
  { value: '7d', label: '+7 Dias', hint: 'Acesso rápido' },
  { value: '30d', label: '+30 Dias', hint: 'Mensal' },
  { value: '90d', label: '+90 Dias (Trimestral)', hint: 'Trimestre académico' },
  { value: '365d', label: '+365 Dias (Anual)', hint: 'Ano lectivo completo' },
  {
    value: 'unlimited',
    label: 'Ilimitado / Vitalício',
    hint: 'Sem expiração · exclusivo para admins e parceiros',
    elevated: true,
  },
];

function formatDayLabel(yyyyMmDd: string): string {
  const parts = yyyyMmDd.split('-');
  if (parts.length !== 3) return yyyyMmDd;
  return `${parts[2]}/${parts[1]}`;
}

function planStatusMeta(status: AdminUserRecord['planStatus']): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'active':
      return {
        label: 'Ativo',
        toneClass: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'pending_verification':
      return {
        label: 'Pendente (24h)',
        toneClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'expired':
      return {
        label: 'Expirado',
        toneClass: 'text-[var(--color-text-muted)]',
      };
    case 'rejected':
      return {
        label: 'Rejeitado',
        toneClass: 'text-rose-700 dark:text-rose-400',
      };
    default:
      return {
        label: 'Gratuito',
        toneClass: 'text-[var(--color-text-secondary)]',
      };
  }
}

function proofStatusMeta(status: PaymentProofStatus): { label: string; toneClass: string } {
  switch (status) {
    case 'approved':
      return {
        label: 'Aprovado',
        toneClass: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'rejected':
      return {
        label: 'Rejeitado',
        toneClass: 'text-rose-700 dark:text-rose-400',
      };
    default:
      return {
        label: 'Pendente',
        toneClass: 'text-amber-700 dark:text-amber-400',
      };
  }
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof KudulaApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function AdminConsoleView() {
  const { user, navigate, pushToast } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [accountScope, setAccountScope] = useState<AdminAccountScope>('real');

  // Tab 1 — Overview
  const [overview, setOverview] = useState<AdminOverviewMetrics | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Tab 2 — Payment Proofs
  const [proofs, setProofs] = useState<AdminPaymentProofRecord[]>([]);
  const [proofsLoading, setProofsLoading] = useState(false);
  const [proofsError, setProofsError] = useState<string | null>(null);
  const [proofStatusFilter, setProofStatusFilter] = useState<PaymentProofStatus | 'all'>('all');
  const [proofSearch, setProofSearch] = useState('');
  const [busyProofId, setBusyProofId] = useState<string | null>(null);
  const [rejectingProofId, setRejectingProofId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [previewProof, setPreviewProof] = useState<AdminPaymentProofRecord | null>(null);

  // Tab 3 — Users & Roles
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [debouncedUserSearch, setDebouncedUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [planModalUser, setPlanModalUser] = useState<AdminUserRecord | null>(null);
  const [modalPlanCode, setModalPlanCode] = useState<
    Exclude<AdminSubscriptionPlanInput, 'free' | 'exam_pass_7d'>
  >('pro');
  const [modalDuration, setModalDuration] = useState<
    Exclude<AdminSubscriptionDuration, 'revoke'>
  >('30d');
  const [modalReason, setModalReason] = useState('');
  const [modalConfirmed, setModalConfirmed] = useState(false);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Tab 4 — Academic Telemetry
  const [telemetry, setTelemetry] = useState<AdminTelemetryOverview | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Tab 6 — Dedicated Contas Demo / Teste (isolated from real KPIs)
  const [demoUsers, setDemoUsers] = useState<AdminUserRecord[]>([]);
  const [demoUsersTotal, setDemoUsersTotal] = useState(0);
  const [demoOrgs, setDemoOrgs] = useState<AdminOrganizationRecord[]>([]);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoSearch, setDemoSearch] = useState('');

  // Security guard: immediately redirect non-admin callers to main Workspace
  useEffect(() => {
    if (user && user.role !== 'admin') {
      navigate('home');
      try {
        window.history.replaceState({}, '', '/');
      } catch {
        // Ignore history errors in restricted frames
      }
    }
  }, [user, navigate]);

  // Debounce user search query & reset pagination back to page 1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = userSearch.trim();
      setDebouncedUserSearch((prev) => {
        if (prev !== next) {
          setUsersPage(1);
        }
        return next;
      });
    }, 240);
    return () => window.clearTimeout(timer);
  }, [userSearch]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const res = await kudulaApi.getAdminOverview(accountScope);
      setOverview(res.data);
    } catch (err) {
      setOverviewError(extractErrorMessage(err, 'Não foi possível carregar as métricas gerais.'));
    } finally {
      setOverviewLoading(false);
    }
  }, [accountScope]);

  const loadProofs = useCallback(async () => {
    setProofsLoading(true);
    setProofsError(null);
    try {
      const res = await kudulaApi.listAdminPaymentProofs(proofStatusFilter);
      setProofs(res.data);
    } catch (err) {
      setProofsError(extractErrorMessage(err, 'Não foi possível carregar os comprovativos.'));
    } finally {
      setProofsLoading(false);
    }
  }, [proofStatusFilter]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const offset = (usersPage - 1) * USERS_PAGE_SIZE;
      const res = await kudulaApi.listAdminUsers({
        search: debouncedUserSearch || undefined,
        role: userRoleFilter,
        scope: accountScope,
        limit: USERS_PAGE_SIZE,
        offset,
      });
      setUsers(res.data.items);
      setUsersTotal(res.data.total);
    } catch (err) {
      setUsersError(extractErrorMessage(err, 'Não foi possível carregar a lista de utilizadores.'));
    } finally {
      setUsersLoading(false);
    }
  }, [debouncedUserSearch, userRoleFilter, accountScope, usersPage]);

  const loadTelemetry = useCallback(async () => {
    setTelemetryLoading(true);
    setTelemetryError(null);
    try {
      const res = await kudulaApi.getAdminTelemetry(accountScope);
      setTelemetry(res.data);
    } catch (err) {
      setTelemetryError(
        extractErrorMessage(err, 'Não foi possível carregar a telemetria académica.'),
      );
    } finally {
      setTelemetryLoading(false);
    }
  }, [accountScope]);

  const loadDemoData = useCallback(async () => {
    setDemoLoading(true);
    setDemoError(null);
    try {
      const [usersRes, orgsRes] = await Promise.all([
        kudulaApi.listAdminUsers({
          search: demoSearch.trim() || undefined,
          scope: 'demo',
          limit: 100,
          offset: 0,
        }),
        kudulaApi.listAdminOrganizations('demo'),
      ]);
      setDemoUsers(usersRes.data.items);
      setDemoUsersTotal(usersRes.data.total);
      setDemoOrgs(orgsRes.data.organizations);
    } catch (err) {
      setDemoError(
        extractErrorMessage(err, 'Não foi possível carregar as contas e organizações demo/teste.'),
      );
    } finally {
      setDemoLoading(false);
    }
  }, [demoSearch]);

  // Initial & scope-change fetches
  useEffect(() => {
    if (user?.role !== 'admin') return;
    loadOverview();
  }, [user?.role, loadOverview]);

  useEffect(() => {
    if (user?.role !== 'admin' || activeTab !== 'payments') return;
    loadProofs();
  }, [user?.role, activeTab, loadProofs]);

  useEffect(() => {
    if (user?.role !== 'admin' || activeTab !== 'users') return;
    loadUsers();
  }, [user?.role, activeTab, loadUsers]);

  useEffect(() => {
    if (user?.role !== 'admin' || activeTab !== 'telemetry') return;
    loadTelemetry();
  }, [user?.role, activeTab, loadTelemetry]);

  useEffect(() => {
    if (user?.role !== 'admin' || activeTab !== 'demo') return;
    loadDemoData();
  }, [user?.role, activeTab, loadDemoData]);

  const [orgsRefreshSignal, setOrgsRefreshSignal] = useState(0);

  const handleRefreshActive = useCallback(() => {
    loadOverview();
    if (activeTab === 'payments') loadProofs();
    if (activeTab === 'users') loadUsers();
    if (activeTab === 'organizations') setOrgsRefreshSignal((n) => n + 1);
    if (activeTab === 'telemetry') loadTelemetry();
    if (activeTab === 'demo') loadDemoData();
  }, [activeTab, loadOverview, loadProofs, loadUsers, loadTelemetry, loadDemoData]);

  const handleApproveProof = useCallback(
    async (proof: AdminPaymentProofRecord) => {
      setBusyProofId(proof.id);
      try {
        const res = await kudulaApi.approveAdminPaymentProof(proof.id);
        setProofs((prev) => prev.map((item) => (item.id === proof.id ? res.data : item)));
        pushToast({
          tone: 'success',
          title: 'Pagamento aprovado e plano activado',
          description: `${proof.userName} · ${proof.planName} (${formatKz(proof.amountKz)})`,
        });
        loadOverview();
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Falha ao aprovar comprovativo',
          description: extractErrorMessage(err, 'Tente novamente dentro de instantes.'),
        });
      } finally {
        setBusyProofId(null);
      }
    },
    [pushToast, loadOverview],
  );

  const handleRejectProof = useCallback(
    async (proof: AdminPaymentProofRecord) => {
      setBusyProofId(proof.id);
      try {
        const res = await kudulaApi.rejectAdminPaymentProof(
          proof.id,
          rejectReason.trim() || undefined,
        );
        setProofs((prev) => prev.map((item) => (item.id === proof.id ? res.data : item)));
        setRejectingProofId(null);
        setRejectReason('');
        pushToast({
          tone: 'warning',
          title: 'Comprovativo rejeitado',
          description: `Acesso provisório revogado para ${proof.userName}.`,
        });
        loadOverview();
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Falha ao rejeitar comprovativo',
          description: extractErrorMessage(err, 'Tente novamente dentro de instantes.'),
        });
      } finally {
        setBusyProofId(null);
      }
    },
    [rejectReason, pushToast, loadOverview],
  );

  const handleUpdateUserRole = useCallback(
    async (target: AdminUserRecord, nextRole: UserRole) => {
      if (target.role === nextRole) return;
      setBusyUserId(target.id);
      try {
        const res = await kudulaApi.updateAdminUserRole(target.id, nextRole);
        setUsers((prev) => prev.map((u) => (u.id === target.id ? res.data : u)));
        pushToast({
          tone: 'success',
          title: 'Perfil actualizado',
          description: `${target.name} agora tem o perfil "${nextRole}".`,
        });
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível alterar o perfil',
          description: extractErrorMessage(err, 'Verifique as permissões e tente novamente.'),
        });
      } finally {
        setBusyUserId(null);
      }
    },
    [pushToast],
  );

  const handleGrantSubscription = useCallback(
    async (target: AdminUserRecord, days: 7 | 30) => {
      setBusyUserId(target.id);
      try {
        const planCode = days === 7 ? 'pass_7d' : 'pro';
        const duration = days === 7 ? '7d' : '30d';
        const res = await kudulaApi.grantAdminUserSubscription(target.id, {
          planCode,
          duration,
          days,
          reason:
            days === 7
              ? 'Oferta rápida (+7 dias — Passe Intensivo 7 Dias)'
              : 'Oferta rápida (+30 dias — Plano Pro)',
        });
        setUsers((prev) => prev.map((u) => (u.id === target.id ? res.data : u)));
        pushToast({
          tone: 'success',
          title: `Subscrição estendida (+${days} dias)`,
          description: `${target.name} · ${formatPlanShortLabel(res.data.planCode)} até ${formatNumericDate(res.data.planExpiresAt)}`,
        });
        loadOverview();
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Falha ao atribuir subscrição',
          description: extractErrorMessage(err, 'Não foi possível estender a subscrição.'),
        });
      } finally {
        setBusyUserId(null);
      }
    },
    [pushToast, loadOverview],
  );

  const openPlanModal = useCallback((target: AdminUserRecord) => {
    const initialPlan: Exclude<AdminSubscriptionPlanInput, 'free' | 'exam_pass_7d'> =
      target.planCode === 'premium'
        ? 'premium'
        : target.planCode === 'pro'
          ? 'pro'
          : target.planCode === 'essential'
            ? 'essential'
            : target.planCode === 'exam_pass_7d'
              ? 'pass_7d'
              : target.role === 'admin'
                ? 'premium'
                : 'pro';
    setPlanModalUser(target);
    setModalPlanCode(initialPlan);
    setModalDuration(target.isUnlimited ? 'unlimited' : '30d');
    setModalReason('');
    setModalConfirmed(false);
    setModalError(null);
  }, []);

  const closePlanModal = useCallback(() => {
    if (modalSubmitting) return;
    setPlanModalUser(null);
    setModalError(null);
  }, [modalSubmitting]);

  const handleSubmitManagedPlan = useCallback(async () => {
    if (!planModalUser) return;
    const trimmedReason = modalReason.trim();
    const isElevated = modalPlanCode === 'premium' || modalDuration === 'unlimited';

    if (trimmedReason.length < 5) {
      setModalError('Indique um motivo claro com pelo menos 5 caracteres para o registo de auditoria.');
      return;
    }
    if (isElevated && !modalConfirmed) {
      setModalError(
        'Confirme a caixa de autorização administrativa para atribuir o plano Premium ou acesso Ilimitado.',
      );
      return;
    }

    setModalSubmitting(true);
    setModalError(null);
    try {
      const res = await kudulaApi.grantAdminUserSubscription(planModalUser.id, {
        planCode: modalPlanCode,
        duration: modalDuration,
        reason: trimmedReason,
        confirmed: modalConfirmed,
      });
      setUsers((prev) => prev.map((u) => (u.id === planModalUser.id ? res.data : u)));
      const shortPlan = formatPlanShortLabel(res.data.planCode);
      pushToast({
        tone: 'success',
        title: res.data.isUnlimited
          ? `${shortPlan} · Acesso Ilimitado atribuído`
          : `Plano ${shortPlan} atribuído com sucesso`,
        description: res.data.isUnlimited
          ? `${planModalUser.name} tem agora acesso vitalício auditado.`
          : `${planModalUser.name} · Ativo até ${formatNumericDate(res.data.planExpiresAt)}`,
      });
      setPlanModalUser(null);
      loadOverview();
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Não foi possível guardar a alteração do plano.'));
    } finally {
      setModalSubmitting(false);
    }
  }, [planModalUser, modalPlanCode, modalDuration, modalReason, modalConfirmed, pushToast, loadOverview]);

  const handleRevokeManagedPlan = useCallback(async () => {
    if (!planModalUser) return;
    const trimmedReason =
      modalReason.trim().length >= 5
        ? modalReason.trim()
        : 'Revogação administrativa — regresso ao plano Gratuito (free).';

    setModalSubmitting(true);
    setModalError(null);
    try {
      const res = await kudulaApi.grantAdminUserSubscription(planModalUser.id, {
        planCode: 'free',
        duration: 'revoke',
        reason: trimmedReason,
      });
      setUsers((prev) => prev.map((u) => (u.id === planModalUser.id ? res.data : u)));
      pushToast({
        tone: 'warning',
        title: 'Plano revogado — regresso ao Gratuito',
        description: `${planModalUser.name} foi reposto para o plano Gratuito (free) com registo em auditoria.`,
      });
      setPlanModalUser(null);
      loadOverview();
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Não foi possível revogar a subscrição.'));
    } finally {
      setModalSubmitting(false);
    }
  }, [planModalUser, modalReason, pushToast, loadOverview]);

  const handleExportCsv = useCallback(async () => {
    setExportingCsv(true);
    try {
      await kudulaApi.downloadAdminTelemetryCsv(accountScope);
      pushToast({
        tone: 'success',
        title: 'Relatório CSV exportado',
        description: 'Ficheiro pronto para apresentação a investidores e auditoria.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao exportar CSV',
        description: extractErrorMessage(err, 'Tente novamente dentro de instantes.'),
      });
    } finally {
      setExportingCsv(false);
    }
  }, [accountScope, pushToast]);

  const filteredProofs = useMemo(() => {
    const q = proofSearch.trim().toLowerCase();
    return proofs.filter((item) => {
      const isDemo = isDemoOrTestClientAccount(item.userEmail, item.userId);
      if (accountScope === 'real' && isDemo) return false;
      if (accountScope === 'demo' && !isDemo) return false;
      if (!q) return true;
      return (
        item.userName.toLowerCase().includes(q) ||
        item.userEmail.toLowerCase().includes(q) ||
        item.referenceCode.toLowerCase().includes(q) ||
        item.planName.toLowerCase().includes(q)
      );
    });
  }, [proofs, proofSearch, accountScope]);

  if (!user || user.role !== 'admin') {
    return null;
  }

  const maxDailySignup = Math.max(
    1,
    ...(overview?.dailySignups7d.map((d) => d.count) ?? [1]),
  );

  const maxDisciplineCount = Math.max(
    1,
    ...(telemetry?.topDisciplines.map((d) => d.count) ?? [1]),
  );

  const tabs: Array<{ id: AdminTabId; label: string; icon: React.ReactNode; count?: number }> = [
    { id: 'overview', label: 'Visão Geral', icon: <BarChart3 className="h-4 w-4" /> },
    {
      id: 'payments',
      label: 'Validação de Pagamentos',
      icon: <CreditCard className="h-4 w-4" />,
      count: overview?.pendingProofsCount ?? 0,
    },
    { id: 'users', label: 'Utilizadores & Roles', icon: <Users className="h-4 w-4" /> },
    { id: 'organizations', label: 'Organizações & B2B', icon: <Building2 className="h-4 w-4" /> },
    { id: 'telemetry', label: 'Telemetria Académica', icon: <Activity className="h-4 w-4" /> },
    {
      id: 'demo',
      label: 'Contas Demo / Teste',
      icon: <FlaskConical className="h-4 w-4" />,
      count: overview?.testUsersCount ?? 0,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Header Strip */}
      <div className="flex flex-col gap-4 border-b border-[var(--color-border-default)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>Kudula Learning Studio</span>
            <span>·</span>
            <span className="font-mono">Rota /admin</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Admin Console
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Métricas reais para pitch, validação Multicaixa Express, gestão de perfis e telemetria académica.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Real vs Demo/Test account scope toggle */}
          <div
            role="group"
            aria-label="Âmbito de utilizadores"
            className="inline-flex rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => {
                setAccountScope('real');
                setUsersPage(1);
                if (activeTab === 'demo') setActiveTab('overview');
              }}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                accountScope === 'real' && activeTab !== 'demo'
                  ? 'bg-[var(--color-action-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              Contas reais
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('demo');
              }}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                activeTab === 'demo' || accountScope === 'demo'
                  ? 'bg-amber-600 text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              Contas Demo / Teste
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountScope('all');
                setUsersPage(1);
                if (activeTab === 'demo') setActiveTab('users');
              }}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                accountScope === 'all' && activeTab !== 'demo'
                  ? 'bg-[var(--color-action-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              Todas
            </button>
          </div>

          <button
            type="button"
            onClick={handleRefreshActive}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>

          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workspace
          </button>
        </div>
      </div>

      {/* Navigation Bar */}
      <nav
        aria-label="Secções do Admin Console"
        className="mt-4 flex items-center gap-1 overflow-x-auto border-b border-[var(--color-border-default)]"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'border-[var(--color-action-primary)] text-[var(--color-text-primary)]'
                  : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="font-mono text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* =================================================================== */}
      {/* TAB 1 — VISÃO GERAL (MÉTRICAS EM TEMPO REAL PARA PITCH)             */}
      {/* =================================================================== */}
      {activeTab === 'overview' && (
        <section className="mt-6 space-y-6">
          {overviewError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {overviewError}
            </div>
          )}

          {/* Primary KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Utilizadores Registados"
              value={overviewLoading ? '—' : formatNumber(overview?.totalUsers ?? 0)}
              subline={
                overview
                  ? `+${formatNumber(overview.newUsersLast7Days)} últimos 7 dias · ${formatNumber(overview.testUsersCount)} demo/teste isoladas`
                  : 'A carregar public.users...'
              }
              icon={<Users className="h-4 w-4 text-[var(--color-text-muted)]" />}
            />
            <KpiCard
              label="Receita Total Confirmada"
              value={overviewLoading ? '—' : formatKz(overview?.confirmedRevenueKz ?? 0)}
              subline={
                overview
                  ? `${formatNumber(overview.activeSubscriptionsCount)} subscrições activas · ${formatNumber(overview.pendingProofsCount)} pendentes`
                  : 'A carregar subscrições...'
              }
              icon={<CreditCard className="h-4 w-4 text-[var(--color-text-muted)]" />}
            />
            <KpiCard
              label="Documentos & Sebentas"
              value={overviewLoading ? '—' : formatNumber(overview?.totalDocuments ?? 0)}
              subline="Ficheiros indexados em public.documents"
              icon={<FileText className="h-4 w-4 text-[var(--color-text-muted)]" />}
            />
            <KpiCard
              label="Gerações Modo Exame"
              value={overviewLoading ? '—' : formatNumber(overview?.examModeGenerations ?? 0)}
              subline={
                overview
                  ? `${formatNumber(overview.studioSessionsCount)} sessões Studio · ${formatNumber(overview.telemetryEventsCount)} eventos`
                  : 'A carregar actividade...'
              }
              icon={<Activity className="h-4 w-4 text-[var(--color-text-muted)]" />}
            />
          </div>

          {/* Pending Payment Alert Bar (when pending > 0) */}
          {overview && overview.pendingProofsCount > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-500/35 bg-amber-500/8 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-[var(--color-text-primary)]">
                <span className="font-semibold tabular-nums">
                  {overview.pendingProofsCount}{' '}
                  {overview.pendingProofsCount === 1
                    ? 'comprovativo Multicaixa Express pendente'
                    : 'comprovativos Multicaixa Express pendentes'}
                </span>
                <span className="ml-2 text-xs text-[var(--color-text-secondary)]">
                  Aguardam confirmação para activar a validade completa do plano.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-action-primary-hover)] cursor-pointer"
              >
                Rever comprovativos
              </button>
            </div>
          )}

          {/* Breakdown Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Plan Distribution & Revenue */}
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    Subscrições Activas & Receita por Plano
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    Consolidação de public.user_subscriptions e comprovativos aprovados.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {overview ? formatDateTime(overview.generatedAt) : ''}
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border-default)] text-xs font-medium text-[var(--color-text-muted)]">
                      <th className="py-2 pr-4">Plano</th>
                      <th className="py-2 px-3 text-right">Activos</th>
                      <th className="py-2 pl-3 text-right">Receita Confirmada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-default)]">
                    {(overview?.planBreakdown ?? []).map((row) => (
                      <tr key={row.planCode} className="h-11">
                        <td className="py-2 pr-4 font-medium text-[var(--color-text-primary)]">
                          {row.planName}
                          <span className="ml-2 font-mono text-[11px] text-[var(--color-text-muted)]">
                            {row.planCode}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-xs tabular-nums text-[var(--color-text-primary)]">
                          {formatNumber(row.activeCount)}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {formatKz(row.revenueKz)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 7-Day Registration Momentum */}
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 lg:col-span-5">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Novos Registos — Últimos 7 Dias
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Crescimento diário em public.users ({accountScope === 'all' ? 'todas as contas' : accountScope === 'demo' ? 'contas demo/teste' : 'contas reais'}).
              </p>

              <div className="mt-4 space-y-2.5">
                {overviewLoading ? (
                  <p className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                    A carregar série temporal...
                  </p>
                ) : (overview?.dailySignups7d ?? []).length === 0 ? (
                  <p className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                    Sem registos nos últimos 7 dias.
                  </p>
                ) : (
                  (overview?.dailySignups7d ?? []).map((pt) => {
                    const widthPct = Math.max(4, Math.round((pt.count / maxDailySignup) * 100));
                    return (
                      <div key={pt.date} className="grid grid-cols-[52px_1fr_40px] items-center gap-3 text-xs">
                        <span className="font-mono text-[var(--color-text-muted)] tabular-nums">
                          {formatDayLabel(pt.date)}
                        </span>
                        <div className="h-2.5 w-full overflow-hidden rounded-sm bg-[var(--color-bg-subtle)]">
                          <div
                            className="h-full rounded-sm bg-[var(--color-action-primary)] transition-all"
                            style={{ width: `${pt.count > 0 ? widthPct : 0}%` }}
                          />
                        </div>
                        <span className="text-right font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
                          {formatNumber(pt.count)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 2 — VALIDAÇÃO DE PAGAMENTOS (PAYMENT_PROOFS & SUBSCRIPTIONS)    */}
      {/* =================================================================== */}
      {activeTab === 'payments' && (
        <section className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Todos (pendentes 1.º)' },
                  { id: 'pending_verification', label: 'Pendentes' },
                  { id: 'approved', label: 'Aprovados' },
                  { id: 'rejected', label: 'Rejeitados' },
                ] as Array<{ id: PaymentProofStatus | 'all'; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProofStatusFilter(opt.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    proofStatusFilter === opt.id
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-white'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="search"
                value={proofSearch}
                onChange={(e) => setProofSearch(e.target.value)}
                placeholder="Filtrar por nome, email ou ref..."
                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>
          </div>

          {proofsError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {proofsError}
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-xs font-medium text-[var(--color-text-muted)]">
                    <th className="px-4 py-3">Utilizador</th>
                    <th className="px-3 py-3">Plano</th>
                    <th className="px-3 py-3 text-right">Montante</th>
                    <th className="px-3 py-3">Referência</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="px-3 py-3">Comprovativo</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-default)]">
                  {proofsLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                        A carregar comprovativos Multicaixa Express...
                      </td>
                    </tr>
                  ) : filteredProofs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                        Nenhum comprovativo encontrado para este filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredProofs.map((proof) => {
                      const statusInfo = proofStatusMeta(proof.status);
                      const isBusy = busyProofId === proof.id;
                      const isRejectOpen = rejectingProofId === proof.id;

                      return (
                        <React.Fragment key={proof.id}>
                          <tr className="align-middle hover:bg-[var(--color-bg-subtle)]/35">
                            <td className="px-4 py-3">
                              <div className="font-medium text-[var(--color-text-primary)]">
                                {proof.userName}
                              </div>
                              <div className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                                {proof.userEmail}
                                {proof.payerPhone ? ` · ${proof.payerPhone}` : ''}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="text-xs font-medium text-[var(--color-text-primary)]">
                                {proof.planName}
                                <span className="ml-1.5 font-mono text-[11px] font-normal text-[var(--color-text-muted)]">
                                  · {proof.planId}
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                                {formatDateTime(proof.createdAt)}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--color-text-primary)]">
                              {formatKz(proof.amountKz)}
                            </td>
                            <td className="px-3 py-3 font-mono text-xs text-[var(--color-text-primary)]">
                              {proof.referenceCode}
                            </td>
                            <td className="px-3 py-3">
                              <span className={`text-xs font-semibold ${statusInfo.toneClass}`}>
                                {statusInfo.label}
                              </span>
                              {proof.rejectionReason && (
                                <p className="mt-0.5 max-w-[180px] truncate text-[11px] text-[var(--color-text-muted)]">
                                  {proof.rejectionReason}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setPreviewProof(proof)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Ver talão
                                </button>
                                <a
                                  href={kudulaApi.getPaymentProofFileUrl(proof.id)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                                  title="Abrir ficheiro numa nova aba"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {proof.status !== 'approved' ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleApproveProof(proof)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {isBusy ? 'A processar...' : 'Aprovar & Activar Plano'}
                                  </button>
                                  {proof.status === 'pending_verification' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setRejectingProofId(isRejectOpen ? null : proof.id);
                                        setRejectReason('');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      Rejeitar
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                                  Válido até {formatShortDate(proof.expiresAt)}
                                </span>
                              )}
                            </td>
                          </tr>

                          {isRejectOpen && (
                            <tr className="bg-rose-500/5">
                              <td colSpan={7} className="px-4 py-3">
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                  <input
                                    type="text"
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    maxLength={280}
                                    placeholder="Motivo opcional da rejeição (ex.: referência não localizada no extrato)..."
                                    className="flex-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-rose-500 focus:outline-none"
                                  />
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleRejectProof(proof)}
                                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                                    >
                                      Confirmar Rejeição
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectingProofId(null);
                                        setRejectReason('');
                                      }}
                                      className="rounded-lg border border-[var(--color-border-default)] px-2.5 py-1.5 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 3 — GESTÃO DE UTILIZADORES & ROLES (PUBLIC.USERS)               */}
      {/* =================================================================== */}
      {activeTab === 'users' && (
        <section className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Pesquisar por nome, email ou telefone..."
                  className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>

              <select
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value);
                  setUsersPage(1);
                }}
                aria-label="Filtrar por role"
                className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="all">Todos os perfis</option>
                <option value="student">Estudante (student)</option>
                <option value="teacher">Professor (teacher)</option>
                <option value="researcher">Investigador (researcher)</option>
                <option value="admin">Administrador (admin)</option>
              </select>
            </div>

            <div className="font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
              {formatNumber(usersTotal)} {usersTotal === 1 ? 'utilizador' : 'utilizadores'}
            </div>
          </div>

          {usersError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {usersError}
            </div>
          )}

          {(() => {
            const totalUserPages = Math.max(1, Math.ceil(usersTotal / USERS_PAGE_SIZE));
            const safeUserPage = Math.min(usersPage, totalUserPages);
            const rangeStart = usersTotal === 0 ? 0 : (safeUserPage - 1) * USERS_PAGE_SIZE + 1;
            const rangeEnd =
              usersTotal === 0 ? 0 : Math.min(usersTotal, rangeStart + users.length - 1);
            const paginationItems = buildPaginationItems(safeUserPage, totalUserPages);

            return (
              <div className="overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-xs font-medium text-[var(--color-text-muted)]">
                        <th className="min-w-[260px] whitespace-nowrap px-4 py-2.5">
                          Membro / Utilizador
                        </th>
                        <th className="whitespace-nowrap px-3 py-2.5">Contacto</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Perfil (Role)</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Subscrição</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">Docs</th>
                        <th className="whitespace-nowrap px-4 py-2.5 text-right">
                          Oferta / Extensão
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-default)]">
                      {usersLoading ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]"
                          >
                            A carregar utilizadores de public.users...
                          </td>
                        </tr>
                      ) : users.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]"
                          >
                            Nenhum utilizador corresponde aos filtros actuais.
                          </td>
                        </tr>
                      ) : (
                        users.map((row) => {
                          const isSelf = row.id === user.id;
                          const isBusy = busyUserId === row.id;
                          const subMeta = planStatusMeta(row.planStatus);
                          const memberTag =
                            row.memberNumber !== null
                              ? `#${String(row.memberNumber).padStart(4, '0')}`
                              : '—';

                          return (
                            <tr
                              key={row.id}
                              className="align-middle hover:bg-[var(--color-bg-subtle)]/35"
                            >
                              <td className="min-w-[260px] max-w-[340px] px-4 py-2.5">
                                <div className="flex items-center gap-2 whitespace-nowrap font-medium text-[var(--color-text-primary)]">
                                  <span className="shrink-0 rounded bg-[var(--color-action-primary)]/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--color-action-primary)]">
                                    {memberTag}
                                  </span>
                                  <span className="min-w-0 truncate text-xs font-semibold" title={row.name}>
                                    {row.name}
                                  </span>
                                  {isSelf && (
                                    <span className="shrink-0 text-[11px] font-normal text-[var(--color-text-muted)]">
                                      (tu)
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  <span>{row.id}</span>
                                  <span>·</span>
                                  <span>{formatNumericDate(row.createdAt)}</span>
                                </div>
                              </td>
                              <td className="max-w-[240px] whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">
                                <div className="truncate" title={row.email}>
                                  {row.email}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                                  {row.phone || 'Sem telefone'}
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5">
                                <select
                                  value={row.role === 'educator' ? 'teacher' : row.role}
                                  disabled={isSelf || isBusy}
                                  onChange={(e) =>
                                    handleUpdateUserRole(row, e.target.value as UserRole)
                                  }
                                  aria-label={`Alterar perfil de ${row.name}`}
                                  className="h-8 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2 text-xs font-medium text-[var(--color-text-primary)] disabled:opacity-60 focus:border-[var(--color-action-primary)] focus:outline-none"
                                >
                                  {ROLE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5">
                                {(() => {
                                  const shortLabel = formatPlanShortLabel(row.planCode);
                                  const isLifetime =
                                    row.isUnlimited ||
                                    (row.planStatus === 'active' &&
                                      row.planCode !== 'free' &&
                                      !row.planExpiresAt);

                                  if (isLifetime) {
                                    return (
                                      <div>
                                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-500/40 bg-amber-500/12 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                                          <Crown className="h-3 w-3 shrink-0" />
                                          <span>{shortLabel} · Ilimitado</span>
                                        </span>
                                        <div className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                                          Acesso vitalício
                                          {row.subscriptionSource === 'admin_grant' &&
                                            ' · Oferta Admin'}
                                        </div>
                                      </div>
                                    );
                                  }

                                  return (
                                    <div>
                                      <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                                        {shortLabel}
                                      </div>
                                      <div className="mt-0.5 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                                        <span className={`font-semibold ${subMeta.toneClass}`}>
                                          {subMeta.label}
                                        </span>
                                        {row.planExpiresAt &&
                                          ` · até ${formatNumericDate(row.planExpiresAt)}`}
                                        {row.subscriptionSource === 'admin_grant' &&
                                          ' · Oferta Admin'}
                                      </div>
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--color-text-primary)]">
                                {formatNumber(row.documentsCount)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-2.5 text-right">
                                <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleGrantSubscription(row, 7)}
                                    title="Atribuir ou estender +7 dias (Passe Intensivo 7 Dias)"
                                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                                  >
                                    <Gift className="h-3 w-3 shrink-0" />
                                    <span>+7d</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleGrantSubscription(row, 30)}
                                    title="Atribuir ou estender +30 dias (Plano Pro)"
                                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                                  >
                                    <Gift className="h-3 w-3 shrink-0" />
                                    <span>+30d</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openPlanModal(row)}
                                    title="Gerir plano completo (Essential, Pro, Premium, Vitalício ou Revogar)"
                                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--color-action-primary)]/40 bg-[var(--color-action-primary)]/8 px-2.5 text-xs font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-action-primary)] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                                  >
                                    <Crown className="h-3 w-3 shrink-0" />
                                    <span>Gerir Plano</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Fixed 25-row Pagination Footer */}
                {usersTotal > 0 && (
                  <div className="flex flex-col gap-3 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs text-[var(--color-text-secondary)] tabular-nums">
                      A mostrar{' '}
                      <span className="font-semibold text-[var(--color-text-primary)]">
                        {formatNumber(rangeStart)}–{formatNumber(rangeEnd)}
                      </span>{' '}
                      de{' '}
                      <span className="font-semibold text-[var(--color-text-primary)]">
                        {formatNumber(usersTotal)}
                      </span>{' '}
                      {usersTotal === 1 ? 'utilizador' : 'utilizadores'}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="mr-1 font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
                        Página {safeUserPage} de {totalUserPages}
                      </span>

                      <button
                        type="button"
                        disabled={usersLoading || safeUserPage <= 1}
                        onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                        className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-45 cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>Anterior</span>
                      </button>

                      <div className="inline-flex items-center gap-1">
                        {paginationItems.map((item, idx) =>
                          item === 'ellipsis' ? (
                            <span
                              key={`ellipsis-${idx}`}
                              className="px-1.5 font-mono text-xs text-[var(--color-text-muted)]"
                            >
                              …
                            </span>
                          ) : (
                            <button
                              key={item}
                              type="button"
                              disabled={usersLoading}
                              onClick={() => setUsersPage(item)}
                              aria-current={item === safeUserPage ? 'page' : undefined}
                              className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border px-2 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                                item === safeUserPage
                                  ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-white'
                                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-text-primary)]'
                              }`}
                            >
                              {item}
                            </button>
                          ),
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={usersLoading || safeUserPage >= totalUserPages}
                        onClick={() => setUsersPage((p) => Math.min(totalUserPages, p + 1))}
                        className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-45 cursor-pointer"
                      >
                        <span>Seguinte</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 4 — TELEMETRIA ACADÉMICA (EVENTS, LESSON PROGRESS & CSV EXPORT) */}
      {/* =================================================================== */}
      {activeTab === 'telemetry' && (
        <section className="mt-6 space-y-6">
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--color-text-secondary)]">
              <span>
                Eventos registados:{' '}
                <strong className="font-mono text-sm tabular-nums text-[var(--color-text-primary)]">
                  {telemetryLoading ? '—' : formatNumber(telemetry?.totalEvents ?? 0)}
                </strong>
              </span>
              <span>·</span>
              <span>
                Lições acompanhadas:{' '}
                <strong className="font-mono text-sm tabular-nums text-[var(--color-text-primary)]">
                  {telemetryLoading ? '—' : formatNumber(telemetry?.totalLessonsTracked ?? 0)}
                </strong>
              </span>
              <span>·</span>
              <span>
                Concluídas:{' '}
                <strong className="font-mono text-sm tabular-nums text-[var(--color-text-primary)]">
                  {telemetryLoading ? '—' : formatNumber(telemetry?.completedLessonsCount ?? 0)}
                </strong>
              </span>
              <span>·</span>
              <span>
                Média Quizzes:{' '}
                <strong className="font-mono text-sm tabular-nums text-[var(--color-text-primary)]">
                  {telemetryLoading
                    ? '—'
                    : telemetry?.averageQuizScore !== null &&
                        telemetry?.averageQuizScore !== undefined
                      ? `${telemetry.averageQuizScore}%`
                      : 'N/D'}
                </strong>
              </span>
            </div>

            <button
              type="button"
              disabled={exportingCsv}
              onClick={handleExportCsv}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--color-action-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingCsv ? 'A gerar CSV...' : 'Exportar Relatório CSV'}
            </button>
          </div>

          {telemetryError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {telemetryError}
            </div>
          )}

          {/* Top Disciplines & Topics */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Top Disciplinas (Sebentas & Documentos)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Distribuição de documentos carregados por disciplina académica.
              </p>
              <div className="mt-4 space-y-2.5">
                {telemetryLoading ? (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                    A carregar disciplinas...
                  </p>
                ) : (telemetry?.topDisciplines ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                    Sem documentos registados neste âmbito.
                  </p>
                ) : (
                  (telemetry?.topDisciplines ?? []).map((item) => {
                    const widthPct = Math.max(6, Math.round((item.count / maxDisciplineCount) * 100));
                    return (
                      <div key={item.label} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[var(--color-text-primary)]">
                            {item.label}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--color-text-muted)]">
                            {formatNumber(item.count)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-sm bg-[var(--color-bg-subtle)]">
                          <div
                            className="h-full rounded-sm bg-[var(--color-action-primary)]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Tópicos Gerados & Tipos de Eventos
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Cursos/tópicos mais estudados e principais interações registadas.
              </p>

              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Top Tópicos de Cursos
                  </h3>
                  {(telemetry?.topTopics ?? []).length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                      Nenhum curso gerado neste âmbito.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[var(--color-border-default)] text-xs">
                      {(telemetry?.topTopics ?? []).map((t) => (
                        <li key={t.label} className="flex items-center justify-between py-1.5">
                          <span className="truncate pr-3 text-[var(--color-text-primary)]">
                            {t.label}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--color-text-muted)]">
                            {formatNumber(t.count)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Tipos de Eventos
                  </h3>
                  {(telemetry?.eventTypeBreakdown ?? []).length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                      Sem eventos registados em learning_telemetry_events.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[var(--color-border-default)] text-xs">
                      {(telemetry?.eventTypeBreakdown ?? []).map((ev) => (
                        <li key={ev.eventType} className="flex items-center justify-between py-1.5">
                          <span className="text-[var(--color-text-primary)]">
                            {EVENT_TYPE_LABELS[ev.eventType] || ev.eventType}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--color-text-muted)]">
                            {formatNumber(ev.count)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Study Events Table */}
          <div className="overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="border-b border-[var(--color-border-default)] px-4 py-3">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Eventos Mais Recentes de Estudo
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-xs font-medium text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5">Data</th>
                    <th className="px-3 py-2.5">Utilizador</th>
                    <th className="px-3 py-2.5">Evento</th>
                    <th className="px-3 py-2.5">Curso / Lição</th>
                    <th className="px-3 py-2.5 text-right">Pontuação</th>
                    <th className="px-4 py-2.5 text-right">Duração</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-default)]">
                  {telemetryLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                        A carregar telemetria académica...
                      </td>
                    </tr>
                  ) : (telemetry?.recentEvents ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                        Ainda não existem eventos de telemetria registados neste âmbito.
                      </td>
                    </tr>
                  ) : (
                    (telemetry?.recentEvents ?? []).map((ev) => (
                      <tr key={ev.id} className="h-11 hover:bg-[var(--color-bg-subtle)]/35">
                        <td className="px-4 py-2 font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                          {formatDateTime(ev.createdAt)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="text-xs font-medium text-[var(--color-text-primary)]">
                            {ev.userName}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">
                            {ev.userEmail}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs font-medium text-[var(--color-text-primary)]">
                          {EVENT_TYPE_LABELS[ev.eventType] || ev.eventType}
                        </td>
                        <td className="px-3 py-2 text-xs text-[var(--color-text-secondary)]">
                          {ev.courseTitle || ev.lessonTitle
                            ? [ev.courseTitle, ev.lessonTitle].filter(Boolean).join(' · ')
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs tabular-nums text-[var(--color-text-primary)]">
                          {ev.scorePercent !== null ? `${ev.scorePercent}%` : '—'}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
                          {ev.durationSeconds !== null ? `${ev.durationSeconds}s` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 5 — ORGANIZAÇÕES / PILOTOS (CONTROLO MANUAL DE LUGARES & PRAZO) */}
      {/* =================================================================== */}
      {activeTab === 'organizations' && (
        <AdminOrganizationsPanel
          refreshSignal={orgsRefreshSignal}
          accountScope={accountScope}
        />
      )}

      {/* =================================================================== */}
      {/* TAB 6 — CONTAS DEMO / TESTE (ISOLADAS DOS KPIS REAIS)               */}
      {/* =================================================================== */}
      {activeTab === 'demo' && (
        <section className="mt-6 space-y-6">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <FlaskConical className="h-4 w-4 shrink-0" />
                <span>Ambiente Isolado — Contas Demo &amp; Testes Automáticos</span>
              </div>
              <p className="text-[var(--color-text-secondary)]">
                Estes registos (organizações fictícias, contas seed <code>usr_uan_*</code> / <code>@twtwins.ao</code> e contas E2E/G9 com TTL automático de 24h) estão excluídos dos KPIs reais em &ldquo;Contas reais&rdquo;.
              </p>
            </div>
            <div className="relative shrink-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="search"
                value={demoSearch}
                onChange={(e) => setDemoSearch(e.target.value)}
                placeholder="Filtrar contas demo..."
                className="h-9 w-56 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>
          </div>

          {demoError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {demoError}
            </div>
          )}

          {/* Demo Organizations */}
          <div className="overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Organizações Demo ({formatNumber(demoOrgs.length)})
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Instituições fictícias usadas em demonstrações e testes (excluídas dos KPIs B2B reais).
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5 font-medium">Organização</th>
                    <th className="px-3 py-2.5 font-medium">Tipo / Plano</th>
                    <th className="px-3 py-2.5 font-medium">Lugares</th>
                    <th className="px-3 py-2.5 font-medium">Expiração TTL</th>
                    <th className="px-4 py-2.5 font-medium text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-default)]">
                  {demoLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                        A carregar organizações demo...
                      </td>
                    </tr>
                  ) : demoOrgs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                        Nenhuma organização demo encontrada.
                      </td>
                    </tr>
                  ) : (
                    demoOrgs.map((org) => (
                      <tr key={org.id} className="hover:bg-[var(--color-bg-subtle)]/35">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)]">
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              DEMO
                            </span>
                            <span>{org.name}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                            {org.slug} · {org.id}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[var(--color-text-secondary)]">
                          {org.orgType} · <span className="font-mono">{org.planTier}</span>
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--color-text-primary)]">
                          {org.activeSeatsCount} / {org.maxSeats}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                          {org.expiresAt ? formatDateTime(org.expiresAt) : 'Persistente (seed)'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`font-medium ${
                              org.isActive
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[var(--color-text-muted)]'
                            }`}
                          >
                            {org.isActive ? 'Activa' : 'Pausada'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Demo & Automated Test Users */}
          <div className="overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Utilizadores Demo &amp; Teste ({formatNumber(demoUsersTotal)})
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Contas com <code>is_demo = true</code>, IDs <code>usr_uan_*</code>/<code>usr_tw_*</code>, domínios <code>@kudula.ao</code> / <code>@demo.kudula.ao</code> / <code>@test.kudula.ao</code> / <code>@twtwins.ao</code> e scripts <code>gestor.&lt;n&gt;@</code>.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5 font-medium">Utilizador / ID</th>
                    <th className="px-3 py-2.5 font-medium">E-mail</th>
                    <th className="px-3 py-2.5 font-medium">Perfil</th>
                    <th className="px-3 py-2.5 font-medium">Criado em</th>
                    <th className="px-4 py-2.5 font-medium text-right">TTL / Expiração</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-default)]">
                  {demoLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                        A carregar utilizadores demo e de teste...
                      </td>
                    </tr>
                  ) : demoUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                        Nenhuma conta demo ou de teste encontrada.
                      </td>
                    </tr>
                  ) : (
                    demoUsers.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--color-bg-subtle)]/35">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)]">
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              DEMO/TESTE
                            </span>
                            <span>{row.name}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                            {row.id}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[var(--color-text-secondary)]">
                          {row.email}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--color-text-secondary)]">
                          {row.role}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                          {formatDateTime(row.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[11px] text-[var(--color-text-muted)]">
                          {row.expiresAt ? formatDateTime(row.expiresAt) : 'Sem TTL'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Payment Proof Receipt Inline Viewer Modal */}
      {previewProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Visualização do comprovativo Multicaixa Express"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                  Comprovativo · {previewProof.userName} ({previewProof.referenceCode})
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {previewProof.planName} · {formatKz(previewProof.amountKz)} · {previewProof.proofFilename}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={kudulaApi.getPaymentProofFileUrl(previewProof.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewProof(null)}
                  className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  aria-label="Fechar pré-visualização"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[var(--color-bg-canvas)] p-4">
              {previewProof.proofMimeType.startsWith('image/') ? (
                <img
                  src={kudulaApi.getPaymentProofFileUrl(previewProof.id)}
                  alt={`Comprovativo ${previewProof.referenceCode}`}
                  className="mx-auto max-h-[65vh] rounded-lg border border-[var(--color-border-default)] object-contain"
                />
              ) : (
                <iframe
                  src={kudulaApi.getPaymentProofFileUrl(previewProof.id)}
                  title={`Comprovativo ${previewProof.referenceCode}`}
                  className="h-[65vh] w-full rounded-lg border border-[var(--color-border-default)] bg-white"
                />
              )}
            </div>

            {previewProof.status !== 'approved' && (
              <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border-default)] px-4 py-3">
                <button
                  type="button"
                  disabled={busyProofId === previewProof.id}
                  onClick={async () => {
                    await handleApproveProof(previewProof);
                    setPreviewProof(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Aprovar & Activar Plano
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Managed Subscription Assignment & Revocation Modal ("Gerir Plano") */}
      {planModalUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Gerir plano de ${planModalUser.name}`}
        >
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] shadow-xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-default)] px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                  <Crown className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  <span>Atribuição Administrativa Auditada</span>
                </div>
                <h3 className="mt-1 truncate text-base font-semibold text-[var(--color-text-primary)]">
                  Gerir Plano · {planModalUser.name}
                </h3>
                <p className="mt-0.5 truncate text-xs text-[var(--color-text-secondary)]">
                  {planModalUser.email} · Perfil:{' '}
                  <span className="font-mono font-medium">{planModalUser.role}</span> · Atual:{' '}
                  <span className="font-medium text-[var(--color-text-primary)]">
                    {formatPlanShortLabel(planModalUser.planCode)}
                    {planModalUser.isUnlimited
                      ? ' (Ilimitado)'
                      : planModalUser.planExpiresAt
                        ? ` (até ${formatNumericDate(planModalUser.planExpiresAt)})`
                        : ''}
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={modalSubmitting}
                onClick={closePlanModal}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                aria-label="Fechar modal Gerir Plano"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* 1. Plan selector */}
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  1. Seletor de Plano (<span className="font-mono font-normal">plan_code</span>)
                </label>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MANAGE_PLAN_OPTIONS.map((plan) => {
                    const selected = modalPlanCode === plan.code;
                    return (
                      <button
                        key={plan.code}
                        type="button"
                        disabled={modalSubmitting}
                        onClick={() => {
                          setModalPlanCode(plan.code);
                          setModalError(null);
                        }}
                        className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? plan.elevated
                              ? 'border-amber-500 bg-amber-500/10 text-[var(--color-text-primary)]'
                              : 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-text-primary)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:border-[var(--color-text-muted)]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                            {plan.label}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            {plan.code}
                          </span>
                        </div>
                        <span className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                          {plan.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Duration / Modality */}
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  2. Duração / Modalidade de Acesso
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {MANAGE_DURATION_OPTIONS.map((opt) => {
                    const selected = modalDuration === opt.value;
                    const isUnlimitedOpt = opt.value === 'unlimited';
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={modalSubmitting}
                        onClick={() => {
                          setModalDuration(opt.value);
                          setModalError(null);
                        }}
                        className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                          isUnlimitedOpt ? 'col-span-2 sm:col-span-3' : ''
                        } ${
                          selected
                            ? isUnlimitedOpt
                              ? 'border-amber-500 bg-amber-500/12 text-[var(--color-text-primary)]'
                              : 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-text-primary)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:border-[var(--color-text-muted)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
                          {isUnlimitedOpt && <InfinityIcon className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                          {opt.label}
                        </span>
                        <span className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Mandatory Reason */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-plan-reason"
                    className="text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    3. Motivo / Justificação da Concessão{' '}
                    <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      modalReason.trim().length >= 5
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {modalReason.trim().length}/5 mín.
                  </span>
                </div>
                <textarea
                  id="admin-plan-reason"
                  rows={2}
                  maxLength={300}
                  disabled={modalSubmitting}
                  value={modalReason}
                  onChange={(e) => {
                    setModalReason(e.target.value);
                    setModalError(null);
                  }}
                  placeholder="Ex.: Conta Oficial Admin, Embaixador ISPTEC, Parceiro Docente, Compensação de Suporte..."
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[
                    'Conta Oficial Admin',
                    'Embaixador ISPTEC',
                    'Parceiro Docente',
                    'Compensação de Suporte',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={modalSubmitting}
                      onClick={() => {
                        setModalReason(preset);
                        setModalError(null);
                      }}
                      className="rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Elevated privilege warning + mandatory confirmation checkbox */}
              {(modalPlanCode === 'premium' || modalDuration === 'unlimited') && (
                <div className="rounded-lg border border-amber-500/45 bg-amber-500/10 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 text-xs">
                      <p className="font-semibold text-amber-900 dark:text-amber-200">
                        Aviso de Privilégio Elevado — Registo em Auditoria
                      </p>
                      <p className="mt-1 text-amber-900/85 dark:text-amber-200/85">
                        {modalDuration === 'unlimited'
                          ? 'O acesso Ilimitado / Vitalício não possui data de expiração e remove limites operacionais. Destina-se exclusivamente a administradores e embaixadores/parceiros autorizados.'
                          : 'O Plano Premium é o nível máximo da Kudula Learning Studio. Esta atribuição manual ficará registada de forma imutável em admin_audit_logs.'}
                      </p>
                      {modalDuration === 'unlimited' && planModalUser.role !== 'admin' && (
                        <p className="mt-1 font-medium text-amber-900 dark:text-amber-200">
                          Nota: esta conta tem o perfil{' '}
                          <span className="font-mono">{planModalUser.role}</span> (não-admin).
                          Confirme que se trata de um embaixador ou parceiro autorizado.
                        </p>
                      )}
                    </div>
                  </div>

                  <label className="mt-3 flex cursor-pointer items-start gap-2.5 border-t border-amber-500/25 pt-2.5 text-xs text-[var(--color-text-primary)]">
                    <input
                      type="checkbox"
                      checked={modalConfirmed}
                      disabled={modalSubmitting}
                      onChange={(e) => {
                        setModalConfirmed(e.target.checked);
                        setModalError(null);
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-amber-600 accent-amber-600"
                    />
                    <span className="font-medium leading-snug">
                      Confirmo que esta atribuição manual de plano está autorizada pela
                      administração da Kudula.
                    </span>
                  </label>
                </div>
              )}

              {modalError && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {modalError}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col-reverse gap-2 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/35 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={modalSubmitting || planModalUser.planCode === 'free'}
                onClick={handleRevokeManagedPlan}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/8 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-500/15 disabled:opacity-45 dark:text-rose-300 cursor-pointer"
                title="Remove o plano actual ou acesso vitalício e devolve o utilizador ao plano Gratuito"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Revogar / Voltar ao Gratuito (free)
              </button>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={modalSubmitting}
                  onClick={closePlanModal}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={
                    modalSubmitting ||
                    modalReason.trim().length < 5 ||
                    ((modalPlanCode === 'premium' || modalDuration === 'unlimited') &&
                      !modalConfirmed)
                  }
                  onClick={handleSubmitManagedPlan}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--color-action-primary-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {modalSubmitting ? 'A gravar...' : 'Confirmar & Aplicar Plano'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  subline,
  icon,
}: {
  label: string;
  value: string;
  subline: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--color-text-secondary)]">{label}</span>
        {icon}
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)]">
        {value}
      </div>
      <p className="mt-1.5 text-xs text-[var(--color-text-muted)]">{subline}</p>
    </div>
  );
}
