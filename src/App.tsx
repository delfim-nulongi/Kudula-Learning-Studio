import React from 'react';
import { AppShell } from '@/src/components/layout/AppShell';
import { ErrorState } from '@/src/components/ui/States';
import { ToastContainer } from '@/src/components/ui/ToastContainer';
import { AdminConsoleView } from '@/src/features/admin/AdminConsoleView';
import { AuthFlowRouter } from '@/src/features/auth/AuthFlowRouter';
import { CareerHubView } from '@/src/features/career/CareerHubView';
import { DashboardShellView } from '@/src/features/dashboard/DashboardShellView';
import { InstitutionalPortalView } from '@/src/features/institutional/InstitutionalPortalView';
import { DocumentReaderModal } from '@/src/features/library/DocumentReaderModal';
import { ImportSourceView } from '@/src/features/library/ImportSourceView';
import { LegalCenterView } from '@/src/features/legal/LegalCenterView';
import { LibraryShellView } from '@/src/features/library/LibraryShellView';
import { PlansCheckoutModal } from '@/src/features/billing/PlansCheckoutModal';
import { WelcomeMemberCardModal } from '@/src/features/member-pass/WelcomeMemberCardModal';
import { OnboardingFlowRouter } from '@/src/features/onboarding/OnboardingFlowRouter';
import { SettingsView } from '@/src/features/settings/SettingsView';
import { SplashScreen } from '@/src/features/splash/SplashScreen';
import { StudioShellView } from '@/src/features/studio/StudioShellView';
import { ThemeComparatorView } from '@/src/features/theme-validator/ThemeComparatorView';
import { getApiLocale } from '@/src/lib/api/client';
import { CommercialProvider } from '@/src/lib/commercial/commercialContext';
import { pickLocale } from '@/src/lib/i18n';
import { KuduProvider } from '@/src/lib/kudu/kuduContext';
import { AppProvider, useApp } from '@/src/stores/appContext';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message:
        error?.message ||
        pickLocale(getApiLocale(), {
          pt: 'Ocorreu um erro inesperado na interface.',
          en: 'An unexpected interface error occurred.',
          fr: 'Une erreur d’interface inattendue s’est produite.',
        }),
    };
  }

  render() {
    if (this.state.hasError) {
      const title = pickLocale(getApiLocale(), {
        pt: 'Erro na renderização da aplicação',
        en: 'Application rendering error',
        fr: 'Erreur de rendu de l’application',
      });
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg-canvas)] p-6">
          <div className="w-full max-w-lg">
            <ErrorState
              title={title}
              description={this.state.message}
              onRetry={() => this.setState({ hasError: false, message: '' })}
            />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function KudulaWorkspaceRouter() {
  const { showSplash, isAuthenticated, activeRoute, user, navigate } = useApp();

  React.useEffect(() => {
    if (isAuthenticated && activeRoute === 'admin' && user?.role !== 'admin') {
      navigate('home');
      try {
        window.history.replaceState({}, '', '/');
      } catch {
        // Ignore history errors in restricted frames
      }
    }
  }, [isAuthenticated, activeRoute, user?.role, navigate]);

  // SCR-01 / SCR-158 — Splash Screen
  if (showSplash) {
    return <SplashScreen />;
  }

  // SCR-02..SCR-06 — F1 Authentication, Registration & OTP Recovery Flow
  if (!isAuthenticated) {
    return <AuthFlowRouter />;
  }

  // SCR-196 — Post-Registration Multi-Profile Onboarding (Autodidact, University, Executive)
  if (activeRoute === 'onboarding') {
    return <OnboardingFlowRouter />;
  }

  const isVerifiedAdmin = user?.role === 'admin';

  // Authenticated Workspace Shell (F1 Core 1.0: SCR-07, SCR-10, SCR-11, Studio, SCR-94, /admin, SCR-210)
  return (
    <AppShell>
      {(activeRoute === 'home' || (activeRoute === 'admin' && !isVerifiedAdmin)) && (
        <DashboardShellView />
      )}
      {activeRoute === 'library' && <LibraryShellView />}
      {activeRoute === 'import' && <ImportSourceView />}
      {activeRoute === 'studio' && <StudioShellView />}
      {activeRoute === 'career' && <CareerHubView />}
      {activeRoute === 'settings' && <SettingsView />}
      {activeRoute === 'admin' && isVerifiedAdmin && <AdminConsoleView />}
      {activeRoute === 'institutional' && <InstitutionalPortalView />}
      {activeRoute === 'theme-validator' && <ThemeComparatorView />}
      <DocumentReaderModal />
    </AppShell>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <CommercialProvider>
          <KuduProvider>
            <KudulaWorkspaceRouter />
            <PlansCheckoutModal />
            <WelcomeMemberCardModal />
            <LegalCenterView />
            <ToastContainer />
          </KuduProvider>
        </CommercialProvider>
      </AppProvider>
    </AppErrorBoundary>
  );
}
