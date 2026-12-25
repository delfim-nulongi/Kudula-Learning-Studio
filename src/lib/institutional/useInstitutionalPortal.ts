import { useCallback, useEffect, useState } from 'react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import type {
  AddOrganizationMemberInput,
  AddOrganizationMemberResponse,
  ArchiveOfficialManualInput,
  ArchiveOfficialManualResponse,
  CreateDepartmentInput,
  CreateDepartmentResponse,
  CreateMissionInput,
  CreateMissionResponse,
  DepartmentDetailResponse,
  InstitutionalAlertsResponse,
  InstitutionalContextResponse,
  InstitutionalExecutiveOverview,
  InstitutionalLibraryResponse,
  InstitutionalTeamManagementResponse,
  MemberMissionsResponse,
  OfficialDocumentOption,
  UpdateMemberStatusResponse,
  UploadOfficialManualInput,
  UploadOfficialManualResponse,
} from '@/src/types/contracts';

export type InstitutionalTabId = 'executive' | 'department' | 'alerts' | 'team' | 'library';

export interface UseInstitutionalPortalState {
  context: InstitutionalContextResponse | null;
  contextLoading: boolean;
  contextError: string | null;

  activeOrgId: string | null;
  activeTab: InstitutionalTabId;
  selectedDepartmentId: string | null;
  alertDepartmentFilter: string | null;
  libraryDepartmentFilter: string | null;
  selectedMissionId: string | null;

  executiveData: InstitutionalExecutiveOverview | null;
  executiveLoading: boolean;
  executiveError: string | null;

  departmentData: DepartmentDetailResponse | null;
  departmentLoading: boolean;
  departmentError: string | null;

  alertsData: InstitutionalAlertsResponse | null;
  alertsLoading: boolean;
  alertsError: string | null;

  teamData: InstitutionalTeamManagementResponse | null;
  teamLoading: boolean;
  teamError: string | null;

  libraryData: InstitutionalLibraryResponse | null;
  libraryLoading: boolean;
  libraryError: string | null;

  memberData: MemberMissionsResponse | null;
  memberLoading: boolean;
  memberError: string | null;

  officialDocuments: OfficialDocumentOption[];
  officialDocumentsLoading: boolean;

