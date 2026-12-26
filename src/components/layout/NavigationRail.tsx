import React from 'react';
import {
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  GraduationCap,
  Home,
  Layers,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import { pickLocale } from '@/src/lib/i18n';
import type { RouteId } from '@/src/types/contracts';
import { UserAvatar } from '../profile/UserAvatar';
import { BrandLogo } from '../ui/BrandLogo';

interface NavItem {
  id: Exclude<RouteId, 'theme-validator'> | 'courses' | 'practice';
  labelKey:
    | 'nav.home'
    | 'nav.library'
    | 'nav.import'
    | 'nav.studio'
    | 'nav.courses'
    | 'nav.practice'
    | 'nav.career';
  icon: React.ReactNode;
}

const MAIN_NAV_ITEMS: NavItem[] = [
  {
    id: 'home',
    labelKey: 'nav.home',
    icon: <Home className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'library',
    labelKey: 'nav.library',
    icon: <BookOpen className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'import',
    labelKey: 'nav.import',
    icon: <Upload className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'studio',
    labelKey: 'nav.studio',
    icon: <Layers className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'courses',
    labelKey: 'nav.courses',
    icon: <GraduationCap className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'practice',
    labelKey: 'nav.practice',
    icon: <ClipboardCheck className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'career',
    labelKey: 'nav.career',
    icon: <Compass className="h-[18px] w-[18px] shrink-0" />,
  },
];

function NavList({ expanded }: { expanded: boolean }) {
  const { activeRoute, navigate, studioTab, setStudioTab, documents, hasInstitutionalAccess, t, locale } = useApp();

  const handleSelectNav = (id: NavItem['id']) => {
    if (id === 'courses') {
      setStudioTab('courses');
      navigate('studio');
      return;
    }
    if (id === 'practice') {
      if (studioTab !== 'flashcards' && studioTab !== 'quiz') {
        setStudioTab('flashcards');
      }
      navigate('studio');
      return;
    }
    if (id === 'studio' && (studioTab === 'courses' || studioTab === 'flashcards' || studioTab === 'quiz')) {
      setStudioTab('overview');
    }
    navigate(id);
  };

  return (
    <nav
      aria-label={pickLocale(locale, { pt: 'Navegação principal', en: 'Primary navigation', fr: 'Navigation principale' })}
      className="flex-1 space-y-1.5 px-2 py-3"
    >
      {MAIN_NAV_ITEMS.map((item) => {
        const isPracticeTab = studioTab === 'flashcards' || studioTab === 'quiz';
        const isActive =
          item.id === 'courses'
            ? activeRoute === 'studio' && studioTab === 'courses'
            : item.id === 'practice'
              ? activeRoute === 'studio' && isPracticeTab
              : item.id === 'studio'
                ? activeRoute === 'studio' && studioTab !== 'courses' && !isPracticeTab
                : activeRoute === item.id;
        const label = t(item.labelKey);
        return (
          <button
            key={item.id}
            type="button"
            title={!expanded ? label : undefined}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => handleSelectNav(item.id)}
            className={`group flex w-full items-center rounded-xl transition-all duration-150 cursor-pointer ${
              expanded
                ? 'justify-between gap-2.5 px-3 py-2.5 text-left'
                : 'flex-col justify-center gap-1 px-1 py-2'
            } ${
              isActive
                ? 'bg-[var(--color-bg-container)] text-[var(--color-text-primary)] font-semibold shadow-xs'
                : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] font-medium'
            }`}
          >
            <span className={`flex items-center ${expanded ? 'gap-3 min-w-0' : 'flex-col gap-1'}`}>
              <span
                className={
                  isActive
                    ? 'text-[var(--color-action-primary)]'
                    : 'text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)]'
                }
              >
                {item.icon}
              </span>
              {expanded ? (
                <span className="truncate text-sm">{label}</span>
              ) : (
                <span className="text-[10px] leading-none tracking-tight truncate max-w-[60px]">
                  {label}
                </span>
              )}
            </span>
            {expanded && item.id === 'library' && documents.length > 0 && (
              <span className="rounded-md bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)] tabular-nums">
                {documents.length}
              </span>
            )}
            {expanded && item.id === 'career' && (
              <span className="rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {pickLocale(locale, { pt: 'Base F7', en: 'F7 Base', fr: 'Base F7' })}
              </span>
            )}
          </button>
        );
      })}
      {hasInstitutionalAccess && (
        <button
          type="button"
          title={!expanded ? 'Painel Institucional' : undefined}
          aria-current={activeRoute === 'institutional' ? 'page' : undefined}
          onClick={() => navigate('institutional')}
          className={`group flex w-full items-center rounded-xl transition-all duration-150 cursor-pointer ${
            expanded
              ? 'justify-between gap-2.5 px-3 py-2.5 text-left'
              : 'flex-col justify-center gap-1 px-1 py-2'
          } ${
            activeRoute === 'institutional'
              ? 'bg-[var(--color-bg-container)] text-[var(--color-text-primary)] font-semibold shadow-xs'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] font-medium'
          }`}
        >
          <span className={`flex items-center ${expanded ? 'gap-3 min-w-0' : 'flex-col gap-1'}`}>
            <span
              className={
                activeRoute === 'institutional'
                  ? 'text-[var(--color-action-primary)]'
                  : 'text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)]'
              }
            >
              <Building2 className="h-[18px] w-[18px] shrink-0" />
            </span>
            {expanded ? (
              <span className="truncate text-sm">Institucional</span>
            ) : (
              <span className="text-[10px] leading-none tracking-tight truncate max-w-[60px]">
                Instit.
              </span>
            )}
          </span>
        </button>
      )}
    </nav>
  );
}

