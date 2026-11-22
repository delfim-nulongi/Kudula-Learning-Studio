import React, { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Check,
  Columns2,
  Cpu,
  Download,
  Globe,
  HardDrive,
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
  User,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type {
  AccountProfileType,
  AgeBand,
  AIHealthCheckResult,
  AIProviderDescriptor,
  ThemeMode,
  UserPreferences,
} from '@/src/types/contracts';

type SettingsSection = 'general' | 'profile' | 'sovereignty' | 'tutor' | 'diagnostics';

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
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsView() {
  const {
    user,
    themeMode,
    setThemeMode,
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
    pushToast,
  } = useApp();

  const [section, setSection] = useState<SettingsSection>('general');

  // Preferences draft (SCR-94)
  const [prefs, setPrefs] = useState<UserPreferences>({
    ...DEFAULT_PREFS,
    ...(user?.preferences ?? {}),
    theme: themeMode,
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
    });
  }, [user, themeMode]);

  useEffect(() => {
    if (section !== 'diagnostics') return;
    kudulaApi
      .listAIProviders()
      .then((res) => setProviders(res.data))
      .catch(() => {
        // Non-blocking
      });
  }, [section]);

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

  const handleThemePick = (mode: ThemeMode) => {
    setPrefs((p) => ({ ...p, theme: mode }));
    setThemeMode(mode);
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      await updatePreferences(prefs);
      pushToast({
        tone: 'success',
        title: 'Preferências guardadas',
        description: 'As definições da plataforma foram persistidas na sua conta.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao guardar preferências',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleResetDefaults = () => {
    setPrefs({ ...DEFAULT_PREFS });
    setThemeMode(DEFAULT_PREFS.theme);
    pushToast({
      tone: 'info',
      title: 'Predefinições restauradas',
      description: 'Clique em "Guardar Alterações" para persistir as predefinições.',
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameDraft.trim().length < 2) {
      pushToast({
        tone: 'warning',
        title: 'Nome demasiado curto',
        description: 'Indique um nome com pelo menos 2 caracteres.',
      });
      return;
    }
    const cleanedGuardian = guardianEmailDraft.trim();
    if (cleanedGuardian && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedGuardian)) {
      pushToast({
        tone: 'warning',
        title: 'E-mail do encarregado inválido',
        description: 'Introduza um endereço válido ou deixe o campo vazio.',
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
        title: 'Perfil actualizado',
        description: 'Os seus dados pessoais, perfil e preferências de segurança foram guardados.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao actualizar perfil',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        description: newWsDesc.trim() || 'Workspace criado nas configurações.',
      });
      setNewWsName('');
      setNewWsDesc('');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao criar workspace',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Arquivo exportado em JSON',
        description: 'O resumo do perfil, workspaces e metadados da biblioteca foi descarregado.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha na exportação',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: res.data.reachable ? 'Ligação Gemini operacional' : 'Diagnóstico concluído',
        description: res.data.summary,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha no diagnóstico IA',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Erro inesperado.',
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

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header & APD Compliance Pill (Strict SCR-94 layout) */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
            Início / <strong className="text-[var(--color-text-primary)]">Configurações da Plataforma</strong>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Configurações da Plataforma
            </h1>
            <span className="rounded-md bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
              v1.0-f1
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-text-secondary)]">
            Personalização do ambiente de estudo, gestão do teu perfil, soberania de dados e preferências do Tutor Kudu.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--color-status-success)] shrink-0">
          <ShieldCheck className="h-3.5 w-3.5" />
          Lei n.º 22/11 (APD Angola) Compliant
        </span>
      </section>

      {/* User Profile Fast Bridge Banner (#EFF4FF matching SCR-94) */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative flex h-13 w-13 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-navy)] font-mono text-base font-bold text-white shadow-xs">
            {initials}
            <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--color-bg-subtle)] bg-[var(--color-status-success)]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold text-[var(--color-text-primary)]">
                {user?.name ?? 'Utilizador Kudula'}
              </h2>
              <span className="rounded bg-[var(--color-bg-container-high)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--color-action-primary)]">
                {user?.profileType === 'general_education'
                  ? 'ENSINO GERAL'
                  : user?.profileType === 'autodidact'
                    ? 'AUTODIDATA'
                    : user?.profileType === 'professional'
                      ? 'PROFISSIONAL'
                      : 'ESTUDANTE UNIVERSITÁRIO'}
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
            onClick={() => openOnboarding()}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {user?.onboarding?.status === 'completed'
                ? 'Reabrir Calibração Inicial'
                : 'Concluir Calibração'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('profile')}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>Gerir Perfil</span>
          </button>
        </div>
      </section>

      {/* Main 12-Col Settings Grid (Left Nav Rail + Right Content Panels) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 3-Col Settings Sub-Navigation */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2 space-y-1 shadow-xs">
            {[
              {
                id: 'general' as const,
                title: 'Geral & Ambiente',
                sub: 'Tema, densidade, idioma',
                icon: <Sliders className="h-4 w-4" />,
              },
              {
                id: 'profile' as const,
                title: 'Perfil & Conta',
                sub: 'Dados pessoais, workspaces',
                icon: <User className="h-4 w-4" />,
              },
              {
                id: 'sovereignty' as const,
                title: 'Soberania & Dados',
                sub: 'Lei 22/11 APD, exportação',
                icon: <Shield className="h-4 w-4" />,
              },
              {
                id: 'tutor' as const,
                title: 'Copiloto Tutor Kudu',
                sub: 'Dialéctica, foco & FSRS',
                icon: <Brain className="h-4 w-4" />,
              },
              {
                id: 'diagnostics' as const,
                title: 'Serviço de IA & QA',
                sub: 'Gemini, RFC 9457, SCR-210',
                icon: <Cpu className="h-4 w-4" />,
              },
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

          {/* Local Library Storage Summary Card (Matching SCR-94 bottom-left box) */}
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-status-success)]">
                <span className="h-2 w-2 rounded-full bg-[var(--color-status-success)]" />
                Persistência Local
              </span>
              <span className="font-semibold text-[var(--color-text-primary)]">ACTIVA</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <strong className="text-[var(--color-text-primary)]">{documents.length}</strong>{' '}
              documento(s) e{' '}
              <strong className="text-[var(--color-text-primary)]">
                {totalWords.toLocaleString('pt-PT')}
              </strong>{' '}
              palavras guardadas ({formatBytes(totalStorageBytes)}).
            </p>
            <button
              type="button"
              onClick={openThemeValidator}
              className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>Comparador Light/Dark (SCR-210)</span>
            </button>
          </div>
        </aside>

        {/* Right 9-Col Panel Stack */}
        <div className="lg:col-span-9 space-y-6">
          {/* SECTION 1: GERAL & AMBIENTE */}
          {section === 'general' && (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                    <Palette className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                      Aparência &amp; Ergonomia
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Controlo do tema visual, densidade de leitura e idioma do workspace
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Preferências sincronizadas
                </span>
              </div>

              {/* 3-Card Visual Theme Picker (Strict SCR-94 match) */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                  Modo Visual do Espaço de Trabalho
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {[
                    {
                      mode: 'dark' as const,
                      title: 'Obsidian Navy',
                      desc: 'Baixa fadiga visual para sessões analíticas prolongadas.',
                      icon: <Moon className="h-3.5 w-3.5" />,
                      previewClass: 'bg-[#090D16] border-[#1E293B]',
                      dotClass: 'bg-[#38BDF8]',
                    },
                    {
                      mode: 'light' as const,
                      title: 'Canónico Claro',
                      desc: 'Alto contraste diurno para leitura rigorosa de PDFs académicos.',
                      icon: <Sun className="h-3.5 w-3.5" />,
                      previewClass: 'bg-[#EFF4FF] border-[#DCE9FF]',
                      dotClass: 'bg-[#006591]',
                    },
                    {
                      mode: 'system' as const,
                      title: 'Sincronizar SO',
                      desc: 'Transição automática conforme as definições do sistema.',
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
                      Densidade de Informação Compacta
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      Reduz espaçamentos em listas e tabelas para ecrãs de 13&quot;–14&quot;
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
                      Renderização LaTeX / Fórmulas Nítida
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      Suavização tipográfica para matrizes e notação científica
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
                      Variante Ortográfica
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      Norma terminológica académica e institucional
                    </p>
                  </div>
                  <select
                    value={prefs.locale}
                    onChange={(e) =>
                      setPrefs((p) => ({
                        ...p,
                        locale: e.target.value as UserPreferences['locale'],
                      }))
                    }
                    className="h-8 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)]"
                  >
                    <option value="pt-AO">Português (AO)</option>
                    <option value="pt-PT">Português (PT)</option>
                    <option value="en-US">Inglês (EN)</option>
                    <option value="fr-FR">Francês (FR)</option>
                  </select>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      Alertas Auditivos do Pomodoro
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      Sinal suave na transição de blocos de leitura focada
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

              {/* 4-Card Multi-Language Picker (Exact SCR-94 match) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                    <Globe className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    Multi-Idioma &amp; Localização Epistémica
                  </span>
                  <span className="rounded bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                    Vocabulário Académico
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { code: 'pt-AO' as const, label: 'Português (AO)', sub: 'Padrão Angola' },
                    { code: 'pt-PT' as const, label: 'Português (PT)', sub: 'Norma Europeia' },
                    { code: 'en-US' as const, label: 'Inglês (EN)', sub: 'Academic Papers' },
                    { code: 'fr-FR' as const, label: 'Francês (FR)', sub: 'Recherche & Écon' },
                  ].map((lang) => {
                    const active = prefs.locale === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, locale: lang.code }))}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-subtle)]'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold text-[var(--color-text-primary)]">
                            {lang.label}
                          </p>
                          <p className="text-[10px] text-[var(--color-text-muted)]">{lang.sub}</p>
                        </div>
                        {active && <Check className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: PERFIL & CONTA */}
          {section === 'profile' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-5"
              >
                <div className="flex items-center justify-between border-b border-[var(--color-border-default)] pb-4">
                  <div>
                    <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                      Dados Pessoais &amp; Perfil Académico
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Actualize o seu nome, instituição, percurso e contacto associados à conta.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                    {user?.email}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5">
                      Nome completo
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
                      Telemóvel (opcional)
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
                      Tipo de Perfil
                    </label>
                    <select
                      value={profileTypeDraft}
                      onChange={(e) => setProfileTypeDraft(e.target.value as AccountProfileType)}
                      className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    >
                      <option value="general_education">Estudante — Ensino Geral (7.ª–13.ª)</option>
                      <option value="university">Estudante Universitário</option>
                      <option value="professional">Profissional / Formando</option>
                      <option value="autodidact">Autodidata</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                      Podes evoluir de Ensino Geral para Universitário ou Profissional mantendo toda a tua Biblioteca intacta.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1.5">
                      Instituição / Escola / Organização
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
                      Classe, curso ou área de foco
                    </label>
                    <input
                      type="text"
                      value={courseDraft}
                      onChange={(e) => setCourseDraft(e.target.value)}
                      placeholder="ex: 11.ª Classe · Ciências Físicas e Biológicas ou Licenciatura em Engenharia"
                      className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Protecção Juvenil & Modo Seguro (independent of profileType) */}
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
                      <h3 className="text-xs font-bold text-[var(--color-text-primary)]">
                        Protecção Juvenil &amp; Modo Seguro Pedagógico
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-[var(--color-status-success)]">
                      {ageBandDraft === 'under_16' || ageBandDraft === '16_to_17' || minorSafeDraft
                        ? 'MODO SEGURO ACTIVO'
                        : 'MODO PADRÃO'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Faixa etária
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
                        <option value="unspecified">Não especificada</option>
                        <option value="under_16">Menos de 16 anos</option>
                        <option value="16_to_17">16 a 17 anos</option>
                        <option value="18_plus">18 anos ou mais</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        E-mail do Encarregado de Educação (opcional)
                      </label>
                      <input
                        type="email"
                        value={guardianEmailDraft}
                        onChange={(e) => setGuardianEmailDraft(e.target.value)}
                        placeholder="encarregado@exemplo.ao"
                        className="h-9 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {ageBandDraft !== 'under_16' && ageBandDraft !== '16_to_17' && (
                    <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        Activar Modo Seguro Pedagógico (linguagem escolar clara e filtros reforçados)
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
                    <span>Terminar sessão</span>
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-bg-navy)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingProfile ? 'A guardar...' : 'Guardar Perfil'}</span>
                  </button>
                </div>
              </form>

              {/* Workspaces Card */}
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Os teus Workspaces ({workspaces.length})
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
                            <span className="font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                              ACTIVO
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
                    placeholder="Novo workspace (ex: Semestre 2)"
                    className="h-9 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newWsDesc}
                    onChange={(e) => setNewWsDesc(e.target.value)}
                    placeholder="Descrição curta"
                    className="h-9 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={creatingWs || newWsName.trim().length < 2}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Criar</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* SECTION 3: SOBERANIA & DADOS (Exact SCR-94 layout) */}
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
                        Soberania &amp; Privacidade dos Dados
                      </h2>
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-status-success)]">
                        Lei 22/11 APD
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Conformidade com a protecção de dados pessoais e controlo total sobre os seus ficheiros
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--color-status-success)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--color-status-success)]" />
                  Isolamento Activo
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
                    Armazenamento de Ficheiros
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                    Privado por Conta
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    Verificação de propriedade em todas as rotas API
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
                    Segurança de Sessão
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-action-primary)]">
                    Bearer em Memória
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    Credenciais com hash scrypt + salt único
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                  <p className="font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
                    Volume da Biblioteca
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                    {documents.length} docs · {formatBytes(totalStorageBytes)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    Integridade SHA-256 em cada documento
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-[var(--color-text-primary)]">
                    Portabilidade Canónica de Dados
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                    Descarregue o seu perfil, workspaces e metadados da biblioteca em formato aberto JSON.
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
                    <span>{exporting ? 'A exportar...' : 'Exportar Arquivo Completo (JSON)'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: COPILOTO TUTOR KUDU & FSRS (Exact SCR-94 layout) */}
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
                        Configuração Cognitiva do Tutor Kudu
                      </h2>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Regulação da postura pedagógica e janela de foco para sessões futuras
                      </p>
                    </div>
                  </div>
                  <span className="rounded bg-[var(--color-bg-container)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                    Preferência Persistida
                  </span>
                </div>

                {/* Socratic Level Slider */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--color-text-primary)]">
                      Postura Pedagógica &amp; Nível de Provocação Socrática
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                      {prefs.tutorSocraticLevel === 1
                        ? 'Explicativo Directo'
                        : prefs.tutorSocraticLevel === 2
                          ? 'Dialéctico Balanceado'
                          : 'Socrático Rigoroso'}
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
                        1. Explicativo Directo
                      </p>
                      <p className="text-[var(--color-text-muted)]">Respostas estruturadas rápidas</p>
                    </div>
                    <div className="text-center">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        2. Dialéctico Balanceado
                      </p>
                      <p className="text-[var(--color-text-muted)]">Alterna teoria e desafios</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        3. Socrático Rigoroso
                      </p>
                      <p className="text-[var(--color-text-muted)]">Exige raciocínio guiado</p>
                    </div>
                  </div>
                </div>

                {/* Focus Window & Interruption Cap */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--color-text-primary)]">
                        Janela de Atenção Preferida
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                        {prefs.focusWindowStart} — {prefs.focusWindowEnd}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      Período preferencial para blocos de estudo aprofundado.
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
                      <span className="text-xs text-[var(--color-text-muted)]">até</span>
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
                        Teto de Interrupções por Documento
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                        Máx. {prefs.maxInterruptionsPerDoc} desafios
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      Limite de perguntas reflexivas durante a leitura de um documento.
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
                        {prefs.maxInterruptionsPerDoc} desafios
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
                      Parâmetros de Repetição Espaçada (FSRS)
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Guardados no perfil para activação automática do motor de revisão na Fase F2
                    </p>
                  </div>
                  <span className="rounded bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                    Preparado F2
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        Retenção Alvo (Target)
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
                        Novos Conceitos / Dia
                      </span>
                      <span className="font-mono text-base font-bold text-[var(--color-text-primary)] tabular-nums">
                        {prefs.dailyNewCards} cartões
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
            </div>
          )}

          {/* SECTION 5: SERVIÇO DE IA & VALIDAÇÃO F0/F1 */}
          {section === 'diagnostics' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                      Serviço de IA Multi-Provider (Google AI Studio · Gemini)
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Verifique a ligação ao provider Gemini configurado do lado do servidor.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={testingAi}
                    onClick={handleRunAiHealthCheck}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{testingAi ? 'A testar ligação...' : 'Testar Gemini'}</span>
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
                          {p.models.length} modelo(s) mapeados
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {aiResult && (
                  <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 text-xs space-y-1">
                    <p className="font-bold text-[var(--color-text-primary)]">
                      {aiResult.provider.toUpperCase()} · {aiResult.model} (
                      {aiResult.reachable ? 'Operacional' : 'Indisponível'})
                    </p>
                    <p className="text-[var(--color-text-secondary)]">{aiResult.summary}</p>
                    {aiResult.latencyMs !== null && (
                      <p className="font-mono text-[11px] text-[var(--color-action-primary)]">
                        Latência: {aiResult.latencyMs} ms
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Ferramentas de Validação Visual &amp; Contratos (F0/F1)
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={openThemeValidator}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    <Columns2 className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>Abrir Comparador Light/Dark (SCR-210)</span>
                  </button>
                  <button
                    type="button"
                    onClick={replaySplash}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>Rever Splash Screen (SCR-01)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTestRfc9457Error}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                  >
                    <Activity className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>Testar Erro RFC 9457</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Sticky Bottom Save Bar (Exact SCR-94 footer bar) */}
          {(section === 'general' || section === 'tutor') && (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <HardDrive className="h-3.5 w-3.5 text-[var(--color-status-success)]" />
                <span>As preferências são guardadas na tua conta e recuperadas na próxima sessão.</span>
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="h-9 rounded-xl bg-[var(--color-bg-subtle)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                >
                  Repor Predefinições
                </button>
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={handleSavePreferences}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--color-action-dark)] px-4 text-xs font-semibold text-[var(--color-action-dark-text)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingPrefs ? 'A guardar...' : 'Guardar Alterações'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
