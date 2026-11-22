import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  Columns2,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelRight,
  RotateCcw,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import type { RouteId, ThemeMode } from '@/src/types/contracts';
import { Button } from '../ui/Button';

const ROUTE_TITLES: Record<RouteId, { section: string; page: string }> = {
  onboarding: { section: 'Onboarding', page: 'Calibração Inicial' },
  home: { section: 'Kudula Workspace', page: 'Início' },
  library: { section: 'Smart Library', page: 'Biblioteca Pessoal' },
  import: { section: 'Smart Library', page: 'Importação de Fontes' },
  studio: { section: 'Aprendizagem', page: 'Estúdio de Aprendizagem' },
  career: { section: 'Arquitectura F7', page: 'Career Hub — Base Estratégica' },
  settings: { section: 'Plataforma', page: 'Configurações' },
  'theme-validator': { section: 'Validação DS v2.0', page: 'Comparador Light/Dark (SCR-210)' },
};

const THEME_OPTIONS: Array<{ mode: ThemeMode; label: string; icon: React.ReactNode }> = [
  { mode: 'light', label: 'Canónico Claro (Daylight)', icon: <Sun className="h-3.5 w-3.5" /> },
  { mode: 'dark', label: 'Obsidian Navy (Escuro)', icon: <Moon className="h-3.5 w-3.5" /> },
  { mode: 'system', label: 'Sincronizar SO', icon: <Monitor className="h-3.5 w-3.5" /> },
];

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
    signInFoundation,
    signOut,
    navigate,
    replaySplash,
  } = useApp();

  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [wsMenuOpen, setWsMenuOpen] = useState(false);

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

  const routeInfo = ROUTE_TITLES[activeRoute];
  const initials = user
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'KD';

  return (
    <header
      ref={headerRef}
      className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 lg:px-6"
    >
      {/* Left: Mobile menu + Kudula Workspace Identity + Institution + Workspace Picker */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          aria-label="Abrir navegação"
          onClick={() => setMobileNavOpen(true)}
          className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav aria-label="Caminho actual" className="flex min-w-0 items-center gap-2 text-sm">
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
                  Workspaces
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

      {/* Right: Quick Import + Theme Switcher (+ SCR-210 Shortcut) + Tutor Dock + User Profile */}
      <div className="flex shrink-0 items-center gap-2">
        {activeRoute !== 'import' && (
          <button
            type="button"
            onClick={() => navigate('import')}
            className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Importar</span>
          </button>
        )}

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
                ? 'Sistema'
                : themeMode === 'dark'
                  ? 'Escuro'
                  : 'Claro'}
            </span>
          </Button>

          {themeMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-10 z-40 w-64 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-1.5 shadow-lg"
            >
              <p className="px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Tema Visual
              </p>
              {THEME_OPTIONS.map((opt) => (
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
                <span>Validar Temas (SCR-210)</span>
              </button>
            </div>
          )}
        </div>

        {/* Tutor Kudu Dock Quick Toggle */}
        <Button
          variant={tutorDockState === 'expanded' ? 'primary' : 'ghost'}
          size="sm"
          title="Alternar Tutor Kudu Dock"
          onClick={() =>
            setTutorDockState(tutorDockState === 'expanded' ? 'collapsed' : 'expanded')
          }
          leftIcon={<PanelRight className="h-3.5 w-3.5" />}
        >
          <span className="hidden md:inline">Tutor Kudu</span>
        </Button>

        {/* User / Session Menu */}
        <div className="relative">
          <button
            type="button"
            aria-label="Menu da conta e sessão"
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
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] font-mono text-[11px] font-semibold text-white">
              {isAuthenticated ? initials : <User className="h-3.5 w-3.5" />}
            </span>
          </button>

          {profileMenuOpen && (
            <div className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-2 shadow-lg">
              {isAuthenticated && user ? (
                <>
                  <div className="border-b border-[var(--color-border-default)] px-2.5 pb-2.5 pt-1">
                    <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      {user.email}
                    </p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[var(--color-action-primary)]">
                      {user.profileType === 'general_education'
                        ? 'Estudante · Ensino Geral'
                        : user.profileType === 'autodidact'
                          ? 'Perfil Autodidata'
                          : user.profileType === 'professional'
                            ? 'Profissional / Formando'
                            : 'Estudante Universitário'}
                    </p>
                  </div>
                  <div className="pt-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('settings');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                    >
                      <User className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                      <span>Perfil e Configurações (SCR-94)</span>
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
                      <span>Rever Splash Screen (SCR-01)</span>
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
                      <span>Terminar sessão</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-2 text-center">
                  <p className="text-xs font-medium text-[var(--color-text-primary)]">
                    Sessão não iniciada
                  </p>
                  <Button
                    size="sm"
                    className="mt-3 w-full"
                    leftIcon={<LogIn className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setProfileMenuOpen(false);
                      signInFoundation();
                    }}
                  >
                    Iniciar sessão
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
