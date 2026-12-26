import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Columns2,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  Layers,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelRight,
  ReceiptText,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Zap,
} from 'lucide-react';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { formatPrepaidExpiryDatePt } from '@/src/lib/commercial/planCatalog';
import { pickLocale } from '@/src/lib/i18n';
import { useKudu } from '@/src/lib/kudu/kuduContext';
import { formatMemberPassNumber } from '@/src/lib/referral/referralStorage';
import { useApp } from '@/src/stores/appContext';
import type { RouteId, ThemeMode } from '@/src/types/contracts';
import { AvatarEditorModal } from '../profile/AvatarEditorModal';
import { UserAvatar } from '../profile/UserAvatar';
import { Button } from '../ui/Button';
import { LanguageConfirmPicker } from '../ui/LanguageConfirmPicker';

export function AppHeader() {
  const {
    activeRoute,
    activeWorkspace,
    workspaces,
    selectWorkspace,
    themeMode,
    resolvedTheme,
    setThemeMode,
    openThemeValidator,
    setMobileNavOpen,
    tutorDockState,
    setTutorDockState,
    user,
    isAuthenticated,
    hasInstitutionalAccess,
    setAuthScreen,
    signOut,
    navigate,
    openSettingsAtSection,
    openMemberPass,
    replaySplash,
    locale,
    t,
  } = useApp();

  const { snapshot: kuduSnapshot, updateKuduPreferences } = useKudu();
  const { currentPlan, billingStatus, openSubscriptionArea, openCheckoutModal } =
    useCommercial();

  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
        setProfileMenuOpen(false);
        setWsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);

  const routeInfoMap: Record<RouteId, { section: string; page: string }> = {
    onboarding: {
      section: L({ pt: 'Onboarding', en: 'Onboarding', fr: 'Intégration' }),
      page: L({ pt: 'Calibração Inicial', en: 'Initial Calibration', fr: 'Calibration Initiale' }),
    },
    home: { section: 'Kudula Learning Studio', page: t('nav.home') },
    library: { section: 'Smart Library', page: t('nav.library') },
    import: { section: 'Smart Library', page: t('shell.importSource') },
    studio: { section: 'Learning Studio', page: t('nav.studio') },
    career: { section: 'Kudula Learning Studio', page: t('nav.career') },
    settings: { section: 'Kudula Learning Studio', page: t('nav.settings') },
    admin: { section: 'Kudula Learning Studio', page: 'Admin Console' },
    institutional: { section: 'Kudula Learning Studio', page: 'Painel Institucional' },
    'theme-validator': {
      section: L({ pt: 'Design System', en: 'Design System', fr: 'Design System' }),
      page: t('nav.themeValidator'),
    },
  };

  const themeOptions: Array<{ mode: ThemeMode; label: string; icon: React.ReactNode }> = [
    {
      mode: 'light',
      label: L({
        pt: 'Canónico Claro (Daylight)',
        en: 'Epistemic Daylight (Light)',
        fr: 'Clair Canonique (Daylight)',
      }),
      icon: <Sun className="h-3.5 w-3.5" />,
    },
    {
      mode: 'dark',
      label: L({
        pt: 'Obsidian Navy (Escuro)',
        en: 'Obsidian Navy (Dark)',
        fr: 'Obsidian Navy (Sombre)',
      }),
      icon: <Moon className="h-3.5 w-3.5" />,
    },
    {
      mode: 'system',
      label: L({ pt: 'Sincronizar SO', en: 'Sync with OS', fr: 'Synchroniser OS' }),
      icon: <Monitor className="h-3.5 w-3.5" />,
    },
  ];

  const routeInfo = routeInfoMap[activeRoute];
  const initials = user
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'KD';

  const profileLabel =
    user?.profileType === 'general_education'
      ? t('auth.profile.general')
      : user?.profileType === 'autodidact'
        ? t('auth.profile.autodidact')
        : user?.profileType === 'professional'
          ? t('auth.profile.professional')
          : t('auth.profile.university');

  return (
    <header
      ref={headerRef}
      className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 lg:px-6"
    >
      {/* Left: Mobile menu + Kudula Workspace Identity + Institution + Workspace Picker */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          aria-label={t('nav.openMenu')}
          onClick={() => setMobileNavOpen(true)}
          className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav aria-label={t('nav.mainNav')} className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden sm:inline font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] whitespace-nowrap">
            {routeInfo.section}
          </span>
          <span className="hidden sm:inline text-[var(--color-border-strong)]">/</span>
          <h1 className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
            {routeInfo.page}
          </h1>
        </nav>

        {user?.institution && (
          <div className="hidden xl:inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
            <Building2 className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span className="max-w-[180px] truncate">{user.institution}</span>
          </div>
        )}

        {activeWorkspace && workspaces.length > 0 && (
          <div className="relative hidden lg:block">
            <button
              type="button"
              onClick={() => {
                setWsMenuOpen((o) => !o);
                setThemeMenuOpen(false);
                setProfileMenuOpen(false);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
            >
              <span className="max-w-[140px] truncate">{activeWorkspace.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </button>

            {wsMenuOpen && (
              <div className="absolute left-0 top-10 z-40 w-60 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-1.5 shadow-lg">
                <p className="px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {t('shell.selectWorkspace')}
                </p>
                {workspaces.map((ws) => (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      selectWorkspace(ws.id);
                      setWsMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                  >
                    <span className="truncate font-medium">{ws.name}</span>
                    {ws.id === activeWorkspace.id && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Quick Import + Language Picker + Theme Switcher + Tutor Dock + User Profile */}
      <div className="flex shrink-0 items-center gap-2">
        {activeRoute !== 'import' && (
          <button
            type="button"
            onClick={() => navigate('import')}
            className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t('shell.importSource')}</span>
          </button>
        )}

        {/* Global Select-Then-Confirm Language Switcher */}
        <LanguageConfirmPicker align="right" size="sm" />

        {/* Theme Selector Popover */}
        <div className="relative">
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={themeMenuOpen}
            aria-haspopup="menu"
            onClick={() => {
              setThemeMenuOpen((o) => !o);
              setProfileMenuOpen(false);
              setWsMenuOpen(false);
            }}
            leftIcon={
              resolvedTheme === 'dark' ? (
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5" />
              )
            }
            rightIcon={<ChevronDown className="h-3 w-3 opacity-70" />}
          >
            <span className="hidden sm:inline">
              {themeMode === 'system'
                ? t('theme.system')
                : themeMode === 'dark'
                  ? t('theme.dark')
                  : t('theme.light')}
            </span>
          </Button>

          {themeMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-10 z-40 w-64 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-1.5 shadow-lg"
            >
              <p className="px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {t('settings.visualMode')}
              </p>
              {themeOptions.map((opt) => (
                <button
                  key={opt.mode}
                  role="menuitemradio"
                  aria-checked={themeMode === opt.mode}
                  type="button"
                  onClick={() => {
                    setThemeMode(opt.mode);
                    setThemeMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="text-[var(--color-text-secondary)]">{opt.icon}</span>
                    <span>{opt.label}</span>
                  </span>
                  {themeMode === opt.mode && (
                    <Check className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                  )}
                </button>
              ))}

              <div className="my-1.5 border-t border-[var(--color-border-default)]" />
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setThemeMenuOpen(false);
                  openThemeValidator();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-action-primary)]/10 cursor-pointer"
              >
                <Columns2 className="h-3.5 w-3.5 shrink-0" />
                <span>{t('nav.themeValidator')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Discreet Member Pass Trigger ("O Meu Passe Kudu") */}
        {isAuthenticated && user && (
          <button
            type="button"
            onClick={openMemberPass}
            title={L({
              pt: 'Abrir o teu Passe de Membro Kudula',
              en: 'Open your Kudula Member Pass',
              fr: 'Ouvrir votre Passe de Membre Kudula',
            })}
            className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/18 transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>
              {L({
                pt: 'O Meu Passe Kudu',
                en: 'My Kudu Pass',
                fr: 'Mon Passe Kudu',
              })}
            </span>
          </button>
        )}

        {/* Tutor Kudu Dock Quick Toggle */}
        <Button
          variant={tutorDockState === 'expanded' ? 'primary' : 'ghost'}
          size="sm"
          title={t('shell.openTutor')}
          onClick={() =>
            setTutorDockState(tutorDockState === 'expanded' ? 'collapsed' : 'expanded')
          }
          leftIcon={<PanelRight className="h-3.5 w-3.5" />}
        >
          <span className="hidden md:inline">{t('shell.openTutor')}</span>
        </Button>

        {/* Plan Status Indicator Pill (Top Navbar — opens Plans & Multicaixa Express Checkout Modal) */}
        {isAuthenticated && user && (() => {
          const planCode = billingStatus?.planCode ?? currentPlan.code;
          const status = billingStatus?.status ?? 'free';
          const remainingDays = billingStatus?.remainingDays ?? 7;

          if (status === 'pending_verification') {
            return (
              <button
                type="button"
                onClick={() => openCheckoutModal()}
                title="Acesso provisório de 24h ativo enquanto validamos o teu comprovativo Multicaixa Express"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-500/12 px-2.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Passe Ativo (Em verificação)</span>
                <span className="sm:hidden">Em verificação</span>
              </button>
            );
          }

          if (planCode === 'exam_pass_7d' && status === 'active') {
            const validUntil = formatPrepaidExpiryDatePt(billingStatus?.expiresAt);
            return (
              <button
                type="button"
                onClick={() => openCheckoutModal()}
                title={
                  validUntil
                    ? `Passe Modo Exame — 7 Dias · Válido até ${validUntil}`
                    : 'Passe Modo Exame — 7 Dias ativo'
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-500/45 bg-gradient-to-r from-emerald-500/15 to-amber-500/15 px-2.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:from-emerald-500/22 hover:to-amber-500/22 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  Passe Exame • {validUntil ? `Válido até ${validUntil}` : `${remainingDays}d`}
                </span>
              </button>
            );
          }

          if (planCode !== 'free' && status === 'active') {
            const validUntil = formatPrepaidExpiryDatePt(billingStatus?.expiresAt);
            return (
              <button
                type="button"
                onClick={() => openCheckoutModal()}
                title={
                  billingStatus?.isUnlimited
                    ? `${currentPlan.name} · Acesso Vitalício`
                    : validUntil
                      ? `${currentPlan.name} · Válido até ${validUntil}`
                      : `${currentPlan.name} ativo`
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Crown className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {currentPlan.name}
                  {!billingStatus?.isUnlimited && validUntil ? ` · ${validUntil}` : ''}
                </span>
              </button>
            );
          }

          const wasPreviouslyPaid = Boolean(billingStatus?.wasPreviouslyPaid);

          return (
            <button
              type="button"
              onClick={() => openCheckoutModal()}
              title="Ver planos pré-pagos e Passe Modo Exame — 7 Dias (5.000 Kz)"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-subtle)] px-2.5 text-[11px] font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Zap className="h-3 w-3 shrink-0 text-[var(--color-action-primary)]" />
              <span className="hidden sm:inline">
                {wasPreviouslyPaid ? 'Plano Grátis • Reativar Plano' : 'Plano Grátis • Ver Planos'}
              </span>
              <span className="sm:hidden">{wasPreviouslyPaid ? 'Reativar' : 'Planos'}</span>
            </button>
          );
        })()}

        {/* User / Session Menu */}
        <div className="relative">
          <button
            type="button"
            aria-label={t('nav.accountMenu')}
            aria-expanded={profileMenuOpen}
            onClick={() => {
              setProfileMenuOpen((o) => !o);
              setThemeMenuOpen(false);
              setWsMenuOpen(false);
            }}
            className="flex items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] pl-2.5 pr-1.5 py-1 hover:border-[var(--color-border-strong)] cursor-pointer"
          >
            {isAuthenticated && user && (
              <div className="hidden sm:block text-right leading-tight">
                <p className="max-w-[120px] truncate text-xs font-semibold text-[var(--color-text-primary)]">
                  {user.name}
                </p>
                <p className="max-w-[120px] truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                  {user.courseOrFocus || user.institution}
                </p>
              </div>
            )}
            <UserAvatar user={isAuthenticated ? user : null} size="xs" rounded="lg" />
          </button>

          {profileMenuOpen && (
            <div className="absolute right-0 top-11 z-40 w-72 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-2 shadow-lg">
              {isAuthenticated && user ? (
                <>
                  <div className="border-b border-[var(--color-border-default)] px-2.5 pb-3 pt-1.5">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setAvatarModalOpen(true);
                        }}
                        title={L({
                          pt: 'Alterar foto do perfil',
                          en: 'Change profile photo',
                          fr: 'Modifier la photo de profil',
                        })}
                        className="group relative shrink-0 rounded-xl cursor-pointer"
                      >
                        <UserAvatar user={user} size="md" rounded="xl" />
                        <span className="absolute -bottom-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[var(--color-bg-elevated)] bg-[var(--color-action-primary)] text-[var(--color-action-text)] shadow-xs">
                          <Camera className="h-2.5 w-2.5" />
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                          {user.name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                          {user.email}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--color-action-primary)]">
                          {profileLabel}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setAvatarModalOpen(true);
                      }}
                      className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]/50 hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                      <span>
                        {L({
                          pt: 'Alterar foto do avatar',
                          en: 'Change avatar photo',
                          fr: "Modifier la photo d'avatar",
                        })}
                      </span>
                    </button>
                  </div>

                  {/* Quick KUDU Mascot Show/Hide Toggle synced with Settings */}
                  <div className="border-b border-[var(--color-border-default)] py-2 px-1">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={kuduSnapshot.preferences.visible}
                      onClick={() =>
                        void updateKuduPreferences({
                          visible: !kuduSnapshot.preferences.visible,
                        })
                      }
                      className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {kuduSnapshot.preferences.visible ? (
                          <Eye className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                        ) : (
                          <EyeOff className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                            {L({
                              pt: 'Mascote Tutor KUDU',
                              en: 'KUDU Tutor Mascot',
                              fr: 'Mascotte Tuteur KUDU',
                            })}
                          </p>
                          <p className="truncate text-[10.5px] text-[var(--color-text-muted)]">
                            {kuduSnapshot.preferences.visible
                              ? L({
                                  pt: 'Visível na plataforma',
                                  en: 'Visible across platform',
                                  fr: 'Visible sur la plateforme',
                                })
                              : L({
                                  pt: 'Oculta (clique para mostrar)',
                                  en: 'Hidden (click to show)',
                                  fr: 'Masquée (cliquer pour afficher)',
                                })}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          kuduSnapshot.preferences.visible
                            ? 'bg-[var(--color-action-primary)]'
                            : 'bg-[var(--color-border-strong)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                            kuduSnapshot.preferences.visible ? 'translate-x-4.5' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  {/* Interactive Member Pass Reopen Entry */}
                  <div className="border-b border-[var(--color-border-default)] py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openMemberPass();
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/8 px-2.5 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-amber-500/15 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span className="truncate">
                          {L({
                            pt: 'O Meu Passe Kudu',
                            en: 'My Kudu Pass',
                            fr: 'Mon Passe Kudu',
                          })}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-300 shrink-0">
                        {formatMemberPassNumber(user.memberNumber)}
                        {(user.referralsCount ?? 0) > 0 ? ` · ${user.referralsCount}` : ''}
                      </span>
                    </button>
                  </div>

                  {/* Plan & Subscription Quick Links */}
                  <div className="border-b border-[var(--color-border-default)] py-1.5 space-y-0.5">
                    <p className="px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {L({
                        pt: 'Plano e Subscrição',
                        en: 'Plan & Subscription',
                        fr: 'Plan et Abonnement',
                      })}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openSubscriptionArea('my-plan');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <CreditCard className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                        <span>{L({ pt: 'Meu plano', en: 'My plan', fr: 'Mon plan' })}</span>
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                        {currentPlan.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openSubscriptionArea('plans');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                    >
                      <Layers className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                      <span>
                        {L({
                          pt: 'Planos e preços',
                          en: 'Plans & pricing',
                          fr: 'Plans et tarifs',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openSubscriptionArea('usage');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                    >
                      <BarChart3 className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                      <span>
                        {L({
                          pt: 'Consumo e créditos',
                          en: 'Usage & credits',
                          fr: 'Consommation et crédits',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openSubscriptionArea('payments');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                    >
                      <ReceiptText className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                      <span>
                        {L({
                          pt: 'Histórico de pagamentos',
                          en: 'Payment history',
                          fr: 'Historique des paiements',
                        })}
                      </span>
                    </button>
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('admin');
                        }}
                        className="mt-1 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                          <span>Admin Console</span>
                        </span>
                        <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                          /admin
                        </span>
                      </button>
                    )}
                    {hasInstitutionalAccess ? (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('institutional');
                        }}
                        className="mt-1 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                          <span>Painel Institucional</span>
                        </span>
                        <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                          /institucional
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          openSettingsAtSection('profile');
                        }}
                        className="mt-1 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                          <span>Entrar numa Turma / Organização</span>
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="pt-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openSettingsAtSection('profile');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                    >
                      <Settings className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                      <span>
                        {L({
                          pt: 'Definições da conta',
                          en: 'Account settings',
                          fr: 'Paramètres du compte',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        replaySplash();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                      <span>{t('nav.replaySplash')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        signOut();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--color-status-error)] hover:bg-[var(--color-status-error)]/10 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t('nav.signOut')}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-2 text-center">
                  <p className="text-xs font-medium text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Sessão não iniciada',
                      en: 'Not signed in',
                      fr: 'Session non ouverte',
                    })}
                  </p>
                  <Button
                    size="sm"
                    className="mt-3 w-full"
                    leftIcon={<LogIn className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setAuthScreen('login');
                    }}
                  >
                    {t('auth.goLogin')}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <AvatarEditorModal open={avatarModalOpen} onClose={() => setAvatarModalOpen(false)} />
    </header>
  );
}