  selectOrganization: (orgId: string) => void;
  setActiveTab: (tab: InstitutionalTabId) => void;
  openDepartment: (deptId: string) => void;
  setAlertDepartmentFilter: (deptId: string | null) => void;
  setLibraryDepartmentFilter: (deptId: string | null) => void;
  selectMission: (missionId: string) => void;
  refreshActiveView: () => Promise<void>;
  loadOfficialDocuments: (deptId?: string) => Promise<void>;
  createMission: (deptId: string, input: CreateMissionInput) => Promise<CreateMissionResponse>;
  createDepartment: (input: CreateDepartmentInput) => Promise<CreateDepartmentResponse>;
  addMember: (input: AddOrganizationMemberInput) => Promise<AddOrganizationMemberResponse>;
  toggleMemberStatus: (
    membershipId: string,
    isActive: boolean,
  ) => Promise<UpdateMemberStatusResponse>;
  uploadManual: (input: UploadOfficialManualInput) => Promise<UploadOfficialManualResponse>;
  archiveManual: (
    docId: string,
    input?: ArchiveOfficialManualInput,
  ) => Promise<ArchiveOfficialManualResponse>;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof KudulaApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useInstitutionalPortal(enabled: boolean): UseInstitutionalPortalState {
  const [context, setContext] = useState<InstitutionalContextResponse | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);

  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [activeTab, setActiveTabState] = useState<InstitutionalTabId>('executive');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string | null>(null);
  const [alertDepartmentFilter, setAlertDepartmentFilter] = useState<string | null>(null);
  const [libraryDepartmentFilter, setLibraryDepartmentFilter] = useState<string | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);

  const [executiveData, setExecutiveData] = useState<InstitutionalExecutiveOverview | null>(null);
  const [executiveLoading, setExecutiveLoading] = useState(false);
  const [executiveError, setExecutiveError] = useState<string | null>(null);

  const [departmentData, setDepartmentData] = useState<DepartmentDetailResponse | null>(null);
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [departmentError, setDepartmentError] = useState<string | null>(null);

  const [alertsData, setAlertsData] = useState<InstitutionalAlertsResponse | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState<string | null>(null);

  const [teamData, setTeamData] = useState<InstitutionalTeamManagementResponse | null>(null);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);

  const [libraryData, setLibraryData] = useState<InstitutionalLibraryResponse | null>(null);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const [memberData, setMemberData] = useState<MemberMissionsResponse | null>(null);
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  const [officialDocuments, setOfficialDocuments] = useState<OfficialDocumentOption[]>([]);
  const [officialDocumentsLoading, setOfficialDocumentsLoading] = useState(false);

  const loadContext = useCallback(async (orgId?: string, preserveTab?: InstitutionalTabId) => {
    setContextLoading(true);
    setContextError(null);
    try {
      const res = await kudulaApi.getInstitutionalContext(orgId);
      const ctx = res.data;
      setContext(ctx);
      const resolvedOrgId = ctx.activeMembership?.organizationId ?? null;
      setActiveOrgId(resolvedOrgId);

      const defaultDeptId =
        ctx.activeMembership?.departmentId ?? ctx.accessibleDepartments[0]?.id ?? null;
      setSelectedDepartmentId((prev) =>
        prev && ctx.accessibleDepartments.some((d) => d.id === prev) ? prev : defaultDeptId,
      );
      setAlertDepartmentFilter(
        ctx.canViewExecutive ? null : ctx.activeMembership?.departmentId ?? null,
      );
      setLibraryDepartmentFilter(
        ctx.canViewExecutive ? null : ctx.activeMembership?.departmentId ?? null,
      );
      setSelectedMissionId(null);

      if (preserveTab) {
        setActiveTabState(preserveTab);
      } else if (ctx.canViewExecutive) {
        setActiveTabState('executive');
      } else {
        setActiveTabState('department');
      }
    } catch (err) {
      setContextError(
        extractErrorMessage(err, 'Não foi possível carregar o contexto institucional.'),
      );
      setContext(null);
    } finally {
      setContextLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setContextLoading(false);
      return;
    }
    void loadContext();
  }, [enabled, loadContext]);

  const fetchExecutive = useCallback(async (orgId: string) => {
    setExecutiveLoading(true);
    setExecutiveError(null);
    try {
      const res = await kudulaApi.getInstitutionalExecutive(orgId);
      setExecutiveData(res.data);
    } catch (err) {
      setExecutiveError(
        extractErrorMessage(err, 'Não foi possível carregar a visão executiva da organização.'),
      );
    } finally {
      setExecutiveLoading(false);
    }
  }, []);

  const fetchDepartment = useCallback(
    async (orgId: string, deptId: string, missionId?: string | null) => {
      setDepartmentLoading(true);
      setDepartmentError(null);
      try {
        const res = await kudulaApi.getInstitutionalDepartment(
          orgId,
          deptId,
          missionId ?? undefined,
        );
        setDepartmentData(res.data);
      } catch (err) {
        setDepartmentError(
          extractErrorMessage(err, 'Não foi possível carregar os dados do departamento.'),
        );
      } finally {
        setDepartmentLoading(false);
      }
    },
    [],
  );

  const fetchAlerts = useCallback(async (orgId: string, deptId?: string | null) => {
    setAlertsLoading(true);
    setAlertsError(null);
    try {
      const res = await kudulaApi.getInstitutionalAlerts(orgId, deptId ?? undefined);
      setAlertsData(res.data);
    } catch (err) {
      setAlertsError(
        extractErrorMessage(err, 'Não foi possível carregar os alertas e tópicos críticos.'),
      );
    } finally {
      setAlertsLoading(false);
    }
  }, []);

  const fetchTeam = useCallback(async (orgId: string) => {
    setTeamLoading(true);
    setTeamError(null);
    try {
      const res = await kudulaApi.getInstitutionalTeam(orgId);
      setTeamData(res.data);
    } catch (err) {
      setTeamError(
        extractErrorMessage(err, 'Não foi possível carregar a equipa e os departamentos.'),
      );
    } finally {
      setTeamLoading(false);
    }
  }, []);

  const fetchLibrary = useCallback(async (orgId: string, deptId?: string | null) => {
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const res = await kudulaApi.getInstitutionalLibrary(orgId, deptId ?? undefined);
      setLibraryData(res.data);
    } catch (err) {
      setLibraryError(
        extractErrorMessage(err, 'Não foi possível carregar a Biblioteca Oficial.'),
      );
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  const fetchMemberMissions = useCallback(async (orgId: string) => {
    setMemberLoading(true);
    setMemberError(null);
    try {
      const res = await kudulaApi.getInstitutionalMemberMissions(orgId);
      setMemberData(res.data);
    } catch (err) {
      setMemberError(
        extractErrorMessage(err, 'Não foi possível carregar as suas missões institucionais.'),
      );
    } finally {
      setMemberLoading(false);
    }
  }, []);

  const loadOfficialDocuments = useCallback(
    async (deptId?: string) => {
      if (!activeOrgId) return;
      setOfficialDocumentsLoading(true);
      try {
        const res = await kudulaApi.listInstitutionalOfficialDocuments(activeOrgId, deptId);
        // Belt-and-suspenders guard: strictly keep only active official documents (is_official = true)
        setOfficialDocuments(res.data.filter((d) => d.isOfficial));
      } catch {
        setOfficialDocuments([]);
      } finally {
        setOfficialDocumentsLoading(false);
      }
    },
    [activeOrgId],
  );

  // Hydrate active screen automatically whenever context / tab / org / dept changes
  useEffect(() => {
    if (!enabled || !activeOrgId || !context?.activeMembership) return;

    if (context.activeMembership.role === 'member') {
      void fetchMemberMissions(activeOrgId);
      return;
    }

    if (activeTab === 'executive' && context.canViewExecutive) {
      void fetchExecutive(activeOrgId);
    } else if (activeTab === 'department' && selectedDepartmentId) {
      void fetchDepartment(activeOrgId, selectedDepartmentId, selectedMissionId);
    } else if (activeTab === 'alerts' && context.canViewAlerts) {
      const alertDeptScope = context.canViewExecutive
        ? alertDepartmentFilter
        : context.activeMembership.departmentId;
      void fetchAlerts(activeOrgId, alertDeptScope);
    } else if (activeTab === 'team' && context.canManageTeam) {
      void fetchTeam(activeOrgId);
    } else if (activeTab === 'library' && context.canManageLibrary) {
      const libDeptScope = context.canViewExecutive
        ? libraryDepartmentFilter
        : context.activeMembership.departmentId;
      void fetchLibrary(activeOrgId, libDeptScope);
    }
  }, [
    enabled,
    activeOrgId,
    context,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    libraryDepartmentFilter,
    selectedMissionId,
    fetchExecutive,
    fetchDepartment,
    fetchAlerts,
    fetchTeam,
    fetchLibrary,
    fetchMemberMissions,
  ]);

  const selectOrganization = useCallback(
    (orgId: string) => {
      setExecutiveData(null);
      setDepartmentData(null);
      setAlertsData(null);
      setTeamData(null);
      setLibraryData(null);
      setMemberData(null);
      void loadContext(orgId);
    },
    [loadContext],
  );

  const setActiveTab = useCallback((tab: InstitutionalTabId) => {
    setActiveTabState(tab);
  }, []);

  const openDepartment = useCallback((deptId: string) => {
    setSelectedDepartmentId(deptId);
    setSelectedMissionId(null);
    setActiveTabState('department');
  }, []);

  const selectMission = useCallback((missionId: string) => {
    setSelectedMissionId(missionId);
  }, []);

  const refreshActiveView = useCallback(async () => {
    if (!activeOrgId || !context?.activeMembership) return;
    if (context.activeMembership.role === 'member') {
      await fetchMemberMissions(activeOrgId);
      return;
    }
    if (activeTab === 'executive' && context.canViewExecutive) {
      await fetchExecutive(activeOrgId);
    } else if (activeTab === 'department' && selectedDepartmentId) {
      await fetchDepartment(activeOrgId, selectedDepartmentId, selectedMissionId);
    } else if (activeTab === 'alerts' && context.canViewAlerts) {
      await fetchAlerts(
        activeOrgId,
        context.canViewExecutive ? alertDepartmentFilter : context.activeMembership.departmentId,
      );
    } else if (activeTab === 'team' && context.canManageTeam) {
      await fetchTeam(activeOrgId);
    } else if (activeTab === 'library' && context.canManageLibrary) {
      await fetchLibrary(
        activeOrgId,
        context.canViewExecutive ? libraryDepartmentFilter : context.activeMembership.departmentId,
      );
    }
  }, [
    activeOrgId,
    context,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    libraryDepartmentFilter,
    selectedMissionId,
    fetchExecutive,
    fetchDepartment,
    fetchAlerts,
    fetchTeam,
    fetchLibrary,
    fetchMemberMissions,
  ]);

  const createMission = useCallback(
    async (deptId: string, input: CreateMissionInput): Promise<CreateMissionResponse> => {
      if (!activeOrgId) {
        throw new Error('Organização activa não seleccionada.');
      }
      const res = await kudulaApi.createInstitutionalMission(activeOrgId, deptId, input);
      setSelectedDepartmentId(deptId);
      setSelectedMissionId(res.data.mission.id);
      await Promise.allSettled([
        fetchDepartment(activeOrgId, deptId, res.data.mission.id),
        context?.canViewExecutive ? fetchExecutive(activeOrgId) : Promise.resolve(),
      ]);
      return res.data;
    },
    [activeOrgId, context?.canViewExecutive, fetchDepartment, fetchExecutive],
  );

  const createDepartment = useCallback(
    async (input: CreateDepartmentInput): Promise<CreateDepartmentResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.createInstitutionalDepartment(activeOrgId, input);
      await Promise.allSettled([
        loadContext(activeOrgId, activeTab),
        fetchTeam(activeOrgId),
      ]);
      return res.data;
    },
    [activeOrgId, activeTab, loadContext, fetchTeam],
  );

  const addMember = useCallback(
    async (input: AddOrganizationMemberInput): Promise<AddOrganizationMemberResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.addInstitutionalMember(activeOrgId, input);
      await Promise.allSettled([
        fetchTeam(activeOrgId),
        context?.canViewExecutive ? fetchExecutive(activeOrgId) : Promise.resolve(),
      ]);
      return res.data;
    },
    [activeOrgId, context?.canViewExecutive, fetchTeam, fetchExecutive],
  );

  const toggleMemberStatus = useCallback(
    async (membershipId: string, isActive: boolean): Promise<UpdateMemberStatusResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.updateInstitutionalMemberStatus(
        activeOrgId,
        membershipId,
        isActive,
      );
      await Promise.allSettled([
        fetchTeam(activeOrgId),
        context?.canViewExecutive ? fetchExecutive(activeOrgId) : Promise.resolve(),
      ]);
      return res.data;
    },
    [activeOrgId, context?.canViewExecutive, fetchTeam, fetchExecutive],
  );

  const uploadManual = useCallback(
    async (input: UploadOfficialManualInput): Promise<UploadOfficialManualResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.uploadInstitutionalManual(activeOrgId, input);
      const libDeptScope = context?.canViewExecutive
        ? libraryDepartmentFilter
        : context?.activeMembership?.departmentId ?? null;
      await Promise.allSettled([
        fetchLibrary(activeOrgId, libDeptScope),
        loadOfficialDocuments(selectedDepartmentId ?? undefined),
      ]);
      return res.data;
    },
    [
      activeOrgId,
      context?.canViewExecutive,
      context?.activeMembership?.departmentId,
      libraryDepartmentFilter,
      selectedDepartmentId,
      fetchLibrary,
      loadOfficialDocuments,
    ],
  );

  const archiveManual = useCallback(
    async (
      docId: string,
      input?: ArchiveOfficialManualInput,
    ): Promise<ArchiveOfficialManualResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.archiveInstitutionalManual(activeOrgId, docId, input);
      const libDeptScope = context?.canViewExecutive
        ? libraryDepartmentFilter
        : context?.activeMembership?.departmentId ?? null;
      await Promise.allSettled([
        fetchLibrary(activeOrgId, libDeptScope),
        loadOfficialDocuments(selectedDepartmentId ?? undefined),
      ]);
      return res.data;
    },
    [
      activeOrgId,
      context?.canViewExecutive,
      context?.activeMembership?.departmentId,
      libraryDepartmentFilter,
      selectedDepartmentId,
      fetchLibrary,
      loadOfficialDocuments,
    ],
  );

  return {
    context,
    contextLoading,
    contextError,
    activeOrgId,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    libraryDepartmentFilter,
    selectedMissionId,
    executiveData,
    executiveLoading,
    executiveError,
    departmentData,
    departmentLoading,
    departmentError,
    alertsData,
    alertsLoading,
    alertsError,
    teamData,
    teamLoading,
    teamError,
    libraryData,
    libraryLoading,
    libraryError,
    memberData,
    memberLoading,
    memberError,
    officialDocuments,
    officialDocumentsLoading,
    selectOrganization,
    setActiveTab,
    openDepartment,
    setAlertDepartmentFilter,
    setLibraryDepartmentFilter,
    selectMission,
    refreshActiveView,
    loadOfficialDocuments,
    createMission,
    createDepartment,
    addMember,
    toggleMemberStatus,
    uploadManual,
    archiveManual,
  };
}
