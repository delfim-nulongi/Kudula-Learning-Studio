import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  kudulaApi,
  KudulaApiError,
  setApiAuthToken,
  streamTaskEvents,
} from '@/src/lib/api/client';
import type {
  AccountProfileType,
  AsyncTask,
  AuthScreenId,
  AuthSession,
  LibraryDocument,
  OnboardingUpdatePayload,
  ResolvedTheme,
  RouteId,
  SafetyProfile,
  StudioTabId,
  SystemReadiness,
  ThemeMode,
  TutorDockState,
  UserPreferences,
  UserProfile,
  UserRole,
  WorkspaceContext,
} from '@/src/types/contracts';

export interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

interface AppContextValue {
  // Theme state
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setThemeMode: (mode: ThemeMode) => void;

  // Splash & Auth Flow state (SCR-01..SCR-06)
  showSplash: boolean;
  dismissSplash: () => void;
  replaySplash: () => void;
  authScreen: AuthScreenId;
  setAuthScreen: (screen: AuthScreenId) => void;

  // Shell & navigation UI state
  activeRoute: RouteId;
  previousRoute: RouteId;
  navigate: (route: RouteId) => void;
  openThemeValidator: () => void;
  closeThemeValidator: () => void;
  railExpanded: boolean;
  setRailExpanded: (expanded: boolean) => void;
  toggleRail: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  tutorDockState: TutorDockState;
  setTutorDockState: (state: TutorDockState) => void;
  tutorDraft: string;
  setTutorDraft: (draft: string) => void;
  studioTab: StudioTabId;
  setStudioTab: (tab: StudioTabId) => void;

