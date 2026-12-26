import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  kudulaApi,
  KudulaApiError,
  setApiAuthToken,
  setApiLocale,
  streamTaskEvents,
} from '@/src/lib/api/client';
import {
  normalizeAppLocale,
  translate,
  type TranslationKey,
  type TranslationParams,
} from '@/src/lib/i18n';
import {
  LEGAL_PATH_PREFIX,
  parseLegalDocFromPathname,
} from '@/src/features/legal/legalContent';
import { captureReferralFromUrl } from '@/src/lib/referral/referralStorage';
import type {
  AccountDeletionResponse,
  AccountProfileType,
  AppLocale,
  AsyncTask,
  AuthScreenId,
  AuthSession,
  ExamModeLaunchPayload,
  KuiOverviewResponse,
  LegalDocumentId,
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

export interface PracticeLaunchContext {
  courseId?: string;
  moduleId?: string;
  lessonId?: string;
  documentId?: string;
}

interface AppContextValue {
  // Theme & Locale state
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setThemeMode: (mode: ThemeMode) => void;
  locale: AppLocale;
  setLocale: (next: AppLocale) => Promise<void>;
  t: (key: TranslationKey, params?: TranslationParams) => string;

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
  hasInstitutionalAccess: boolean;
  refreshInstitutionalAccess: () => Promise<boolean>;
  adminSupportOrg: { id: string; name: string } | null;
  enterAdminSupportMode: (org: { id: string; name: string }) => void;
  exitAdminSupportMode: () => void;
  adoptAuthSession: (
    session: AuthSession,
    options?: { fromRegistration?: boolean; redirectTo?: RouteId },
  ) => Promise<void>;
  signInFoundation: (input?: {
    name?: string;
    email?: string;
    role?: UserRole;
    institution?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (password: string) => Promise<AccountDeletionResponse>;
  activeLegalDoc: LegalDocumentId | null;
  openLegalDocument: (docId: LegalDocumentId) => void;
  closeLegalDocument: () => void;
  memberPassOpen: boolean;
  openMemberPass: () => void;
  closeMemberPass: () => Promise<void>;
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
  uploadAvatar: (file: File) => Promise<UserProfile>;
  removeAvatar: () => Promise<UserProfile>;
  updateOnboarding: (patch: OnboardingUpdatePayload) => Promise<UserProfile>;
  openOnboarding: (step?: number) => void;
  onboardingInitialStep: number | null;
  onboardingLaunchNonce: number;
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

  // Learning Studio cross-route bridge (F2 & F3 & S10 Active Learning)
  studioTargetDocId: string | null;
  studioOpenTutorSignal: number;
  pendingVisualBoardOpen: boolean;
  openDocumentInStudio: (
    docId: string,
    options?: { tab?: StudioTabId; openTutor?: boolean },
  ) => void;
  openVisualBoardInStudio: () => void;
  consumePendingVisualBoard: () => void;
  pendingExamLaunch: ExamModeLaunchPayload | null;
  openExamModeInStudio: (payload: ExamModeLaunchPayload) => void;
  consumePendingExamLaunch: () => void;
  clearStudioTargetDoc: () => void;
  practiceContext: PracticeLaunchContext | null;
  openPracticeTab: (tab: 'flashcards' | 'quiz', ctx?: PracticeLaunchContext) => void;
  clearPracticeContext: () => void;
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

  // Kudula User Intelligence (KUI — Phases 0, 1 & 2)
  kuiOverview: KuiOverviewResponse | null;
  kuiLoading: boolean;
  setKuiOverview: (overview: KuiOverviewResponse | null) => void;
  refreshKuiProfile: () => Promise<KuiOverviewResponse | null>;
  settingsTargetSection: string | null;
  openSettingsAtSection: (section: string) => void;
  clearSettingsTargetSection: () => void;

  // Toasts
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_PREF_KEY = 'kudula.ui.theme';
const LOCALE_PREF_KEY = 'kudula.ui.locale';
const RAIL_PREF_KEY = 'kudula.ui.railExpanded';
const DOCK_PREF_KEY = 'kudula.ui.tutorDock';

function normalizeStoredLocale(raw: string | null | undefined): AppLocale {
  return normalizeAppLocale(raw);
}

function readStoredLocale(): AppLocale {
  try {
    return normalizeStoredLocale(window.localStorage.getItem(LOCALE_PREF_KEY));
  } catch {
    return 'pt-AO';
  }
}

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
  const [locale, setLocaleState] = useState<AppLocale>(readStoredLocale);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocumentId | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseLegalDocFromPathname(window.location.pathname);
  });
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    // Direct navigation to public /legal/* pages or /admin bypasses splash immediately
    const path = window.location.pathname;
    if (parseLegalDocFromPathname(path) !== null) return false;
    if (/^\/admin(\/|$)/i.test(path)) return false;
    if (/^\/institucional(\/|$)/i.test(path)) return false;
    if (/^\/entrar(\/|$)/i.test(path)) return false;
    return true;
  });
  const [authScreen, setAuthScreen] = useState<AuthScreenId>('landing');
  const [activeRoute, setActiveRoute] = useState<RouteId>(() => {
    if (typeof window !== 'undefined' && /^\/admin(\/|$)/i.test(window.location.pathname)) {
      return 'admin';
    }
    if (typeof window !== 'undefined' && /^\/institucional(\/|$)/i.test(window.location.pathname)) {
      return 'institutional';
    }
    return 'home';
  });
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
  const activeUserIdRef = useRef<string | null>(null);
  const documentsReqSeqRef = useRef(0);
  const documentsHydratedForUserRef = useRef<string | null>(null);
  const [activeReaderDocId, setActiveReaderDocId] = useState<string | null>(null);
  const [studioTargetDocId, setStudioTargetDocId] = useState<string | null>(null);
  const [studioOpenTutorSignal, setStudioOpenTutorSignal] = useState(0);
  const [pendingVisualBoardOpen, setPendingVisualBoardOpen] = useState(false);
  const [pendingExamLaunch, setPendingExamLaunch] = useState<ExamModeLaunchPayload | null>(null);
  const [practiceContext, setPracticeContext] = useState<PracticeLaunchContext | null>(null);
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
  const [onboardingInitialStep, setOnboardingInitialStep] = useState<number | null>(null);
  const [onboardingLaunchNonce, setOnboardingLaunchNonce] = useState(0);

  // --- Active SSE Task ---
  const [activeTask, setActiveTask] = useState<AsyncTask | null>(null);
  const sseAbortRef = useRef<AbortController | null>(null);

  // --- Kudula User Intelligence (KUI) ---
  const [kuiOverview, setKuiOverview] = useState<KuiOverviewResponse | null>(null);
  const [kuiLoading, setKuiLoading] = useState(false);
  const [settingsTargetSection, setSettingsTargetSection] = useState<string | null>(null);

  // --- Member Pass Modal ---
  const [memberPassOpen, setMemberPassOpen] = useState(false);
  const autoOpenedMemberPassUserIdRef = useRef<string | null>(null);

  // --- Institutional Membership Visibility ---
  const [hasActiveOrgMembership, setHasActiveOrgMembership] = useState(false);

  const refreshInstitutionalAccess = useCallback(async (): Promise<boolean> => {
    if (!user || !sessionId) {
      setHasActiveOrgMembership(false);
      return false;
    }
    try {
      const res = await kudulaApi.getInstitutionalContext();
      const activeCount = (res.data.memberships ?? []).filter((m) => m.isActive).length;
      const hasAccess = activeCount > 0;
      setHasActiveOrgMembership(hasAccess);
      return hasAccess || user.role === 'admin';
    } catch {
      setHasActiveOrgMembership(false);
      return user.role === 'admin';
    }
  }, [user, sessionId]);

  useEffect(() => {
    if (!user || !sessionId) {
      setHasActiveOrgMembership(false);
      return;
    }
    let cancelled = false;
    kudulaApi
      .getInstitutionalContext()
      .then((res) => {
        if (cancelled) return;
        const activeCount = (res.data.memberships ?? []).filter((m) => m.isActive).length;
        setHasActiveOrgMembership(activeCount > 0);
      })
      .catch(() => {
        if (!cancelled) setHasActiveOrgMembership(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role, sessionId]);

  const hasInstitutionalAccess = Boolean(
    user && sessionId && (user.role === 'admin' || hasActiveOrgMembership),
  );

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

  useEffect(() => {
    setApiLocale(locale);
    document.documentElement.lang = locale;
    if (locale === 'en-US') {
      document.title = 'Kudula Learning Studio — Intelligence to Learn, Guidance to Grow';
    } else if (locale === 'fr-FR') {
      document.title = 'Kudula Learning Studio — Intelligence pour Apprendre, Orientation pour Progresser';
    } else {
      document.title = 'Kudula Learning Studio — Inteligência para Aprender, Orientação para Crescer';
    }
  }, [locale]);

  useEffect(() => {
    const onPopState = () => {
      const nextLegal = parseLegalDocFromPathname(window.location.pathname);
      setActiveLegalDoc(nextLegal);
      if (nextLegal) {
        setShowSplash(false);
        return;
      }
      if (/^\/admin(\/|$)/i.test(window.location.pathname)) {
        setShowSplash(false);
        setActiveRoute('admin');
      } else if (/^\/institucional(\/|$)/i.test(window.location.pathname)) {
        setShowSplash(false);
        setActiveRoute('institutional');
      } else {
        setActiveRoute((curr) => (curr === 'admin' || curr === 'institutional' ? 'home' : curr));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openLegalDocument = useCallback((docId: LegalDocumentId) => {
    setActiveLegalDoc(docId);
    setShowSplash(false);
    try {
      const targetPath = `${LEGAL_PATH_PREFIX}${docId}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ legalDoc: docId }, '', targetPath);
      }
    } catch {
      // Ignore history errors in restricted frames
    }
  }, []);

  const closeLegalDocument = useCallback(() => {
    setActiveLegalDoc(null);
    try {
      if (window.location.pathname.toLowerCase().startsWith(LEGAL_PATH_PREFIX)) {
        window.history.pushState({}, '', '/');
      }
    } catch {
      // Ignore history errors in restricted frames
    }
  }, []);

  const openMemberPass = useCallback(() => {
    setMemberPassOpen(true);
  }, []);

  const closeMemberPass = useCallback(async () => {
    setMemberPassOpen(false);
    if (user && user.welcomeCardSeen === false) {
      setUser((prev) => (prev ? { ...prev, welcomeCardSeen: true } : prev));
      try {
        const res = await kudulaApi.markWelcomeCardSeen();
        setUser(res.data);
      } catch {
        // Keep dismissed locally even if network sync fails transiently
      }
    }
  }, [user]);

  useEffect(() => {
    if (
      user &&
      sessionId &&
      user.welcomeCardSeen === false &&
      activeRoute !== 'onboarding' &&
      !showSplash &&
      !activeLegalDoc &&
      autoOpenedMemberPassUserIdRef.current !== user.id
    ) {
      autoOpenedMemberPassUserIdRef.current = user.id;
      setMemberPassOpen(true);
    }
  }, [user, sessionId, activeRoute, showSplash, activeLegalDoc]);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(locale, key, params),
    [locale],
  );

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

  const setLocale = useCallback(
    async (next: AppLocale) => {
      const normalized = normalizeStoredLocale(next);
      setApiLocale(normalized);
      setLocaleState(normalized);
      try {
        window.localStorage.setItem(LOCALE_PREF_KEY, normalized);
      } catch {
        // Ignore
      }
      if (sessionId) {
        try {
          const res = await kudulaApi.updatePreferences({ locale: normalized });
          setUser(res.data);
        } catch {
          // Local UI locale remains applied even if network sync fails
        }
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

  const [adminSupportOrg, setAdminSupportOrg] = useState<{ id: string; name: string } | null>(
    null,
  );

  const navigate = useCallback((route: RouteId) => {
    setStudioTargetDocId(null);
    if (route !== 'institutional') {
      setAdminSupportOrg(null);
    }
    setActiveRoute((current) => {
      if (current !== 'theme-validator' && route === 'theme-validator') {
        setPreviousRoute(current);
      }
      return route;
    });
    setMobileNavOpen(false);
    try {
      const url = new URL(window.location.href);
      const hadDocId = url.searchParams.has('docId');
      if (hadDocId) {
        url.searchParams.delete('docId');
      }
      if (route === 'admin') {
        if (!/^\/admin(\/|$)/i.test(window.location.pathname)) {
          window.history.pushState({ route: 'admin' }, '', '/admin');
        }
      } else if (route === 'institutional') {
        if (!/^\/institucional(\/|$)/i.test(window.location.pathname)) {
          window.history.pushState({ route: 'institutional' }, '', '/institucional');
        }
      } else if (/^\/(admin|institucional)(\/|$)/i.test(window.location.pathname)) {
        window.history.pushState({ route }, '', '/');
      } else if (hadDocId) {
        window.history.replaceState({ route }, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore history errors in restricted frames
    }
  }, []);

  const enterAdminSupportMode = useCallback(
    (org: { id: string; name: string }) => {
      setAdminSupportOrg(org);
      navigate('institutional');
    },
    [navigate],
  );

  const exitAdminSupportMode = useCallback(() => {
    setAdminSupportOrg(null);
    navigate('admin');
  }, [navigate]);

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
    const expectedUserId = activeUserIdRef.current;
    if (!expectedUserId) {
      return [];
    }
    const reqSeq = ++documentsReqSeqRef.current;
    setDocumentsLoading(true);
    try {
      const res = await kudulaApi.listDocuments();
      if (
        reqSeq === documentsReqSeqRef.current &&
        activeUserIdRef.current === expectedUserId
      ) {
        setDocuments(res.data);
        documentsHydratedForUserRef.current = expectedUserId;
      }
      return res.data;
    } finally {
      if (reqSeq === documentsReqSeqRef.current) {
        setDocumentsLoading(false);
      }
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
    (docId: string, options?: { tab?: StudioTabId; openTutor?: boolean }) => {
      const targetTab = options?.tab ?? 'reading';
      const shouldOpenTutor = options?.openTutor ?? targetTab === 'reading';
      setActiveReaderDocId(null);
      setStudioTargetDocId(docId);
      setStudioTab(targetTab);
      if (shouldOpenTutor) {
        setTutorDockState('expanded');
        setStudioOpenTutorSignal((n) => n + 1);
      }
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('docId', docId);
        if (/^\/(admin|institucional)(\/|$)/i.test(url.pathname)) {
          url.pathname = '/';
        }
        window.history.replaceState({ route: 'studio', docId }, '', `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // Ignore history errors in restricted frames
      }
      setActiveRoute('studio');
      setMobileNavOpen(false);
    },
    [setTutorDockState],
  );

  const clearStudioTargetDoc = useCallback(() => {
    setStudioTargetDocId(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('docId')) {
        url.searchParams.delete('docId');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore history errors in restricted frames
    }
  }, []);

  const openVisualBoardInStudio = useCallback(() => {
    setActiveReaderDocId(null);
    setTutorDockState('expanded');
    setPendingVisualBoardOpen(true);
    setActiveRoute('studio');
    setMobileNavOpen(false);
  }, [setTutorDockState]);

  const consumePendingVisualBoard = useCallback(() => {
    setPendingVisualBoardOpen(false);
  }, []);

  const openExamModeInStudio = useCallback(
    (payload: ExamModeLaunchPayload) => {
      setActiveReaderDocId(null);
      setStudioTargetDocId(payload.documentId);
      setStudioTab('reading');
      setTutorDockState('expanded');
      setStudioOpenTutorSignal((n) => n + 1);
      setPendingExamLaunch({ ...payload, autoRun: payload.autoRun ?? true });
      setActiveRoute('studio');
      setMobileNavOpen(false);
    },
    [setTutorDockState],
  );

  const consumePendingExamLaunch = useCallback(() => {
    setPendingExamLaunch(null);
  }, []);

  const openPracticeTab = useCallback(
    (tab: 'flashcards' | 'quiz', ctx?: PracticeLaunchContext) => {
      if (ctx) setPracticeContext(ctx);
      setStudioTab(tab);
      setActiveRoute('studio');
      setMobileNavOpen(false);
    },
    [],
  );

  const clearPracticeContext = useCallback(() => {
    setPracticeContext(null);
  }, []);

  const refreshKuiProfile = useCallback(async (): Promise<KuiOverviewResponse | null> => {
    setKuiLoading(true);
    try {
      const res = await kudulaApi.getKuiProfile();
      setKuiOverview(res.data);
      return res.data;
    } catch {
      return null;
    } finally {
      setKuiLoading(false);
    }
  }, []);

  const openSettingsAtSection = useCallback((section: string) => {
    setSettingsTargetSection(section);
    setActiveRoute('settings');
    setMobileNavOpen(false);
  }, []);

  const clearSettingsTargetSection = useCallback(() => {
    setSettingsTargetSection(null);
  }, []);

  const adoptAuthSession = useCallback(
    async (
      session: AuthSession,
      options?: { fromRegistration?: boolean; redirectTo?: RouteId },
    ) => {
      activeUserIdRef.current = session.user.id;
      documentsHydratedForUserRef.current = null;
      setApiAuthToken(session.token);
      setSessionId(session.sessionId);
      setUser(session.user);
      setOnboardingBannerDismissed(false);
      if (session.user.preferences?.theme) {
        setThemeModeState(session.user.preferences.theme);
      }

      const localChosenLocale = readStoredLocale();
      const serverLocale = session.user.preferences?.locale
        ? normalizeStoredLocale(session.user.preferences.locale)
        : null;

      if (options?.fromRegistration && localChosenLocale !== serverLocale) {
        // Preserve the language the user explicitly chose before creating their account
        setApiLocale(localChosenLocale);
        setLocaleState(localChosenLocale);
        kudulaApi
          .updatePreferences({ locale: localChosenLocale })
          .then((res) => setUser(res.data))
          .catch(() => {
            // Non-blocking sync
          });
      } else if (serverLocale) {
        // Restore the account's persisted language across logins/reloads
        setApiLocale(serverLocale);
        setLocaleState(serverLocale);
        try {
          window.localStorage.setItem(LOCALE_PREF_KEY, serverLocale);
        } catch {
          // Ignore
        }
      }

      await Promise.allSettled([loadWorkspaces(), refreshDocuments(), refreshKuiProfile()]);

      const isOnboardingCompleted = Boolean(
        session.user.onboardingCompleted ||
          session.onboardingCompleted ||
          session.user.onboarding?.status === 'completed',
      );
      const onboardingStatus = session.user.onboarding?.status;
      const resumeStep =
        session.user.onboardingStep ??
        session.onboardingStep ??
        session.user.onboarding?.currentStep ??
        1;
      const shouldStartOnboarding =
        !isOnboardingCompleted &&
        (Boolean(options?.fromRegistration) ||
          onboardingStatus === 'not_started' ||
          onboardingStatus === 'in_progress');

      const onAdminPath =
        typeof window !== 'undefined' && /^\/admin(\/|$)/i.test(window.location.pathname);
      const onInstitutionalPath =
        typeof window !== 'undefined' && /^\/institucional(\/|$)/i.test(window.location.pathname);
      const urlDocId = (() => {
        if (typeof window === 'undefined') return null;
        try {
          return new URLSearchParams(window.location.search).get('docId')?.trim() || null;
        } catch {
          return null;
        }
      })();

      if (options?.redirectTo === 'institutional') {
        setOnboardingInitialStep(null);
        setActiveRoute('institutional');
        try {
          if (typeof window !== 'undefined' && !/^\/institucional(\/|$)/i.test(window.location.pathname)) {
            window.history.pushState({ route: 'institutional' }, '', '/institucional');
          }
        } catch {
          // Ignore history errors in restricted frames
        }
      } else if (shouldStartOnboarding) {
        setOnboardingInitialStep(Math.max(1, Math.min(5, Math.trunc(resumeStep))));
        setOnboardingLaunchNonce((n) => n + 1);
        setActiveRoute('onboarding');
      } else if (onAdminPath && session.user.role === 'admin') {
        setOnboardingInitialStep(null);
        setActiveRoute('admin');
      } else if (onInstitutionalPath) {
        setOnboardingInitialStep(null);
        setActiveRoute('institutional');
      } else if (urlDocId) {
        setOnboardingInitialStep(null);
        setStudioTargetDocId(urlDocId);
        setStudioTab('reading');
        setActiveRoute('studio');
      } else {
        setOnboardingInitialStep(null);
        setActiveRoute('home');
        if (onAdminPath) {
          try {
            window.history.replaceState({}, '', '/');
          } catch {
            // Ignore history errors in restricted frames
          }
        }
      }
    },
    [loadWorkspaces, refreshDocuments, refreshKuiProfile],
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
      try {
        const sessionRes = await kudulaApi.restoreSession();
        if (sessionRes.data?.token && sessionRes.data?.user) {
          await adoptAuthSession(sessionRes.data);
          setShowSplash(false);
        }
      } catch {
        // No active HttpOnly session cookie — remain on guest flow
      }
      setIsBooting(false);
      return true;
    } catch (err) {
      const message =
        err instanceof KudulaApiError
          ? err.problem.detail
          : translate(readStoredLocale(), 'errors.bootFailed');
      setBootError(message);
      setIsBooting(false);
      return false;
    }
  }, [adoptAuthSession]);

  useEffect(() => {
    captureReferralFromUrl();
    setApiLocale(readStoredLocale());
    bootstrapSystem();
    return () => {
      sseAbortRef.current?.abort();
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user?.id || !sessionId || isBooting) return;
    if (documentsHydratedForUserRef.current !== user.id) {
      void refreshDocuments().catch(() => {
        // Non-blocking post-session hydration retry
      });
    }
  }, [user?.id, sessionId, isBooting, activeRoute, refreshDocuments]);

  const signOut = useCallback(async () => {
    sseAbortRef.current?.abort();
    activeUserIdRef.current = null;
    documentsHydratedForUserRef.current = null;
    documentsReqSeqRef.current += 1;
    try {
      await kudulaApi.logout();
    } catch {
      // Proceed with local cleanup even if token already expired
    }
    setApiAuthToken(null);
    setSessionId(null);
    setUser(null);
    setMemberPassOpen(false);
    autoOpenedMemberPassUserIdRef.current = null;
    setWorkspaces([]);
    setActiveWorkspaceId(null);
    setDocuments([]);
    setActiveReaderDocId(null);
    setActiveTask(null);
    setKuiOverview(null);
    setSettingsTargetSection(null);
    setAuthScreen('login');
    pushToast({
      tone: 'info',
      title: translate(locale, 'notifications.sessionEnded'),
      description: translate(locale, 'notifications.sessionEndedDesc'),
    });
  }, [locale, pushToast]);

  const deleteAccount = useCallback(
    async (password: string): Promise<AccountDeletionResponse> => {
      sseAbortRef.current?.abort();
      const res = await kudulaApi.deleteAccount(password);
      activeUserIdRef.current = null;
      documentsHydratedForUserRef.current = null;
      documentsReqSeqRef.current += 1;
      setApiAuthToken(null);
      setSessionId(null);
      setUser(null);
      setMemberPassOpen(false);
      autoOpenedMemberPassUserIdRef.current = null;
      setWorkspaces([]);
      setActiveWorkspaceId(null);
      setDocuments([]);
      setActiveReaderDocId(null);
      setActiveTask(null);
      setKuiOverview(null);
      setSettingsTargetSection(null);
      setActiveRoute('home');
      setAuthScreen('landing');
      pushToast({
        tone: 'success',
        title:
          locale === 'en-US'
            ? 'Account permanently deleted'
            : locale === 'fr-FR'
              ? 'Compte supprimé définitivement'
              : 'Conta eliminada permanentemente',
        description:
          locale === 'en-US'
            ? 'All account records and uploaded files have been erased.'
            : locale === 'fr-FR'
              ? 'Toutes vos données et fichiers importés ont été effacés.'
              : 'Todos os teus dados, sessões e ficheiros carregados foram eliminados em definitivo.',
      });
      return res.data;
    },
    [locale, pushToast],
  );

  const switchRole = useCallback(
    async (role: UserRole) => {
      const res = await kudulaApi.updateRole(role);
      setUser(res.data);
      pushToast({
        tone: 'success',
        title: translate(locale, 'notifications.roleUpdated'),
        description: translate(locale, 'notifications.roleUpdatedDesc', { role }),
      });
    },
    [locale, pushToast],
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
    if (patch.locale) {
      const nextLoc = normalizeStoredLocale(patch.locale);
      setLocaleState(nextLoc);
      try {
        window.localStorage.setItem(LOCALE_PREF_KEY, nextLoc);
      } catch {
        // Ignore
      }
    }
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
    if (res.data.preferences?.locale) {
      setLocaleState(normalizeStoredLocale(res.data.preferences.locale));
    }
    return res.data;
  }, []);

  const uploadAvatar = useCallback(async (file: File) => {
    const res = await kudulaApi.uploadAvatar(file);
    setUser(res.data);
    return res.data;
  }, []);

  const removeAvatar = useCallback(async () => {
    const res = await kudulaApi.removeAvatar();
    setUser(res.data);
    return res.data;
  }, []);

  const updateOnboarding = useCallback(
    async (patch: OnboardingUpdatePayload) => {
      const workspaceIdToAttach =
        patch.workspaceId ?? activeWorkspaceId ?? workspaces[0]?.id ?? undefined;
      const res = await kudulaApi.updateOnboarding({
        ...patch,
        ...(workspaceIdToAttach ? { workspaceId: workspaceIdToAttach } : {}),
      });
      setUser(res.data);
      return res.data;
    },
    [activeWorkspaceId, workspaces],
  );

  const openOnboarding = useCallback(
    (step?: number) => {
      setOnboardingBannerDismissed(false);
      const alreadyCompleted = Boolean(
        user?.onboardingCompleted || user?.onboarding?.status === 'completed',
      );
      const resolvedStep =
        typeof step === 'number' && Number.isFinite(step)
          ? Math.max(1, Math.min(5, Math.trunc(step)))
          : alreadyCompleted
            ? 1
            : Math.max(
                1,
                Math.min(5, Math.trunc(user?.onboardingStep ?? user?.onboarding?.currentStep ?? 1)),
              );
      setOnboardingInitialStep(resolvedStep);
      setOnboardingLaunchNonce((n) => n + 1);
      if (step && user && !alreadyCompleted) {
        kudulaApi
          .updateOnboarding({
            currentStep: resolvedStep,
            onboardingStep: resolvedStep,
            status: 'in_progress',
            onboardingCompleted: false,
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
        title: translate(locale, 'notifications.workspaceCreated'),
        description: translate(locale, 'notifications.workspaceCreatedDesc', { name: res.data.name }),
      });
      return res.data;
    },
    [locale, pushToast],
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
          title: translate(locale, 'notifications.workspaceRequired'),
          description: translate(locale, 'notifications.workspaceRequiredDesc'),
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
              title: translate(locale, 'notifications.taskCompleted'),
              description: event.task.resultSummary,
            });
          } else if (event.type === 'task.cancelled') {
            pushToast({
              tone: 'info',
              title: translate(locale, 'notifications.taskCancelled'),
              description: translate(locale, 'notifications.taskCancelledDesc'),
            });
          }
        },
        controller.signal,
      ).catch((err) => {
        if ((err as Error)?.name === 'AbortError') return;
        pushToast({
          tone: 'error',
          title: translate(locale, 'notifications.sseInterrupted'),
          description:
            err instanceof KudulaApiError ? err.problem.detail : translate(locale, 'errors.network'),
        });
      });
    },
    [activeWorkspace, locale, pushToast],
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
      locale,
      setLocale,
      t,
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
      hasInstitutionalAccess,
      refreshInstitutionalAccess,
      adminSupportOrg,
      enterAdminSupportMode,
      exitAdminSupportMode,
      adoptAuthSession,
      signInFoundation,
      signOut,
      deleteAccount,
      activeLegalDoc,
      openLegalDocument,
      closeLegalDocument,
      memberPassOpen,
      openMemberPass,
      closeMemberPass,
      switchRole,
      updateProfile,
      updatePreferences,
      uploadAvatar,
      removeAvatar,
      updateOnboarding,
      openOnboarding,
      onboardingInitialStep,
      onboardingLaunchNonce,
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
      studioOpenTutorSignal,
      pendingVisualBoardOpen,
      openDocumentInStudio,
      openVisualBoardInStudio,
      consumePendingVisualBoard,
      pendingExamLaunch,
      openExamModeInStudio,
      consumePendingExamLaunch,
      clearStudioTargetDoc,
      practiceContext,
      openPracticeTab,
      clearPracticeContext,
      studioStatusSummary,
      setStudioStatusSummary,
      activeTask,
      startFoundationTask,
      approveActiveTask,
      cancelActiveTask,
      clearActiveTask,
      kuiOverview,
      kuiLoading,
      setKuiOverview,
      refreshKuiProfile,
      settingsTargetSection,
      openSettingsAtSection,
      clearSettingsTargetSection,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      themeMode,
      resolvedTheme,
      setThemeMode,
      locale,
      setLocale,
      t,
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
      hasInstitutionalAccess,
      refreshInstitutionalAccess,
      adminSupportOrg,
      enterAdminSupportMode,
      exitAdminSupportMode,
      adoptAuthSession,
      signInFoundation,
      signOut,
      deleteAccount,
      activeLegalDoc,
      openLegalDocument,
      closeLegalDocument,
      memberPassOpen,
      openMemberPass,
      closeMemberPass,
      switchRole,
      updateProfile,
      updatePreferences,
      uploadAvatar,
      removeAvatar,
      updateOnboarding,
      openOnboarding,
      onboardingInitialStep,
      onboardingLaunchNonce,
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
      studioOpenTutorSignal,
      pendingVisualBoardOpen,
      openDocumentInStudio,
      openVisualBoardInStudio,
      consumePendingVisualBoard,
      pendingExamLaunch,
      openExamModeInStudio,
      consumePendingExamLaunch,
      clearStudioTargetDoc,
      practiceContext,
      openPracticeTab,
      clearPracticeContext,
      studioStatusSummary,
      activeTask,
      startFoundationTask,
      approveActiveTask,
      cancelActiveTask,
      clearActiveTask,
      kuiOverview,
      kuiLoading,
      refreshKuiProfile,
      settingsTargetSection,
      openSettingsAtSection,
      clearSettingsTargetSection,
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