export function NavigationRail() {
  const {
    activeRoute,
    railExpanded,
    toggleRail,
    mobileNavOpen,
    setMobileNavOpen,
    navigate,
    user,
    t,
    locale,
  } = useApp();

  const settingsActive = activeRoute === 'settings' || activeRoute === 'theme-validator';
  const initials = user
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'KD';

  return (
    <>
      {/* Desktop Rail (68px collapsed <-> 240px expanded) */}
      <aside
        aria-label={pickLocale(locale, { pt: 'Barra lateral de navegação', en: 'Navigation sidebar', fr: 'Barre latérale de navigation' })}
        className={`hidden md:flex shrink-0 flex-col border-r border-[var(--color-border-default)] bg-[var(--color-bg-surface)] transition-[width] duration-200 ease-out ${
          railExpanded ? 'w-60' : 'w-[72px]'
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-[var(--color-border-default)] px-3 ${
            railExpanded ? 'justify-between' : 'justify-center'
          }`}
        >
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label={pickLocale(locale, { pt: 'Ir para o início da Kudula Learning Studio', en: 'Go to Kudula Learning Studio home', fr: "Aller à l'accueil Kudula Learning Studio" })}
            className="flex items-center overflow-hidden cursor-pointer"
          >
            <BrandLogo variant={railExpanded ? 'full' : 'emblem'} size="sm" showStudioSubtitle={railExpanded} />
          </button>
          {railExpanded && (
            <button
              type="button"
              onClick={toggleRail}
              aria-label={t('nav.collapse')}
              title={t('nav.collapse')}
              className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        <NavList expanded={railExpanded} />

        {/* Bottom Settings + User Badge + Expand Toggle */}
        <div className="border-t border-[var(--color-border-default)] p-2 space-y-1.5">
          <button
            type="button"
            onClick={() => navigate('settings')}
            aria-current={settingsActive ? 'page' : undefined}
            title={!railExpanded ? t('nav.settings') : undefined}
            className={`flex w-full items-center rounded-xl transition-colors cursor-pointer ${
              railExpanded
                ? 'gap-3 px-3 py-2.5 text-left'
                : 'flex-col justify-center gap-1 px-1 py-2'
            } ${
              settingsActive
                ? 'bg-[var(--color-bg-container)] text-[var(--color-text-primary)] font-semibold'
                : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] font-medium'
            }`}
          >
            <Settings
              className={`h-[18px] w-[18px] shrink-0 ${
                settingsActive ? 'text-[var(--color-action-primary)]' : ''
              }`}
            />
            {railExpanded ? (
              <span className="truncate text-sm">{t('nav.settings')}</span>
            ) : (
              <span className="text-[10px] leading-none truncate max-w-[60px]">{t('nav.settings')}</span>
            )}
          </button>

          {railExpanded ? (
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="flex w-full items-center gap-2.5 rounded-xl bg-[var(--color-bg-subtle)] px-2.5 py-2 text-left hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
            >
              <UserAvatar user={user} size="sm" rounded="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                  {user?.name || pickLocale(locale, { pt: 'Conta Kudula', en: 'Kudula Account', fr: 'Compte Kudula' })}
                </p>
                <p className="truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                  {user?.institution || 'Kudula Learning Studio'}
                </p>
              </div>
            </button>
          ) : (
            <div className="flex flex-col items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={toggleRail}
                aria-label={t('nav.expand')}
                title={t('nav.expand')}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                title={user?.name || pickLocale(locale, { pt: 'Perfil', en: 'Profile', fr: 'Profil' })}
                className="rounded-xl shadow-xs hover:opacity-90 cursor-pointer"
              >
                <UserAvatar user={user} size="md" rounded="xl" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-slate-950/50 backdrop-blur-[1px]"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="flex h-full w-64 flex-col border-r border-[var(--color-border-default)] bg-[var(--color-bg-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-[var(--color-border-default)] px-4">
              <BrandLogo variant="full" size="sm" showStudioSubtitle />
              <button
                type="button"
                aria-label={pickLocale(locale, { pt: 'Fechar menu', en: 'Close menu', fr: 'Fermer le menu' })}
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <NavList expanded />
            <div className="border-t border-[var(--color-border-default)] p-2">
              <button
                type="button"
                onClick={() => navigate('settings')}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                  settingsActive
                    ? 'bg-[var(--color-bg-container)] text-[var(--color-text-primary)] font-semibold'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                }`}
              >
                <Settings className="h-4 w-4" />
                <span>{t('nav.settings')}</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