  // Session & server data state
  readiness: SystemReadiness | null;
  bootError: string | null;
  isBooting: boolean;
  bootstrapSystem: () => Promise<boolean>;
  user: UserProfile | null;
  sessionId: string | null;
  isAuthenticated: boolean;
  adoptAuthSession: (
    session: AuthSession,
    options?: { fromRegistration?: boolean },
  ) => Promise<void>;
  signInFoundation: (input?: {
    name?: string;
    email?: string;
    role?: UserRole;
    institution?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  switchRole: (role: UserRole) => Promise<void>;
  updateProfile: (patch: {
    name?: string;
    phone?: string;
    profileType?: AccountProfileType;
    institution?: string;
    courseOrFocus?: string;
    safetyProfile?: Partial<SafetyProfile>;
  }) => Promise<UserProfile>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<UserProfile>;
  updateOnboarding: (patch: OnboardingUpdatePayload) => Promise<UserProfile>;
  openOnboarding: (step?: number) => void;
  onboardingBannerDismissed: boolean;
  dismissOnboardingBanner: () => void;
  workspaces: WorkspaceContext[];
  activeWorkspace: WorkspaceContext | null;
  selectWorkspace: (id: string) => void;
  createWorkspace: (input: { name: string; description: string }) => Promise<WorkspaceContext>;

  // Smart Library documents state (F1)
  documents: LibraryDocument[];
  documentsLoading: boolean;
  refreshDocuments: () => Promise<LibraryDocument[]>;
  upsertLocalDocument: (doc: LibraryDocument) => void;
  removeLocalDocument: (docId: string) => void;
  activeReaderDocId: string | null;
  openDocumentReader: (docId: string) => void;
  closeDocumentReader: () => void;

  // Learning Studio cross-route bridge (F2)
  studioTargetDocId: string | null;
  openDocumentInStudio: (docId: string) => void;
  clearStudioTargetDoc: () => void;
  studioStatusSummary: {
    linkedCount: number;
    citationCount: number;
    pendingApprovals: number;
    lastSavedAt: string | null;
  };
  setStudioStatusSummary: (summary: {
    linkedCount: number;
    citationCount: number;
    pendingApprovals: number;
    lastSavedAt: string | null;
  }) => void;

  // Live SSE task state (shared between Canvas & Contextual Bottom Bar)
  activeTask: AsyncTask | null;
  startFoundationTask: (params: { title: string; requiresApproval: boolean }) => Promise<void>;
  approveActiveTask: () => Promise<void>;
  cancelActiveTask: () => Promise<void>;
  clearActiveTask: () => void;

  // Toasts
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_PREF_KEY = 'kudula.ui.theme';
const RAIL_PREF_KEY = 'kudula.ui.railExpanded';
const DOCK_PREF_KEY = 'kudula.ui.tutorDock';

function readStoredTheme(): ThemeMode {
  try {
    const val = window.localStorage.getItem(THEME_PREF_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // Ignore storage access failures in sandboxed frames
  }
  return 'light';
}

function readStoredRail(): boolean {
  try {
    const val = window.localStorage.getItem(RAIL_PREF_KEY);
    if (val === 'false') return false;
    if (val === 'true') return true;
  } catch {
    // Ignore
  }
  return false;
}

function readStoredDock(): TutorDockState {
  try {
    const val = window.localStorage.getItem(DOCK_PREF_KEY);
    if (val === 'expanded' || val === 'compact' || val === 'collapsed') return val;
  } catch {
    // Ignore
  }
  return 'collapsed';
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  // --- UI Preferences State ---
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);
  const [showSplash, setShowSplash] = useState(true);
  const [authScreen, setAuthScreen] = useState<AuthScreenId>('login');
  const [activeRoute, setActiveRoute] = useState<RouteId>('home');
  const [previousRoute, setPreviousRoute] = useState<RouteId>('home');
  const [railExpanded, setRailExpandedState] = useState<boolean>(readStoredRail);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [tutorDockState, setTutorDockStateRaw] = useState<TutorDockState>(readStoredDock);
  const [tutorDraft, setTutorDraft] = useState('');
  const [studioTab, setStudioTab] = useState<StudioTabId>('overview');

  // --- Server & Auth State ---
  const [readiness, setReadiness] = useState<SystemReadiness | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [isBooting, setIsBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceContext[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);

  // --- Smart Library Documents State ---
  const [documents, setDocuments] = useState<LibraryDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [activeReaderDocId, setActiveReaderDocId] = useState<string | null>(null);
  const [studioTargetDocId, setStudioTargetDocId] = useState<string | null>(null);
  const [studioStatusSummary, setStudioStatusSummary] = useState<{
    linkedCount: number;
    citationCount: number;
    pendingApprovals: number;
    lastSavedAt: string | null;
  }>({
    linkedCount: 0,
    citationCount: 0,
    pendingApprovals: 0,
    lastSavedAt: null,
  });
  const [onboardingBannerDismissed, setOnboardingBannerDismissed] = useState(false);

  // --- Active SSE Task ---
  const [activeTask, setActiveTask] = useState<AsyncTask | null>(null);
  const sseAbortRef = useRef<AbortController | null>(null);

  // --- Toasts ---
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const resolvedTheme: ResolvedTheme = themeMode === 'system' ? systemTheme : themeMode;

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setThemeMode = useCallback(
    (mode: ThemeMode) => {
      setThemeModeState(mode);
      try {
        window.localStorage.setItem(THEME_PREF_KEY, mode);
      } catch {
        // Ignore
      }
      if (sessionId) {
        kudulaApi
          .updatePreferences({ theme: mode })
          .then((res) => setUser(res.data))
          .catch(() => {
            // Non-blocking preference sync
          });
      }
    },
    [sessionId],
  );

  const setRailExpanded = useCallback((expanded: boolean) => {
    setRailExpandedState(expanded);
    try {
      window.localStorage.setItem(RAIL_PREF_KEY, String(expanded));
    } catch {
      // Ignore
    }
  }, []);

  const toggleRail = useCallback(() => {
    setRailExpanded(!railExpanded);
  }, [railExpanded, setRailExpanded]);

  const setTutorDockState = useCallback((next: TutorDockState) => {
    setTutorDockStateRaw(next);
    try {
      window.localStorage.setItem(DOCK_PREF_KEY, next);
    } catch {
      // Ignore
    }
  }, []);

  const navigate = useCallback((route: RouteId) => {
    setActiveRoute((current) => {
      if (current !== 'theme-validator' && route === 'theme-validator') {
        setPreviousRoute(current);
      }
      return route;
    });
    setMobileNavOpen(false);
  }, []);

  const openThemeValidator = useCallback(() => {
    navigate('theme-validator');
  }, [navigate]);

  const closeThemeValidator = useCallback(() => {
    setActiveRoute(previousRoute === 'theme-validator' ? 'settings' : previousRoute);
  }, [previousRoute]);

  const loadWorkspaces = useCallback(async () => {
    const res = await kudulaApi.listWorkspaces();
    setWorkspaces(res.data);
    setActiveWorkspaceId((current) => {
      if (current && res.data.some((w) => w.id === current)) return current;
      return res.data[0]?.id ?? null;
    });
  }, []);

  const refreshDocuments = useCallback(async (): Promise<LibraryDocument[]> => {
    setDocumentsLoading(true);
    try {
      const res = await kudulaApi.listDocuments();
      setDocuments(res.data);
      return res.data;
    } finally {
      setDocumentsLoading(false);
    }
  }, []);

  const upsertLocalDocument = useCallback((doc: LibraryDocument) => {
    setDocuments((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      if (!exists) return [doc, ...prev];
      return prev
        .map((d) => (d.id === doc.id ? doc : d))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  }, []);

  const removeLocalDocument = useCallback((docId: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    setActiveReaderDocId((current) => (current === docId ? null : current));
  }, []);

  const openDocumentReader = useCallback((docId: string) => {
    setActiveReaderDocId(docId);
    kudulaApi
      .updateDocument(docId, { markOpened: true })
      .then((res) => upsertLocalDocument(res.data))
      .catch(() => {
        // Non-blocking opened timestamp update
      });
  }, [upsertLocalDocument]);

  const closeDocumentReader = useCallback(() => {
    setActiveReaderDocId(null);
  }, []);

  const openDocumentInStudio = useCallback(
    (docId: string) => {
      setActiveReaderDocId(null);
      setStudioTargetDocId(docId);
      setStudioTab('reading');
      setTutorDockState('expanded');
      setActiveRoute('studio');
      setMobileNavOpen(false);
    },
    [setTutorDockState],
  );

  const clearStudioTargetDoc = useCallback(() => {
    setStudioTargetDocId(null);
  }, []);

  const adoptAuthSession = useCallback(
    async (session: AuthSession, options?: { fromRegistration?: boolean }) => {
      setApiAuthToken(session.token);
      setSessionId(session.sessionId);
      setUser(session.user);
      setOnboardingBannerDismissed(false);
      if (session.user.preferences?.theme) {
        setThemeModeState(session.user.preferences.theme);
      }
      await Promise.all([loadWorkspaces(), refreshDocuments()]);

      const onboardingStatus = session.user.onboarding?.status;
      const shouldStartOnboarding =
        Boolean(options?.fromRegistration) ||
        onboardingStatus === 'not_started' ||
        onboardingStatus === 'in_progress';

      setActiveRoute(shouldStartOnboarding ? 'onboarding' : 'home');
    },
    [loadWorkspaces, refreshDocuments],
  );

  const signInFoundation = useCallback(
    async (input?: {
      name?: string;
      email?: string;
      role?: UserRole;
      institution?: string;
    }) => {
      const sessionRes = await kudulaApi.createSession(input);
      await adoptAuthSession(sessionRes.data);
    },
    [adoptAuthSession],
  );

  const bootstrapSystem = useCallback(async (): Promise<boolean> => {
    setIsBooting(true);
    setBootError(null);
    try {
      const readyRes = await kudulaApi.getReadiness();
      setReadiness(readyRes.data);
      setIsBooting(false);
      return true;
    } catch (err) {
      const message =
        err instanceof KudulaApiError
          ? err.problem.detail
          : 'Não foi possível inicializar a fundação da Kudula.';
      setBootError(message);
      setIsBooting(false);
      return false;
    }
  }, []);

  useEffect(() => {
    bootstrapSystem();
    return () => {
      sseAbortRef.current?.abort();
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signOut = useCallback(async () => {
    sseAbortRef.current?.abort();
    try {
      await kudulaApi.logout();
    } catch {
      // Proceed with local cleanup even if token already expired
    }
    setApiAuthToken(null);
    setSessionId(null);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
    setDocuments([]);
    setActiveReaderDocId(null);
    setActiveTask(null);
    setAuthScreen('login');
    pushToast({
      tone: 'info',
      title: 'Sessão terminada',
      description: 'O token de sessão em memória foi revogado com segurança.',
    });
  }, [pushToast]);

  const switchRole = useCallback(
    async (role: UserRole) => {
      const res = await kudulaApi.updateRole(role);
      setUser(res.data);
      pushToast({
        tone: 'success',
        title: 'Perfil de contexto actualizado',
        description: `Papel activo alterado para ${role}.`,
      });
    },
    [pushToast],
  );

  const updateProfile = useCallback(
    async (patch: {
      name?: string;
      phone?: string;
      profileType?: AccountProfileType;
      institution?: string;
      courseOrFocus?: string;
      safetyProfile?: Partial<SafetyProfile>;
    }) => {
      const res = await kudulaApi.updateProfile(patch);
      setUser(res.data);
      return res.data;
    },
    [],
  );

  const updatePreferences = useCallback(async (patch: Partial<UserPreferences>) => {
    const res = await kudulaApi.updatePreferences(patch);
    setUser(res.data);
    if (patch.theme) {
      setThemeModeState(patch.theme);
      try {
        window.localStorage.setItem(THEME_PREF_KEY, patch.theme);
      } catch {
        // Ignore
      }
    }
    return res.data;
  }, []);

  const updateOnboarding = useCallback(async (patch: OnboardingUpdatePayload) => {
    const res = await kudulaApi.updateOnboarding(patch);
    setUser(res.data);
    return res.data;
  }, []);

  const openOnboarding = useCallback(
    (step?: number) => {
      setOnboardingBannerDismissed(false);
      if (step && user) {
        kudulaApi
          .updateOnboarding({
            currentStep: step,
            status: user.onboarding?.status === 'completed' ? 'completed' : 'in_progress',
          })
          .then((res) => setUser(res.data))
          .catch(() => {
            // Non-blocking step jump sync
          });
      }
      setActiveRoute('onboarding');
    },
    [user],
  );

  const dismissOnboardingBanner = useCallback(() => {
    setOnboardingBannerDismissed(true);
  }, []);

  const createWorkspace = useCallback(
    async (input: { name: string; description: string }) => {
      const res = await kudulaApi.createWorkspace(input);
      setWorkspaces((prev) => [...prev, res.data]);
      setActiveWorkspaceId(res.data.id);
      pushToast({
        tone: 'success',
        title: 'Workspace criado',
        description: `"${res.data.name}" está agora seleccionado como espaço activo.`,
      });
      return res.data;
    },
    [pushToast],
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId],
  );

  const startFoundationTask = useCallback(
    async (params: { title: string; requiresApproval: boolean }) => {
      if (!activeWorkspace) {
        pushToast({
          tone: 'warning',
          title: 'Workspace necessário',
          description: 'Inicie sessão para executar tarefas assíncronas no servidor.',
        });
        return;
      }

      sseAbortRef.current?.abort();
      const res = await kudulaApi.createTask({
        workspaceId: activeWorkspace.id,
        title: params.title,
        kind: 'workspace_init',
        requiresApproval: params.requiresApproval,
      });
      setActiveTask(res.data);

      const controller = new AbortController();
      sseAbortRef.current = controller;

      streamTaskEvents(
        res.data.id,
        (event) => {
          setActiveTask(event.task);
          if (event.type === 'task.completed') {
            pushToast({
              tone: 'success',
              title: 'Tarefa concluída via SSE',
              description: event.task.resultSummary,
            });
          } else if (event.type === 'task.cancelled') {
            pushToast({
              tone: 'info',
              title: 'Tarefa cancelada',
              description: 'O fluxo assíncrono foi interrompido de forma controlada.',
            });
          }
        },
        controller.signal,
      ).catch((err) => {
        if ((err as Error)?.name === 'AbortError') return;
        pushToast({
          tone: 'error',
          title: 'Ligação SSE interrompida',
          description: err instanceof KudulaApiError ? err.problem.detail : 'Erro de streaming.',
        });
      });
    },
    [activeWorkspace, pushToast],
  );

  const approveActiveTask = useCallback(async () => {
    if (!activeTask) return;
    const res = await kudulaApi.approveTask(activeTask.id);
    setActiveTask(res.data);
  }, [activeTask]);

  const cancelActiveTask = useCallback(async () => {
    if (!activeTask) return;
    const res = await kudulaApi.cancelTask(activeTask.id);
    setActiveTask(res.data);
  }, [activeTask]);

  const clearActiveTask = useCallback(() => {
    sseAbortRef.current?.abort();
    setActiveTask(null);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      themeMode,
      resolvedTheme,
      setThemeMode,
      showSplash,
      dismissSplash: () => setShowSplash(false),
      replaySplash: () => setShowSplash(true),
      authScreen,
      setAuthScreen,
      activeRoute,
      previousRoute,
      navigate,
      openThemeValidator,
      closeThemeValidator,
      railExpanded,
      setRailExpanded,
      toggleRail,
      mobileNavOpen,
      setMobileNavOpen,
      tutorDockState,
      setTutorDockState,
      tutorDraft,
      setTutorDraft,
      studioTab,
      setStudioTab,
      readiness,
      bootError,
      isBooting,
      bootstrapSystem,
      user,
      sessionId,
      isAuthenticated: Boolean(user && sessionId),
      adoptAuthSession,
      signInFoundation,
      signOut,
      switchRole,
      updateProfile,
      updatePreferences,
      updateOnboarding,
      openOnboarding,
      onboardingBannerDismissed,
      dismissOnboardingBanner,
      workspaces,
      activeWorkspace,
      selectWorkspace: (id) => setActiveWorkspaceId(id),
      createWorkspace,
      documents,
      documentsLoading,
      refreshDocuments,
      upsertLocalDocument,
      removeLocalDocument,
      activeReaderDocId,
      openDocumentReader,
      closeDocumentReader,
      studioTargetDocId,
      openDocumentInStudio,
      clearStudioTargetDoc,
      studioStatusSummary,
      setStudioStatusSummary,
      activeTask,
      startFoundationTask,
      approveActiveTask,
      cancelActiveTask,
      clearActiveTask,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      themeMode,
      resolvedTheme,
      setThemeMode,
      showSplash,
      authScreen,
      activeRoute,
      previousRoute,
      navigate,
      openThemeValidator,
      closeThemeValidator,
      railExpanded,
      setRailExpanded,
      toggleRail,
      mobileNavOpen,
      tutorDockState,
      setTutorDockState,
      tutorDraft,
      studioTab,
      readiness,
      bootError,
      isBooting,
      bootstrapSystem,
      user,
      sessionId,
      adoptAuthSession,
      signInFoundation,
      signOut,
      switchRole,
      updateProfile,
      updatePreferences,
      updateOnboarding,
      openOnboarding,
      onboardingBannerDismissed,
      dismissOnboardingBanner,
      workspaces,
      activeWorkspace,
      createWorkspace,
      documents,
      documentsLoading,
      refreshDocuments,
      upsertLocalDocument,
      removeLocalDocument,
      activeReaderDocId,
      openDocumentReader,
      closeDocumentReader,
      studioTargetDocId,
      openDocumentInStudio,
      clearStudioTargetDoc,
      studioStatusSummary,
      activeTask,
      startFoundationTask,
      approveActiveTask,
      cancelActiveTask,
      clearActiveTask,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp deve ser utilizado dentro de AppProvider.');
  }
  return ctx;
}
