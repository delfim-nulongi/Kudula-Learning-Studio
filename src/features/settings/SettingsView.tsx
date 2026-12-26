import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  Camera,
  Check,
  Columns2,
  Cpu,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Loader2,
  LogOut,
  Minus,
  Monitor,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { KuduDiagnosticsPanel } from '@/src/components/kudu/KuduDiagnosticsPanel';
import { AvatarEditorModal } from '@/src/components/profile/AvatarEditorModal';
import { UserAvatar } from '@/src/components/profile/UserAvatar';
import { AdminPaymentProofsPanel } from '@/src/features/billing/AdminPaymentProofsPanel';
import { KuiSettingsPanel } from '@/src/features/kui/KuiSettingsPanel';
import { SubscriptionHubView } from '@/src/features/settings/subscription/SubscriptionHubView';
import { StudentUniversityAccessCard } from '@/src/features/institutional/StudentUniversityAccessCard';
import { ENABLE_BASIC_EDUCATION } from '@/src/config/features';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import type { SubscriptionSubTab } from '@/src/lib/commercial/types';
import {
  SUPPORTED_LOCALES,
  formatBytes,
  formatNumber,
  getLocaleDisplayName,
  pickLocale,
  translate,
} from '@/src/lib/i18n';
import { useKudu } from '@/src/lib/kudu/kuduContext';
import type { KuduAnimationMode } from '@/src/lib/kudu/types';
import { useApp } from '@/src/stores/appContext';
import type {
  AccountProfileType,
  AgeBand,
  AIHealthCheckResult,
  AIProviderDescriptor,
  AppLocale,
  ThemeMode,
  UserPreferences,
} from '@/src/types/contracts';

type SettingsSection =
  | 'general'
  | 'profile'
  | 'subscription'
  | 'admin-payments'
  | 'intelligence'
  | 'sovereignty'
  | 'tutor'
  | 'diagnostics';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'light',
  locale: 'pt-AO',
  compactDensity: false,
  latexCrisp: true,
  pomodoroAudio: false,
  tutorSocraticLevel: 2,
  focusWindowStart: '09:00',
  focusWindowEnd: '11:30',
  maxInterruptionsPerDoc: 3,
  fsrsTargetRetention: 90,
  dailyNewCards: 12,
  kuduMascotVisible: true,
  kuduAnimationMode: 'full',
  kuduSoundEffects: false,
};

