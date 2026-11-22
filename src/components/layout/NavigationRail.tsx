import React from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Home,
  Layers,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import type { RouteId } from '@/src/types/contracts';
import { BrandLogo } from '../ui/BrandLogo';

interface NavItem {
  id: Exclude<RouteId, 'theme-validator'>;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}

const MAIN_NAV_ITEMS: NavItem[] = [
  {
    id: 'home',
    label: 'Início',
    shortLabel: 'Início',
    icon: <Home className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'library',
    label: 'Biblioteca',
    shortLabel: 'Biblio',
    icon: <BookOpen className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'import',
    label: 'Importar Fonte',
    shortLabel: 'Importar',
    icon: <Upload className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'studio',
    label: 'Estúdio',
    shortLabel: 'Estúdio',
    icon: <Layers className="h-[18px] w-[18px] shrink-0" />,
  },
  {
    id: 'career',
    label: 'Career Hub',
    shortLabel: 'Carreira',
    icon: <Compass className="h-[18px] w-[18px] shrink-0" />,
  },
];

function NavList({ expanded }: { expanded: boolean }) {
  const { activeRoute, navigate, documents } = useApp();

  return (
    <nav aria-label="Navegação principal" className="flex-1 space-y-1.5 px-2 py-3">
      {MAIN_NAV_ITEMS.map((item) => {
        const isActive = activeRoute === item.id;
        return (
          <button
            key={item.id}
            type="button"
            title={!expanded ? item.label : undefined}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => navigate(item.id)}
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
                <span className="truncate text-sm">{item.label}</span>
              ) : (
                <span className="text-[10px] leading-none tracking-tight">{item.shortLabel}</span>
              )}
            </span>
            {expanded && item.id === 'library' && documents.length > 0 && (
              <span className="rounded-md bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)] tabular-nums">
                {documents.length}
              </span>
            )}
            {expanded && item.id === 'career' && (
              <span className="rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Base F7
              </span>
            )}
          </button>
        );
      })}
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
        aria-label="Barra lateral de navegação"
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
            aria-label="Ir para o início da Kudula"
            className="flex items-center overflow-hidden cursor-pointer"
          >
            <BrandLogo variant={railExpanded ? 'full' : 'emblem'} size="sm" />
          </button>
          {railExpanded && (
            <button
              type="button"
              onClick={toggleRail}
              aria-label="Recolher barra lateral"
              title="Recolher barra lateral"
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
            title={!railExpanded ? 'Configurações' : undefined}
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
              <span className="truncate text-sm">Configurações</span>
            ) : (
              <span className="text-[10px] leading-none">Ajustes</span>
            )}
          </button>

          {railExpanded ? (
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="flex w-full items-center gap-2.5 rounded-xl bg-[var(--color-bg-subtle)] px-2.5 py-2 text-left hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] font-mono text-xs font-semibold text-white">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                  {user?.name || 'Conta Kudula'}
                </p>
                <p className="truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                  {user?.institution || 'Kudula Core 1.0'}
                </p>
              </div>
            </button>
          ) : (
            <div className="flex flex-col items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={toggleRail}
                aria-label="Expandir barra lateral"
                title="Expandir barra lateral"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                title={user?.name || 'Perfil'}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-navy)] font-mono text-xs font-semibold text-white shadow-xs hover:opacity-90 cursor-pointer"
              >
                {initials}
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
              <BrandLogo variant="full" size="sm" />
              <button
                type="button"
                aria-label="Fechar menu"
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
                <span>Configurações</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
