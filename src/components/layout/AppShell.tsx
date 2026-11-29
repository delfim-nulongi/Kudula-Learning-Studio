import React, { useEffect } from 'react';
import { useApp } from '@/src/stores/appContext';
import { AppHeader } from './AppHeader';
import { ContextualBottomBar } from './ContextualBottomBar';
import { NavigationRail } from './NavigationRail';
import { TutorKuduDock } from './TutorKuduDock';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeRoute } = useApp();
  const isStudioRoute = activeRoute === 'studio';

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlHeight = html.style.height;
    const prevBodyHeight = body.style.height;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.height = '100%';
    body.style.height = '100%';
    window.scrollTo(0, 0);

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.height = prevHtmlHeight;
      body.style.height = prevBodyHeight;
    };
  }, []);

  return (
    <div className="flex h-dvh max-h-dvh w-full overflow-hidden bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      {/* Zone 1: Expandable/Collapsible Kudula Navigation Rail */}
      <NavigationRail />

      {/* Zones 2, 3, 4 + Contextual Bottom Bar */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {isStudioRoute ? (
            <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
              {children}
            </main>
          ) : (
            <>
              <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 sm:px-6 lg:px-8">
                <div className="mx-auto w-full max-w-6xl">{children}</div>
              </main>
              <TutorKuduDock />
            </>
          )}
        </div>

        <ContextualBottomBar />
      </div>
    </div>
  );
}