export function SettingsView() {
  const {
    user,
    themeMode,
    setThemeMode,
    locale,
    setLocale,
    t,
    updateProfile,
    updatePreferences,
    workspaces,
    activeWorkspace,
    selectWorkspace,
    createWorkspace,
    documents,
    openThemeValidator,
    openOnboarding,
    replaySplash,
    signOut,
    deleteAccount,
    openLegalDocument,
    pushToast,
    settingsTargetSection,
    clearSettingsTargetSection,
  } = useApp();
  const { isAdmin } = useCommercial();
  const { snapshot: kuduSnapshot, updateKuduPreferences } = useKudu();

  const [section, setSection] = useState<SettingsSection>('general');
  const [subscriptionSubTab, setSubscriptionSubTab] = useState<SubscriptionSubTab>('my-plan');
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  // Right to Erasure (Permanent Account Deletion) confirmation state
  const [deletePanelOpen, setDeletePanelOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Explicit Select-Then-Confirm language state
  const [pendingLocale, setPendingLocale] = useState<AppLocale>(locale);
  const [confirmingLocale, setConfirmingLocale] = useState(false);

  useEffect(() => {
    setPendingLocale(locale);
  }, [locale]);

  useEffect(() => {
    if (!settingsTargetSection) return;
    if (settingsTargetSection === 'intelligence') {
      setSection('intelligence');
      clearSettingsTargetSection();
    } else if (settingsTargetSection === 'profile') {
      setSection('profile');
      clearSettingsTargetSection();
    } else if (
      settingsTargetSection === 'subscription' ||
      settingsTargetSection.startsWith('subscription:')
    ) {
      const requestedTab = settingsTargetSection.split(':')[1] as SubscriptionSubTab | undefined;
      if (
        requestedTab === 'my-plan' ||
        requestedTab === 'plans' ||
        requestedTab === 'usage' ||
        requestedTab === 'payments'
      ) {
        setSubscriptionSubTab(requestedTab);
      } else {
        setSubscriptionSubTab('my-plan');
      }
      setSection('subscription');
      clearSettingsTargetSection();
    } else if (settingsTargetSection === 'admin-payments' && isAdmin) {
      setSection('admin-payments');
      clearSettingsTargetSection();
    }
  }, [settingsTargetSection, clearSettingsTargetSection, isAdmin]);

  // Preferences draft (SCR-94)
  const [prefs, setPrefs] = useState<UserPreferences>({
    ...DEFAULT_PREFS,
    ...(user?.preferences ?? {}),
    theme: themeMode,
    locale,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Profile form draft
  const [nameDraft, setNameDraft] = useState(user?.name ?? '');
  const [phoneDraft, setPhoneDraft] = useState(user?.phone ?? '');
  const [profileTypeDraft, setProfileTypeDraft] = useState<AccountProfileType>(
    user?.profileType ?? 'university',
  );
  const [institutionDraft, setInstitutionDraft] = useState(user?.institution ?? '');
  const [courseDraft, setCourseDraft] = useState(user?.courseOrFocus ?? '');
  const [ageBandDraft, setAgeBandDraft] = useState<AgeBand>(
    user?.safetyProfile?.ageBand ?? 'unspecified',
  );
  const [minorSafeDraft, setMinorSafeDraft] = useState<boolean>(
    user?.safetyProfile?.minorSafeMode ?? false,
  );
  const [guardianEmailDraft, setGuardianEmailDraft] = useState<string>(
    user?.safetyProfile?.guardianContactEmail ?? '',
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // New Workspace form
  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);

  // Export & AI Diagnostics
  const [exporting, setExporting] = useState(false);
  const [providers, setProviders] = useState<AIProviderDescriptor[]>([]);
  const [aiResult, setAiResult] = useState<AIHealthCheckResult | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  useEffect(() => {
    if (!user) return;
    setNameDraft(user.name);
    setPhoneDraft(user.phone ?? '');
    setProfileTypeDraft(user.profileType);
    setInstitutionDraft(user.institution);
    setCourseDraft(user.courseOrFocus ?? '');
    setAgeBandDraft(user.safetyProfile?.ageBand ?? 'unspecified');
    setMinorSafeDraft(Boolean(user.safetyProfile?.minorSafeMode));
    setGuardianEmailDraft(user.safetyProfile?.guardianContactEmail ?? '');
    setPrefs({
      ...DEFAULT_PREFS,
      ...user.preferences,
      theme: themeMode,
      locale,
    });
  }, [user, themeMode, locale]);

  useEffect(() => {
    if (section !== 'diagnostics') return;
    kudulaApi
      .listAIProviders()
      .then((res) => setProviders(res.data))
      .catch(() => {
        // Non-blocking
      });
  }, [section]);

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const initials = user
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'KD';

  const totalStorageBytes = documents.reduce((acc, d) => acc + d.sizeBytes, 0);
  const totalWords = documents.reduce((acc, d) => acc + d.wordCount, 0);
  const hasPendingLocale = pendingLocale !== locale;

  const handleThemePick = (mode: ThemeMode) => {
    setPrefs((p) => ({ ...p, theme: mode }));
    setThemeMode(mode);
  };

  /**
   * Select-only handler: stages the language without applying it until confirmed.
   */
  const handleSelectPendingLocale = (nextLocale: AppLocale) => {
    setPendingLocale(nextLocale);
  };

  /**
   * Explicit confirmation handler: applies language platform-wide & persists to account.
   */
  const handleConfirmLocale = async () => {
    if (!hasPendingLocale || confirmingLocale) return;
    setConfirmingLocale(true);
    try {
      const target = pendingLocale;
      setPrefs((p) => ({ ...p, locale: target }));
      await setLocale(target);
      pushToast({
        tone: 'success',
        title: translate(target, 'settings.languageApplied'),
        description: translate(target, 'settings.languageAppliedDesc', {
          language: getLocaleDisplayName(target),
        }),
      });
    } finally {
      setConfirmingLocale(false);
    }
  };

  const handleCancelPendingLocale = () => {
    setPendingLocale(locale);
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      // Save preferences using active confirmed locale (never silently applying unconfirmed pendingLocale)
      await updatePreferences({ ...prefs, locale });
      pushToast({
        tone: 'success',
        title: t('settings.prefsSaved'),
        description: t('settings.prefsSavedDesc'),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('settings.prefsSaveError'),
        description: err instanceof KudulaApiError ? err.problem.detail : t('errors.generic'),
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleResetDefaults = () => {
    setPrefs({ ...DEFAULT_PREFS, locale });
    setThemeMode(DEFAULT_PREFS.theme);
    pushToast({
      tone: 'info',
      title: t('settings.defaultsRestored'),
      description: t('settings.defaultsRestoredDesc'),
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameDraft.trim().length < 2) {
      pushToast({
        tone: 'warning',
        title: L({ pt: 'Nome demasiado curto', en: 'Name is too short', fr: 'Nom trop court' }),
        description: L({
          pt: 'Indique um nome com pelo menos 2 caracteres.',
          en: 'Enter a name with at least 2 characters.',
          fr: 'Indiquez un nom d’au moins 2 caractères.',
        }),
      });
      return;
    }
    const cleanedGuardian = guardianEmailDraft.trim();
    if (cleanedGuardian && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedGuardian)) {
      pushToast({
        tone: 'warning',
        title: L({
          pt: 'E-mail do encarregado inválido',
          en: 'Invalid guardian email',
          fr: 'E-mail du responsable invalide',
        }),
        description: L({
          pt: 'Introduza um endereço válido ou deixe o campo vazio.',
          en: 'Enter a valid email address or leave the field blank.',
          fr: 'Saisissez une adresse valide ou laissez le champ vide.',
        }),
      });
      return;
    }
    setSavingProfile(true);
    try {
      const enforceMinor = ageBandDraft === 'under_16' || ageBandDraft === '16_to_17';
      await updateProfile({
        name: nameDraft.trim(),
        phone: phoneDraft.trim(),
        profileType: profileTypeDraft,
        institution: institutionDraft.trim() || 'Kudula Core',
        courseOrFocus: courseDraft.trim(),
        safetyProfile: {
          ageBand: ageBandDraft,
          minorSafeMode: enforceMinor ? true : minorSafeDraft,
          guardianContactEmail: cleanedGuardian,
        },
      });
      pushToast({
        tone: 'success',
        title: t('settings.profileSaved'),
        description: L({
          pt: 'Os seus dados pessoais, perfil e preferências de segurança foram guardados.',
          en: 'Your personal details, learning profile, and safety settings have been saved.',
          fr: 'Vos données personnelles, profil et préférences de sécurité ont été enregistrés.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao actualizar perfil',
          en: 'Failed to update profile',
          fr: 'Échec de mise à jour du profil',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : t('errors.generic'),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newWsName.trim().length < 2) return;
    setCreatingWs(true);
    try {
      await createWorkspace({
        name: newWsName.trim(),
        description:
          newWsDesc.trim() ||
          L({
            pt: 'Workspace criado nas definições.',
            en: 'Workspace created from settings.',
            fr: 'Espace de travail créé depuis les paramètres.',
          }),
      });
      setNewWsName('');
      setNewWsDesc('');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao criar workspace',
          en: 'Failed to create workspace',
          fr: 'Erreur lors de la création de l’espace',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : t('errors.generic'),
      });
    } finally {
      setCreatingWs(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const res = await kudulaApi.exportUserData();
      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kudula-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Arquivo exportado em JSON',
          en: 'JSON archive exported',
          fr: 'Archive JSON exportée',
        }),
        description: L({
          pt: 'O resumo do perfil, workspaces e metadados da biblioteca foi descarregado.',
          en: 'Your profile summary, workspaces, and library metadata have been downloaded.',
          fr: 'Votre profil, vos espaces et les métadonnées de la bibliothèque ont été téléchargés.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha na exportação',
          en: 'Export failed',
          fr: 'Échec de l’exportation',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : t('errors.generic'),
      });
    } finally {
      setExporting(false);
    }
  };

  const handleRunAiHealthCheck = async () => {
    setTestingAi(true);
    try {
      const res = await kudulaApi.runAIHealthCheck({ provider: 'gemini' });
      setAiResult(res.data);
      pushToast({
        tone: res.data.reachable ? 'success' : 'warning',
        title: res.data.reachable
          ? L({ pt: 'Ligação IA operacional', en: 'AI connection operational', fr: 'Connexion IA opérationnelle' })
          : L({ pt: 'Diagnóstico concluído', en: 'Diagnostic completed', fr: 'Diagnostic terminé' }),
        description: res.data.summary,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Falha no diagnóstico IA', en: 'AI diagnostic failed', fr: 'Échec du diagnostic IA' }),
        description: err instanceof KudulaApiError ? err.problem.detail : t('errors.generic'),
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleTestRfc9457Error = async () => {
    try {
      await kudulaApi.triggerSampleError();
    } catch (err) {
      if (err instanceof KudulaApiError) {
        pushToast({
          tone: 'error',
          title: `${err.problem.code} (${err.problem.status})`,
          description: `${err.problem.detail} [Req: ${err.problem.requestId}]`,
        });
      }
    }
  };

  const profileBadgeLabel =
    user?.profileType === 'general_education'
      ? t('auth.profile.general')
      : user?.profileType === 'autodidact'
        ? t('auth.profile.autodidact')
        : user?.profileType === 'professional'
          ? t('auth.profile.professional')
          : t('auth.profile.university');

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header & APD Compliance Tag */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
            {t('nav.home')} /{' '}
            <strong className="text-[var(--color-text-primary)]">{t('settings.title')}</strong>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {t('settings.title')}
            </h1>
            <span className="rounded-md bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
              v1.2-f3
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-text-secondary)]">
            {t('settings.subtitle')}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--color-status-success)] shrink-0">
          <ShieldCheck className="h-3.5 w-3.5" />
          {L({
            pt: 'Conformidade Lei n.º 22/11 (APD)',
            en: 'Law 22/11 (APD) Data Compliant',
            fr: 'Conforme Loi 22/11 (APD)',
          })}
        </span>
      </section>

      {/* User Profile Fast Bridge Banner */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setAvatarModalOpen(true)}
            title={L({
              pt: 'Alterar foto do avatar',
              en: 'Change avatar photo',
              fr: "Modifier la photo d'avatar",
            })}
            className="group relative shrink-0 rounded-xl cursor-pointer"
          >
            <UserAvatar user={user} size="lg" rounded="xl" className="shadow-xs" />
            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--color-bg-subtle)] bg-[var(--color-action-primary)] text-[var(--color-action-text)] shadow-xs group-hover:scale-105 transition-transform">
              <Camera className="h-2.5 w-2.5" />
            </span>
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold text-[var(--color-text-primary)]">
                {user?.name ?? 'Kudula User'}
              </h2>
              <span className="rounded bg-[var(--color-bg-container-high)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--color-action-primary)]">
                {profileBadgeLabel}
              </span>
              {user?.institution && (
                <span className="rounded bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--color-text-secondary)]">
                  {user.institution}
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-xs text-[var(--color-text-secondary)]">
              {user?.courseOrFocus || user?.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              openOnboarding(
                user?.onboardingCompleted || user?.onboarding?.status === 'completed'
                  ? 1
                  : undefined,
              )
            }
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {user?.onboardingCompleted || user?.onboarding?.status === 'completed'
                ? L({
                    pt: 'Reconfigurar Perfil / Calibração',
                    en: 'Reconfigure Profile / Calibration',
                    fr: 'Reconfigurer le profil / Calibration',
                  })
                : L({
                    pt: 'Concluir Calibração',
                    en: 'Finish Calibration',
                    fr: 'Terminer la calibration',
                  })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('profile')}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>
              {L({ pt: 'Gerir Perfil', en: 'Manage Profile', fr: 'Gérer le profil' })}
            </span>
          </button>
        </div>
      </section>

      {/* Main 12-Col Settings Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 3-Col Settings Sub-Navigation */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2 space-y-1 shadow-xs">
            {[
              {
                id: 'general' as const,
                title: t('settings.section.general'),
                sub: t('settings.section.generalSub'),
                icon: <Sliders className="h-4 w-4" />,
              },
              {
                id: 'profile' as const,
                title: t('settings.section.profile'),
                sub: t('settings.section.profileSub'),
                icon: <User className="h-4 w-4" />,
              },
              {
                id: 'subscription' as const,
                title: L({
                  pt: 'Plano e Subscrição',
                  en: 'Plan & Subscription',
                  fr: 'Plan et Abonnement',
                }),
                sub: L({
                  pt: 'Planos, consumo e créditos',
                  en: 'Plans, usage & credits',
                  fr: 'Plans, usage et crédits',
                }),
                icon: <CreditCard className="h-4 w-4" />,
              },
              {
                id: 'intelligence' as const,
                title: t('settings.section.intelligence'),
                sub: t('settings.section.intelligenceSub'),
                icon: <Sparkles className="h-4 w-4" />,
              },
              {
                id: 'sovereignty' as const,
                title: t('settings.section.sovereignty'),
                sub: t('settings.section.sovereigntySub'),
                icon: <Shield className="h-4 w-4" />,
              },
              {
                id: 'tutor' as const,
                title: t('settings.section.tutor'),
                sub: t('settings.section.tutorSub'),
                icon: <Brain className="h-4 w-4" />,
              },
              {
                id: 'diagnostics' as const,
                title: t('settings.section.diagnostics'),
                sub: t('settings.section.diagnosticsSub'),
                icon: <Cpu className="h-4 w-4" />,
              },
              ...(isAdmin
                ? [
                    {
                      id: 'admin-payments' as const,
                      title: L({
                        pt: 'Validação Express (Admin)',
                        en: 'Express Validation (Admin)',
                        fr: 'Validation Express (Admin)',
                      }),
                      sub: L({
                        pt: 'Aprovar ou rejeitar comprovativos',
                        en: 'Approve or reject payment proofs',
                        fr: 'Approuver ou rejeter les reçus',
                      }),
                      icon: <ShieldCheck className="h-4 w-4" />,
                    },
                  ]
                : []),
            ].map((nav) => {
              const active = section === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setSection(nav.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--color-bg-container)] text-[var(--color-text-primary)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  <span
                    className={
                      active
                        ? 'text-[var(--color-action-primary)]'
                        : 'text-[var(--color-text-muted)]'
                    }
                  >
                    {nav.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{nav.title}</p>
                    <p className="truncate text-[11px] text-[var(--color-text-muted)]">{nav.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Local Library Storage Summary Card */}
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-status-success)]">
                <span className="h-2 w-2 rounded-full bg-[var(--color-status-success)]" />
                {L({ pt: 'Persistência Local', en: 'Local Persistence', fr: 'Persistance Locale' })}
              </span>
              <span className="font-semibold text-[var(--color-text-primary)] uppercase">
                {t('common.active')}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <strong className="text-[var(--color-text-primary)]">{documents.length}</strong>{' '}
              {t('common.documents')},{' '}
              <strong className="text-[var(--color-text-primary)]">
                {formatNumber(locale, totalWords)}
              </strong>{' '}
              {t('common.words')} ({formatBytes(locale, totalStorageBytes)}).
            </p>
            <button
              type="button"
              onClick={openThemeValidator}
              className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>{t('nav.themeValidator')}</span>
            </button>
          </div>
        </aside>

        {/* Right 9-Col Panel Stack */}
        <div className="lg:col-span-9 space-y-6">
          {/* SECTION 1: GENERAL & ENVIRONMENT */}
          {section === 'general' && (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <Palette className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                      {t('settings.appearanceTitle')}
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {t('settings.appearanceSub')}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {t('shell.statusSaved')}
                </span>
              </div>

              {/* 3-Card Visual Theme Picker */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {t('settings.visualMode')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {[
                    {
                      mode: 'dark' as const,
                      title: 'Obsidian Navy',
                      desc: L({
                        pt: 'Baixa fadiga visual para sessões analíticas prolongadas.',
                        en: 'Low eye strain for extended analytical reading sessions.',
                        fr: 'Faible fatigue visuelle pour les sessions d’analyse prolongées.',
                      }),
                      icon: <Moon className="h-3.5 w-3.5" />,
                      previewClass: 'bg-[#090D16] border-[#1E293B]',
                      dotClass: 'bg-[#38BDF8]',
                    },
                    {
                      mode: 'light' as const,
                      title: L({
                        pt: 'Canónico Claro',
                        en: 'Epistemic Daylight',
                        fr: 'Clair Canonique',
                      }),
                      desc: L({
                        pt: 'Alto contraste diurno para leitura rigorosa de documentos.',
                        en: 'High daytime contrast built for focused academic reading.',
                        fr: 'Haut contraste diurne conçu pour une lecture rigoureuse.',
                      }),
                      icon: <Sun className="h-3.5 w-3.5" />,
                      previewClass: 'bg-[#EFF4FF] border-[#DCE9FF]',
                      dotClass: 'bg-[#006591]',
                    },
                    {
                      mode: 'system' as const,
                      title: L({
                        pt: 'Sincronizar SO',
                        en: 'Sync with OS',
                        fr: 'Synchroniser OS',
                      }),
                      desc: L({
                        pt: 'Transição automática conforme as definições do sistema.',
                        en: 'Automatically matches your operating system theme.',
                        fr: 'S’adapte automatiquement au thème de votre système.',
                      }),
                      icon: <Monitor className="h-3.5 w-3.5" />,
                      previewClass:
                        'bg-gradient-to-r from-[#EFF4FF] via-[#CBD5E1] to-[#090D16] border-[#C6C6CD]',
                      dotClass: 'bg-[#39B8FD]',
                    },
                  ].map((card) => {
                    const selected = prefs.theme === card.mode;
                    return (
                      <button
                        key={card.mode}
                        type="button"
                        onClick={() => handleThemePick(card.mode)}
                        className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                            {card.icon}
                            <span>{card.title}</span>
                          </span>
                          {selected && (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-action-primary)] text-[var(--color-action-text)]">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-3 h-10 rounded-lg border p-2 flex items-center gap-1.5 ${card.previewClass}`}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${card.dotClass}`} />
                          <span className="h-1.5 w-14 rounded-full bg-current opacity-20" />
                        </div>
                        <p className="mt-2.5 text-[11px] leading-snug text-[var(--color-text-secondary)]">
                          {card.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2x2 Ergonomics Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      {t('settings.compactDensity')}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {t('settings.compactDensitySub')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.compactDensity}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, compactDensity: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[var(--color-action-primary)]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      {t('settings.latexCrisp')}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {t('settings.latexCrispSub')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.latexCrisp}
                    onChange={(e) => setPrefs((p) => ({ ...p, latexCrisp: e.target.checked }))}
                    className="h-4 w-4 accent-[var(--color-action-primary)]"
                  />
                </label>

                <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <div>
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      {t('settings.languageVariant')}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {t('settings.languageVariantSub')}
                    </p>
                  </div>
                  <select
                    aria-label={t('settings.languageVariant')}
                    value={pendingLocale}
                    onChange={(e) => handleSelectPendingLocale(e.target.value as AppLocale)}
                    className="h-8 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)]"
                  >
                    {SUPPORTED_LOCALES.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      {t('settings.pomodoroAudio')}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {t('settings.pomodoroAudioSub')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.pomodoroAudio}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, pomodoroAudio: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[var(--color-action-primary)]"
                  />
                </label>
              </div>

              {/* 4-Card Multi-Language Picker with Explicit Select-Then-Confirm Bar */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                    <Globe className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    {t('settings.multiLangTitle')}
                  </span>
                  <span className="rounded bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                    {t('settings.multiLangBadge')} · {getLocaleDisplayName(locale)}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {SUPPORTED_LOCALES.map((lang) => {
                    const isActive = locale === lang.code;
                    const isSelected = pendingLocale === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => handleSelectPendingLocale(lang.code)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-subtle)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                            {lang.label}
                          </p>
                          <p className="text-[10px] text-[var(--color-text-muted)] truncate">
                            {isActive && !hasPendingLocale
                              ? t('common.active')
                              : isSelected && hasPendingLocale
                                ? t('common.pendingConfirmation')
                                : lang.regionLabel[locale]}
                          </p>
                        </div>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Explicit Confirmation Action Bar when user selects a different language */}
                {hasPendingLocale && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-container)]/70 px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Globe className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                      <p className="text-xs font-medium text-[var(--color-text-primary)]">
                        {t('settings.languagePendingNotice', {
                          language: getLocaleDisplayName(pendingLocale),
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleCancelPendingLocale}
                        className="h-8 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] whitespace-nowrap cursor-pointer"
                      >
                        {t('settings.languageCancelBtn')}
                      </button>
                      <button
                        type="button"
                        disabled={confirmingLocale}
                        onClick={() => void handleConfirmLocale()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {confirmingLocale ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>{t('settings.languageConfirmBtn')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: PROFILE & SAFETY */}
          {section === 'profile' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] pb-4">
                  <div>
                    <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                      {t('settings.profileTitle')}
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {t('settings.profileSub')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        openOnboarding(
                          user?.onboardingCompleted || user?.onboarding?.status === 'completed'
                            ? 1
                            : undefined,
                        )
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]/50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                      <span>
                        {L({
                          pt: 'Reconfigurar Perfil / Calibração',
                          en: 'Reconfigure Profile / Calibration',
                          fr: 'Reconfigurer le profil / Calibration',
                        })}
                      </span>
                    </button>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {user?.email}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5">
                      {t('auth.fullName')}
                    </label>
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      required
                      className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5">
                      {t('auth.phone')} ({t('common.optional')})
                    </label>
                    <input
                      type="text"
                      value={phoneDraft}
                      onChange={(e) => setPhoneDraft(e.target.value)}
                      placeholder="+244 923 000 000"
                      className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5">
                      {t('auth.profileSelectLabel')}
                    </label>
                    <select
                      value={profileTypeDraft}
                      onChange={(e) => setProfileTypeDraft(e.target.value as AccountProfileType)}
                      className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    >
                      {(ENABLE_BASIC_EDUCATION ||
                        user?.profileType === 'general_education' ||
                        profileTypeDraft === 'general_education') && (
                        <option value="general_education">{t('auth.profile.general')}</option>
                      )}
                      <option value="university">{t('auth.profile.university')}</option>
                      <option value="professional">{t('auth.profile.professional')}</option>
                      <option value="autodidact">{t('auth.profile.autodidact')}</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                      {L({
                        pt: 'Pode evoluir o seu perfil a qualquer momento mantendo toda a sua Smart Library intacta.',
                        en: 'You can evolve your profile anytime while keeping your entire Smart Library intact.',
                        fr: 'Vous pouvez faire évoluer votre profil à tout moment tout en conservant votre Smart Library.',
                      })}
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5">
                      {t('auth.institutionLabel')}
                    </label>
                    <input
                      type="text"
                      value={institutionDraft}
                      onChange={(e) => setInstitutionDraft(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5">
                      {ENABLE_BASIC_EDUCATION || user?.profileType === 'general_education'
                        ? L({
                            pt: 'Classe, curso ou área de foco',
                            en: 'Grade, degree program, or focus area',
                            fr: 'Classe, cursus ou domaine d’étude',
                          })
                        : L({
                            pt: 'Curso, especialidade ou área de foco',
                            en: 'Degree program, specialty, or focus area',
                            fr: 'Cursus, spécialité ou domaine d’étude',
                          })}
                    </label>
                    <input
                      type="text"
                      value={courseDraft}
                      onChange={(e) => setCourseDraft(e.target.value)}
                      placeholder={
                        ENABLE_BASIC_EDUCATION || user?.profileType === 'general_education'
                          ? L({
                              pt: 'ex: 11.ª Classe · Ciências ou Licenciatura em Engenharia',
                              en: 'e.g., Grade 11 Sciences or BSc in Computer Engineering',
                              fr: 'ex : Terminale Sciences ou Licence en Ingénierie',
                            })
                          : L({
                              pt: 'ex: Licenciatura em Engenharia Informática, Finanças ou Direito',
                              en: 'e.g., BSc in Computer Engineering, Finance, or Law',
                              fr: 'ex : Licence en Ingénierie Informatique, Finance ou Droit',
                            })
                      }
                      className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Youth Safety & Pedagogical Safe Mode */}
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
                      <h3 className="text-xs font-bold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Protecção Juvenil & Modo Seguro Pedagógico',
                          en: 'Youth Safety & Pedagogical Safe Mode',
                          fr: 'Protection Jeunesse & Mode Pédagogique Sécurisé',
                        })}
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-[var(--color-status-success)]">
                      {ageBandDraft === 'under_16' || ageBandDraft === '16_to_17' || minorSafeDraft
                        ? L({ pt: 'MODO SEGURO ACTIVO', en: 'SAFE MODE ACTIVE', fr: 'MODE SÉCURISÉ ACTIF' })
                        : L({ pt: 'MODO PADRÃO', en: 'STANDARD MODE', fr: 'MODE STANDARD' })}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        {t('auth.ageBandLabel')}
                      </label>
                      <select
                        value={ageBandDraft}
                        onChange={(e) => {
                          const next = e.target.value as AgeBand;
                          setAgeBandDraft(next);
                          if (next === 'under_16' || next === '16_to_17') {
                            setMinorSafeDraft(true);
                          }
                        }}
                        className="h-9 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      >
                        <option value="unspecified">
                          {L({ pt: 'Não especificada', en: 'Not specified', fr: 'Non spécifiée' })}
                        </option>
                        <option value="under_16">
                          {L({ pt: 'Menos de 16 anos', en: 'Under 16', fr: 'Moins de 16 ans' })}
                        </option>
                        <option value="16_to_17">
                          {L({ pt: '16 a 17 anos', en: '16 to 17 years', fr: '16 à 17 ans' })}
                        </option>
                        <option value="18_plus">
                          {L({ pt: '18 anos ou mais', en: '18 or older', fr: '18 ans ou plus' })}
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        {t('auth.guardianEmail')}
                      </label>
                      <input
                        type="email"
                        value={guardianEmailDraft}
                        onChange={(e) => setGuardianEmailDraft(e.target.value)}
                        placeholder="guardian@example.com"
                        className="h-9 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {ageBandDraft !== 'under_16' && ageBandDraft !== '16_to_17' && (
                    <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Activar Modo Seguro Pedagógico (linguagem escolar clara e filtros reforçados)',
                          en: 'Enable Pedagogical Safe Mode (age-appropriate language and reinforced safeguards)',
                          fr: 'Activer le Mode Pédagogique Sécurisé (langage adapté et filtres renforcés)',
                        })}
                      </span>
                      <input
                        type="checkbox"
                        checked={minorSafeDraft}
                        onChange={(e) => setMinorSafeDraft(e.target.checked)}
                        className="h-4 w-4 accent-[var(--color-action-primary)]"
                      />
                    </label>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={signOut}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--color-status-error)] hover:opacity-90 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{t('nav.signOut')}</span>
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-bg-navy)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingProfile ? t('common.saving') : t('settings.saveProfile')}</span>
                  </button>
                </div>
              </form>

              {/* Workspaces Card */}
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {t('settings.workspacesTitle')} ({workspaces.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {workspaces.map((ws) => {
                    const active = activeWorkspace?.id === ws.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => selectWorkspace(ws.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] hover:bg-[var(--color-bg-subtle)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--color-text-primary)]">
                            {ws.name}
                          </span>
                          {active && (
                            <span className="font-mono text-[10px] font-semibold text-[var(--color-action-primary)] uppercase">
                              {t('common.active')}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--color-text-secondary)] line-clamp-2">
                          {ws.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleCreateWorkspace}
                  className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[var(--color-border-default)]"
                >
                  <input
                    type="text"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    placeholder={L({
                      pt: 'Novo workspace (ex: Semestre 2)',
                      en: 'New workspace (e.g., Semester 2)',
                      fr: 'Nouvel espace (ex : Semestre 2)',
                    })}
                    className="h-9 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newWsDesc}
                    onChange={(e) => setNewWsDesc(e.target.value)}
                    placeholder={L({
                      pt: 'Descrição curta',
                      en: 'Short description',
                      fr: 'Courte description',
                    })}
                    className="h-9 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={creatingWs || newWsName.trim().length < 2}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('common.create')}</span>
                  </button>
                </form>
              </div>

              {/* University Class Join Code & Institutional Voucher Redemption */}
              <StudentUniversityAccessCard compact />
            </div>
          )}

          {/* SECTION 2B: PLAN & SUBSCRIPTION */}
          {section === 'subscription' && (
            <div className="space-y-5">
              <StudentUniversityAccessCard compact />
              <SubscriptionHubView
                subTab={subscriptionSubTab}
                onChangeSubTab={setSubscriptionSubTab}
              />
            </div>
          )}

          {/* SECTION 2C: ADMIN MULTICAIXA EXPRESS VALIDATION */}
          {section === 'admin-payments' && isAdmin && <AdminPaymentProofsPanel />}

          {/* SECTION 3: SOVEREIGNTY & DATA */}
          {section === 'sovereignty' && (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <Shield className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Soberania & Privacidade dos Dados',
                          en: 'Data Sovereignty & Privacy',
                          fr: 'Souveraineté & Confidentialité des Données',
                        })}
                      </h2>
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-status-success)]">
                        APD 22/11
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Conformidade com a protecção de dados pessoais e controlo total sobre os seus ficheiros.',
                        en: 'Full personal data protection compliance and complete ownership over your files.',
                        fr: 'Conformité à la protection des données et contrôle intégral sur vos fichiers.',
                      })}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--color-status-success)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--color-status-success)]" />
                  {L({ pt: 'Isolamento Activo', en: 'Isolation Active', fr: 'Isolation Active' })}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
                    {L({ pt: 'Armazenamento de Ficheiros', en: 'File Storage', fr: 'Stockage des fichiers' })}
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                    {L({ pt: 'Privado por Conta', en: 'Private per Account', fr: 'Privé par compte' })}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Verificação de propriedade em todas as rotas API',
                      en: 'Ownership verification enforced on every API route',
                      fr: 'Vérification de propriété sur chaque route API',
                    })}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
                    {L({ pt: 'Segurança de Sessão', en: 'Session Security', fr: 'Sécurité de session' })}
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-action-primary)]">
                    {L({ pt: 'Bearer em Memória', en: 'In-Memory Bearer', fr: 'Bearer en mémoire' })}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Credenciais com hash scrypt + salt único',
                      en: 'Credentials hashed with scrypt + unique salt',
                      fr: 'Identifiants hachés avec scrypt + sel unique',
                    })}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
                    {L({ pt: 'Volume da Biblioteca', en: 'Library Volume', fr: 'Volume de la bibliothèque' })}
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                    {documents.length} docs · {formatBytes(locale, totalStorageBytes)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Integridade SHA-256 em cada documento',
                      en: 'SHA-256 integrity verified per document',
                      fr: 'Intégrité SHA-256 sur chaque document',
                    })}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Portabilidade Canónica de Dados',
                      en: 'Canonical Data Portability',
                      fr: 'Portabilité Canonique des Données',
                    })}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Descarregue o seu perfil, workspaces e metadados da biblioteca em formato aberto JSON.',
                      en: 'Download your profile, workspaces, and library metadata in open JSON format.',
                      fr: 'Téléchargez votre profil, vos espaces et les métadonnées de la bibliothèque au format JSON.',
                    })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExportData}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>{exporting ? t('common.processing') : t('settings.exportAccountData')}</span>
                  </button>
                </div>
              </div>

              {/* Legal Documentation & Recorded Clickwrap Consent */}
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                      <span>
                        {L({
                          pt: 'Documentação Legal & Conformidade',
                          en: 'Legal Documentation & Compliance',
                          fr: 'Documentation Juridique & Conformité',
                        })}
                      </span>
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Consulta os termos, políticas de privacidade, direitos de autor e protecção de menores em vigor.',
                        en: 'Review the active Terms of Use, Privacy Policy, Copyright Policy, and Minors Annex.',
                        fr: 'Consultez les Conditions, la Politique de Confidentialité, les Droits d’Auteur et l’Annexe Mineurs.',
                      })}
                    </p>
                  </div>
                  {user?.termsAcceptedAt && (
                    <span className="rounded-md bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--color-status-success)]">
                      {L({
                        pt: `Consentimento v${user.termsVersion || '1.0'} · ${new Date(user.termsAcceptedAt).toLocaleDateString()}`,
                        en: `Consent v${user.termsVersion || '1.0'} · ${new Date(user.termsAcceptedAt).toLocaleDateString()}`,
                        fr: `Consentement v${user.termsVersion || '1.0'} · ${new Date(user.termsAcceptedAt).toLocaleDateString()}`,
                      })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'terms', pt: 'Termos de Uso', en: 'Terms of Use', fr: 'Conditions' },
                      { id: 'privacy', pt: 'Privacidade', en: 'Privacy Policy', fr: 'Confidentialité' },
                      { id: 'copyright', pt: 'Direitos de Autor (DMCA)', en: 'Copyright & DMCA', fr: 'Droits d’Auteur' },
                      { id: 'cookies', pt: 'Cookies e KUI', en: 'Cookies & KUI', fr: 'Cookies & KUI' },
                      { id: 'minors', pt: 'Protecção de Menores', en: 'Minors Protection', fr: 'Protection des Mineurs' },
                    ] as const
                  ).map((item) => (
                    <a
                      key={item.id}
                      href={`/legal/${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        openLegalDocument(item.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors"
                    >
                      <span>{L({ pt: item.pt, en: item.en, fr: item.fr })}</span>
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  ))}
                </div>
              </div>

              {/* Right to Erasure — Permanent Account Deletion (Lei 22/11 / RGPD Art. 17 / LGPD) */}
              <div className="rounded-xl border border-red-500/35 bg-red-500/[0.04] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {L({
                          pt: 'Direito ao Esquecimento — Eliminar Conta Permanentemente',
                          en: 'Right to Erasure — Permanently Delete Account',
                          fr: 'Droit à l’Effacement — Supprimer Définitivement le Compte',
                        })}
                      </span>
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                      {L({
                        pt: 'Esta acção é irreversível. Remove definitivamente o teu perfil, sessões, cursos, quizzes, registos na base de dados e todos os ficheiros PDF/avatares guardados na nuvem.',
                        en: 'This action is permanent and irreversible. It erases your profile, sessions, courses, quizzes, database records, and all uploaded files from cloud storage.',
                        fr: 'Cette action est irréversible. Elle supprime définitivement votre profil, vos sessions, vos cours, vos quiz, vos données et tous vos fichiers stockés dans le cloud.',
                      })}
                    </p>
                  </div>

                  {!deletePanelOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeletePanelOpen(true);
                        setDeleteError(null);
                        setDeletePassword('');
                      }}
                      className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-red-500/50 bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {L({
                          pt: 'Eliminar conta permanentemente',
                          en: 'Permanently delete account',
                          fr: 'Supprimer le compte définitivement',
                        })}
                      </span>
                    </button>
                  )}
                </div>

                {deletePanelOpen && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!deletePassword.trim()) {
                        setDeleteError(
                          L({
                            pt: 'Introduz a tua palavra-passe actual para confirmar a eliminação.',
                            en: 'Enter your current password to confirm account deletion.',
                            fr: 'Saisissez votre mot de passe actuel pour confirmer la suppression.',
                          }),
                        );
                        return;
                      }
                      setDeletingAccount(true);
                      setDeleteError(null);
                      try {
                        await deleteAccount(deletePassword);
                      } catch (err) {
                        const msg =
                          err instanceof KudulaApiError
                            ? err.problem.detail
                            : L({
                                pt: 'Não foi possível eliminar a conta. Verifica a palavra-passe e tenta novamente.',
                                en: 'Could not delete account. Check your password and try again.',
                                fr: 'Impossible de supprimer le compte. Vérifiez votre mot de passe.',
                              });
                        setDeleteError(msg);
                      } finally {
                        setDeletingAccount(false);
                      }
                    }}
                    className="rounded-xl border border-red-500/30 bg-[var(--color-bg-surface)] p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Confirma a eliminação definitiva introduzindo a tua palavra-passe actual:',
                        en: 'Confirm permanent deletion by entering your current password:',
                        fr: 'Confirmez la suppression définitive en saisissant votre mot de passe actuel :',
                      })}
                    </p>
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder={L({
                        pt: 'Palavra-passe actual',
                        en: 'Current password',
                        fr: 'Mot de passe actuel',
                      })}
                      className="h-9 w-full max-w-sm rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] focus:border-red-500 focus:outline-none"
                    />
                    {deleteError && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400">
                        {deleteError}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={deletingAccount || !deletePassword.trim()}
                        className="inline-flex h-9 items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                      >
                        {deletingAccount ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {deletingAccount
                            ? L({ pt: 'A eliminar...', en: 'Deleting...', fr: 'Suppression...' })
                            : L({
                                pt: 'Confirmar eliminação definitiva',
                                en: 'Confirm permanent deletion',
                                fr: 'Confirmer la suppression définitive',
                              })}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={deletingAccount}
                        onClick={() => {
                          setDeletePanelOpen(false);
                          setDeletePassword('');
                          setDeleteError(null);
                        }}
                        className="inline-flex h-9 items-center rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* SECTION 4: TUTOR KUDU & RHYTHM */}
          {section === 'tutor' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                      <Brain className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Configuração Cognitiva do Tutor Kudu',
                          en: 'Tutor Kudu Cognitive Configuration',
                          fr: 'Configuration Cognitive du Tuteur Kudu',
                        })}
                      </h2>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Regulação da postura pedagógica e janela de foco para sessões futuras',
                          en: 'Calibrate pedagogical posture and focus windows for study sessions',
                          fr: 'Réglez la posture pédagogique et les fenêtres de concentration',
                        })}
                      </p>
                    </div>
                  </div>
                  <span className="rounded bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                    {t('common.saved')}
                  </span>
                </div>

                {/* Socratic Level Slider */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--color-text-primary)]">
                      {t('settings.tutorRigor')}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                      {prefs.tutorSocraticLevel === 1
                        ? L({ pt: 'Explicativo Directo', en: 'Direct Explanatory', fr: 'Explicatif Direct' })
                        : prefs.tutorSocraticLevel === 2
                          ? L({ pt: 'Dialéctico Balanceado', en: 'Balanced Dialectical', fr: 'Dialectique Équilibré' })
                          : L({ pt: 'Socrático Rigoroso', en: 'Rigorous Socratic', fr: 'Socratique Rigoureux' })}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={1}
                    value={prefs.tutorSocraticLevel}
                    onChange={(e) =>
                      setPrefs((p) => ({
                        ...p,
                        tutorSocraticLevel: Number(e.target.value) as 1 | 2 | 3,
                      }))
                    }
                    className="w-full accent-[var(--color-action-primary)] cursor-pointer"
                  />
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {L({ pt: '1. Explicativo Directo', en: '1. Direct Explanatory', fr: '1. Explicatif Direct' })}
                      </p>
                      <p className="text-[var(--color-text-muted)]">
                        {L({ pt: 'Respostas estruturadas rápidas', en: 'Fast structured answers', fr: 'Réponses structurées rapides' })}
                      </p>
                    </div>
                    <div className="text-center">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {L({ pt: '2. Dialéctico Balanceado', en: '2. Balanced Dialectical', fr: '2. Dialectique Équilibré' })}
                      </p>
                      <p className="text-[var(--color-text-muted)]">
                        {L({ pt: 'Alterna teoria e desafios', en: 'Alternates theory & challenges', fr: 'Alterne théorie et défis' })}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {L({ pt: '3. Socrático Rigoroso', en: '3. Rigorous Socratic', fr: '3. Socratique Rigoureux' })}
                      </p>
                      <p className="text-[var(--color-text-muted)]">
                        {L({ pt: 'Exige raciocínio guiado', en: 'Prompts guided reasoning', fr: 'Exige un raisonnement guidé' })}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Focus Window & Interruption Cap */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--color-text-primary)]">
                        {t('settings.focusWindow')}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                        {prefs.focusWindowStart} — {prefs.focusWindowEnd}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Período preferencial para blocos de estudo aprofundado.',
                        en: 'Preferred daily window for deep-focus study blocks.',
                        fr: 'Plage privilégiée pour vos blocs d’étude approfondie.',
                      })}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="time"
                        value={prefs.focusWindowStart}
                        onChange={(e) =>
                          setPrefs((p) => ({ ...p, focusWindowStart: e.target.value }))
                        }
                        className="h-8 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 text-xs text-[var(--color-text-primary)]"
                      />
                      <span className="text-xs text-[var(--color-text-muted)]">→</span>
                      <input
                        type="time"
                        value={prefs.focusWindowEnd}
                        onChange={(e) =>
                          setPrefs((p) => ({ ...p, focusWindowEnd: e.target.value }))
                        }
                        className="h-8 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Teto de Interrupções por Documento',
                          en: 'Max Prompts per Document',
                          fr: 'Plafond d’interruptions par document',
                        })}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                        Max {prefs.maxInterruptionsPerDoc}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Limite de perguntas reflexivas durante a leitura de um documento.',
                        en: 'Maximum reflective check-ins while reading a single document.',
                        fr: 'Nombre maximal de questions réflexives pendant une lecture.',
                      })}
                    </p>
                    <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPrefs((p) => ({
                            ...p,
                            maxInterruptionsPerDoc: Math.max(0, p.maxInterruptionsPerDoc - 1),
                          }))
                        }
                        className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-2 font-mono text-xs font-bold tabular-nums">
                        {prefs.maxInterruptionsPerDoc}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPrefs((p) => ({
                            ...p,
                            maxInterruptionsPerDoc: Math.min(10, p.maxInterruptionsPerDoc + 1),
                          }))
                        }
                        className="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* FSRS Summary Row */}
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Parâmetros de Repetição Espaçada (FSRS)',
                        en: 'Spaced Repetition Parameters (FSRS)',
                        fr: 'Paramètres de Répétition Espacée (FSRS)',
                      })}
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Calibração de retenção de longo prazo e carga diária de revisão.',
                        en: 'Long-term memory retention target and daily review load.',
                        fr: 'Cible de rétention à long terme et charge quotidienne de révision.',
                      })}
                    </p>
                  </div>
                  <span className="rounded bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                    FSRS
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        {t('settings.fsrsTarget')}
                      </span>
                      <span className="font-mono text-base font-bold text-[var(--color-text-primary)] tabular-nums">
                        {prefs.fsrsTargetRetention}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={75}
                      max={98}
                      value={prefs.fsrsTargetRetention}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, fsrsTargetRetention: Number(e.target.value) }))
                      }
                      className="mt-2.5 w-full accent-[var(--color-action-primary)]"
                    />
                  </div>

                  <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Novos Conceitos / Dia',
                          en: 'New Concepts / Day',
                          fr: 'Nouveaux concepts / jour',
                        })}
                      </span>
                      <span className="font-mono text-base font-bold text-[var(--color-text-primary)] tabular-nums">
                        {prefs.dailyNewCards}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={40}
                      value={prefs.dailyNewCards}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, dailyNewCards: Number(e.target.value) }))
                      }
                      className="mt-2.5 w-full accent-[var(--color-action-primary)]"
                    />
                  </div>
                </div>
              </div>

              {/* Official KUDU Character Companion & Accessibility Preferences */}
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <KuduCompanion size="md" surface="settings_prefs" ignoreVisibilityPref />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Companheiro Visual KUDU & Acessibilidade',
                          en: 'KUDU Visual Companion & Accessibility',
                          fr: 'Compagnon Visuel KUDU et Accessibilité',
                        })}
                      </h3>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Controle a visibilidade, intensidade de animação e sinais sonoros subtis do KUDU (independentes da voz do Tutor).',
                          en: 'Control KUDU visibility, animation mode, and subtle sound cues (independent of Tutor Kudu voice audio).',
                          fr: 'Contrôlez la visibilité, le niveau d’animation et les sons subtils de KUDU (indépendants de la voix).',
                        })}
                      </p>
                    </div>
                  </div>
                  {kuduSnapshot.osReducedMotion && (
                    <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                      {L({
                        pt: 'Movimento reduzido do SO activo',
                        en: 'OS reduced-motion active',
                        fr: 'Mouvement réduit du système actif',
                      })}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Mostrar Companheiro KUDU',
                          en: 'Show KUDU Companion',
                          fr: 'Afficher le Compagnon KUDU',
                        })}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Ocultar mantém todas as mensagens e alertas em texto acessível.',
                          en: 'Hiding keeps all guidance and alerts fully accessible in text.',
                          fr: 'Masquer conserve tous les messages et alertes en texte accessible.',
                        })}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.kuduMascotVisible ?? true}
                      onChange={(e) => {
                        const visible = e.target.checked;
                        setPrefs((p) => ({ ...p, kuduMascotVisible: visible }));
                        void updateKuduPreferences({ visible });
                      }}
                      className="h-4 w-4 shrink-0 accent-[var(--color-action-primary)]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Sinais Sonoros Subtis do Mascote',
                          en: 'Subtle Mascot Sound Cues',
                          fr: 'Signaux Sonores Subtils',
                        })}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Tom discreto em marcos ou alertas; não afecta o Kudu Voice.',
                          en: 'Soft chime on milestones or alerts; independent of Kudu Voice.',
                          fr: 'Son discret pour les étapes et alertes ; indépendant de Kudu Voice.',
                        })}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.kuduSoundEffects ?? false}
                      onChange={(e) => {
                        const soundEffects = e.target.checked;
                        setPrefs((p) => ({ ...p, kuduSoundEffects: soundEffects }));
                        void updateKuduPreferences({ soundEffects });
                      }}
                      className="h-4 w-4 shrink-0 accent-[var(--color-action-primary)]"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Modo de Animação do KUDU',
                      en: 'KUDU Animation Mode',
                      fr: 'Mode d’Animation KUDU',
                    })}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          value: 'full' as KuduAnimationMode,
                          label: L({ pt: 'Completa', en: 'Full', fr: 'Complète' }),
                          desc: L({
                            pt: 'Postura e respiração suaves',
                            en: 'Smooth posture & breathing',
                            fr: 'Posture et respiration fluides',
                          }),
                        },
                        {
                          value: 'reduced' as KuduAnimationMode,
                          label: L({ pt: 'Reduzida', en: 'Reduced', fr: 'Réduite' }),
                          desc: L({
                            pt: 'Apenas transições suaves de foco',
                            en: 'Gentle focus transitions only',
                            fr: 'Transitions douces uniquement',
                          }),
                        },
                        {
                          value: 'static' as KuduAnimationMode,
                          label: L({ pt: 'Estática', en: 'Static', fr: 'Statique' }),
                          desc: L({
                            pt: 'Retrato fixo sem movimento',
                            en: 'Still portrait with zero motion',
                            fr: 'Portrait fixe sans mouvement',
                          }),
                        },
                      ] as const
                    ).map((opt) => {
                      const active = (prefs.kuduAnimationMode ?? 'full') === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setPrefs((p) => ({ ...p, kuduAnimationMode: opt.value }));
                            void updateKuduPreferences({ animationMode: opt.value });
                          }}
                          className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                              : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-subtle)]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                            {opt.label}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-[var(--color-text-muted)]">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: AI DIAGNOSTICS */}
          {section === 'diagnostics' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Serviço de IA Multi-Provider',
                        en: 'Multi-Provider AI Service',
                        fr: 'Service IA Multi-Fournisseurs',
                      })}
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {L({
                        pt: 'Verifique a ligação ao motor de IA configurado no servidor.',
                        en: 'Verify connectivity to the server-side AI engine.',
                        fr: 'Vérifiez la connexion au moteur IA configuré côté serveur.',
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={testingAi}
                    onClick={handleRunAiHealthCheck}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{testingAi ? t('common.processing') : t('settings.testAiHealth')}</span>
                  </button>
                </div>

                {providers.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {providers.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--color-text-primary)]">
                            {p.name}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-[var(--color-action-primary)]">
                            {p.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                          {p.models.length}{' '}
                          {L({ pt: 'modelo(s) mapeados', en: 'mapped model(s)', fr: 'modèle(s) mappés' })}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {aiResult && (
                  <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 text-xs space-y-1">
                    <p className="font-bold text-[var(--color-text-primary)]">
                      {aiResult.provider.toUpperCase()} · {aiResult.model} (
                      {aiResult.reachable
                        ? L({ pt: 'Operacional', en: 'Operational', fr: 'Opérationnel' })
                        : L({ pt: 'Indisponível', en: 'Unavailable', fr: 'Indisponible' })}
                      )
                    </p>
                    <p className="text-[var(--color-text-secondary)]">{aiResult.summary}</p>
                    {aiResult.latencyMs !== null && (
                      <p className="font-mono text-[11px] text-[var(--color-action-primary)]">
                        {L({ pt: 'Latência', en: 'Latency', fr: 'Latence' })}: {aiResult.latencyMs} ms
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Ferramentas de Validação Visual & Contratos',
                    en: 'Visual & Contract Validation Tools',
                    fr: 'Outils de Validation Visuelle & Contrats',
                  })}
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={openThemeValidator}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    <Columns2 className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>{t('nav.themeValidator')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={replaySplash}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>{t('nav.replaySplash')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTestRfc9457Error}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    <Activity className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>
                      {L({
                        pt: 'Testar Erro RFC 9457',
                        en: 'Test RFC 9457 Error',
                        fr: 'Tester Erreur RFC 9457',
                      })}
                    </span>
                  </button>
                </div>
              </div>

              {/* Real KUDU Character Engine Diagnostics & 12-State Verification */}
              <KuduDiagnosticsPanel />
            </div>
          )}

          {section === 'intelligence' && <KuiSettingsPanel />}

          {/* Sticky Bottom Save Bar */}
          {(section === 'general' || section === 'tutor') && (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <HardDrive className="h-3.5 w-3.5 text-[var(--color-status-success)]" />
                <span>
                  {L({
                    pt: 'As preferências são guardadas na sua conta e restauradas na próxima sessão.',
                    en: 'Your preferences are saved to your account and restored automatically.',
                    fr: 'Vos préférences sont enregistrées sur votre compte et restaurées automatiquement.',
                  })}
                </span>
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="h-9 rounded-xl bg-[var(--color-bg-subtle)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer whitespace-nowrap"
                >
                  {t('settings.resetDefaults')}
                </button>
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={handleSavePreferences}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--color-action-dark)] px-4 text-xs font-semibold text-[var(--color-action-dark-text)] hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingPrefs ? t('settings.saving') : t('settings.saveChanges')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
      <AvatarEditorModal open={avatarModalOpen} onClose={() => setAvatarModalOpen(false)} />
    </div>
  );
}
