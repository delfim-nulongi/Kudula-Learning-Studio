import { useCallback, useEffect, useRef, useState } from 'react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import type {
  AddOrganizationMemberInput,
  AddOrganizationMemberResponse,
  ArchiveOfficialManualInput,
  ArchiveOfficialManualResponse,
  BulkCsvActivateInput,
  BulkCsvActivateResponse,
  CreateDepartmentInput,
  CreateDepartmentResponse,
  CreateMissionInput,
  CreateMissionResponse,
  CreateVouchersInput,
  CreateVouchersResponse,
  DepartmentDetailResponse,
  HeatmapPeriodFilter,
  InstitutionalAlertsResponse,
  InstitutionalAssignableMemberOption,
  InstitutionalContextResponse,
  InstitutionalExecutiveOverview,
  InstitutionalHeatmapResponse,
  InstitutionalLibraryResponse,
  InstitutionalTeamManagementResponse,
  InstitutionalVouchersListResponse,
  MemberMissionsResponse,
  OfficialDocumentOption,
  SubmitPreDefenseAnswersInput,
  SubmitThesisAuditInput,
  ThesisAuditRecord,
  ThesisAuditsListResponse,
  UpdateDepartmentJoinCodeInput,
  UpdateDepartmentJoinCodeResponse,
  UpdateMemberStatusResponse,
  UploadOfficialManualInput,
  UploadOfficialManualResponse,
} from '@/src/types/contracts';

export type InstitutionalTabId =
  | 'executive'
  | 'department'
  | 'alerts'
  | 'team'
  | 'library'
  | 'heatmap'
  | 'thesis';

export interface UseInstitutionalPortalState {
  context: InstitutionalContextResponse | null;
  contextLoading: boolean;
  contextError: string | null;
  refreshing: boolean;

  activeOrgId: string | null;
  activeTab: InstitutionalTabId;
  selectedDepartmentId: string | null;
  alertDepartmentFilter: string | null;
  libraryDepartmentFilter: string | null;
  heatmapDepartmentFilter: string | null;
  heatmapMissionFilter: string | null;
  heatmapPeriod: HeatmapPeriodFilter;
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

  heatmapData: InstitutionalHeatmapResponse | null;
  heatmapLoading: boolean;
  heatmapError: string | null;

  vouchersData: InstitutionalVouchersListResponse | null;
  vouchersLoading: boolean;
  vouchersError: string | null;

  thesisAuditsData: ThesisAuditsListResponse | null;
  thesisAuditsLoading: boolean;
  thesisAuditsError: string | null;

  memberData: MemberMissionsResponse | null;
  memberLoading: boolean;
  memberError: string | null;

  officialDocuments: OfficialDocumentOption[];
  officialDocumentsLoading: boolean;
  assignableMembers: InstitutionalAssignableMemberOption[];
  assignableMembersLoading: boolean;

  selectOrganization: (orgId: string) => void;
  setActiveTab: (tab: InstitutionalTabId) => void;
  openDepartment: (deptId: string) => void;
  setAlertDepartmentFilter: (deptId: string | null) => void;
  setLibraryDepartmentFilter: (deptId: string | null) => void;
  setHeatmapDepartmentFilter: (deptId: string | null) => void;
  setHeatmapMissionFilter: (missionId: string | null) => void;
  setHeatmapPeriod: (period: HeatmapPeriodFilter) => void;
  selectMission: (missionId: string) => void;
  reloadContext: (orgId?: string) => Promise<InstitutionalContextResponse | null>;
  refreshActiveView: () => Promise<boolean>;
  loadOfficialDocuments: (deptId?: string) => Promise<void>;
  loadAssignableMembers: (deptId: string) => Promise<void>;
  loadVouchers: () => Promise<void>;
  createMission: (deptId: string, input: CreateMissionInput) => Promise<CreateMissionResponse>;
  createDepartment: (input: CreateDepartmentInput) => Promise<CreateDepartmentResponse>;
  addMember: (input: AddOrganizationMemberInput) => Promise<AddOrganizationMemberResponse>;
  toggleMemberStatus: (
    membershipId: string,
    isActive: boolean,
  ) => Promise<UpdateMemberStatusResponse>;
  updateJoinCode: (
    deptId: string,
    input: UpdateDepartmentJoinCodeInput,
  ) => Promise<UpdateDepartmentJoinCodeResponse>;
  createVouchers: (input: CreateVouchersInput) => Promise<CreateVouchersResponse>;
  bulkActivateCsv: (input: BulkCsvActivateInput) => Promise<BulkCsvActivateResponse>;
  submitThesisAudit: (input: SubmitThesisAuditInput) => Promise<ThesisAuditRecord>;
  submitPreDefense: (
    auditId: string,
    input: SubmitPreDefenseAnswersInput,
  ) => Promise<ThesisAuditRecord>;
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

export function useInstitutionalPortal(
  enabled: boolean,
  initialOrgId?: string | null,
): UseInstitutionalPortalState {
  const [context, setContext] = useState<InstitutionalContextResponse | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const skipAutoHydrateRef = useRef(false);

  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [activeTab, setActiveTabState] = useState<InstitutionalTabId>('executive');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string | null>(null);
  const [alertDepartmentFilter, setAlertDepartmentFilter] = useState<string | null>(null);
  const [libraryDepartmentFilter, setLibraryDepartmentFilter] = useState<string | null>(null);
  const [heatmapDepartmentFilter, setHeatmapDepartmentFilterState] = useState<string | null>(null);
  const [heatmapMissionFilter, setHeatmapMissionFilter] = useState<string | null>(null);
  const [heatmapPeriod, setHeatmapPeriod] = useState<HeatmapPeriodFilter>('30d');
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

  const [heatmapData, setHeatmapData] = useState<InstitutionalHeatmapResponse | null>(null);
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [heatmapError, setHeatmapError] = useState<string | null>(null);

  const [vouchersData, setVouchersData] = useState<InstitutionalVouchersListResponse | null>(null);
  const [vouchersLoading, setVouchersLoading] = useState(false);
  const [vouchersError, setVouchersError] = useState<string | null>(null);

  const [thesisAuditsData, setThesisAuditsData] = useState<ThesisAuditsListResponse | null>(null);
  const [thesisAuditsLoading, setThesisAuditsLoading] = useState(false);
  const [thesisAuditsError, setThesisAuditsError] = useState<string | null>(null);

  const [memberData, setMemberData] = useState<MemberMissionsResponse | null>(null);
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  const [officialDocuments, setOfficialDocuments] = useState<OfficialDocumentOption[]>([]);
  const [officialDocumentsLoading, setOfficialDocumentsLoading] = useState(false);
  const [assignableMembers, setAssignableMembers] = useState<InstitutionalAssignableMemberOption[]>(
    [],
  );
  const [assignableMembersLoading, setAssignableMembersLoading] = useState(false);

  const loadContext = useCallback(
    async (
      orgId?: string,
      preserveTab?: InstitutionalTabId,
      options?: { silent?: boolean },
    ): Promise<InstitutionalContextResponse | null> => {
      if (!options?.silent) {
        setContextLoading(true);
      }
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
        setAlertDepartmentFilter((prev) => {
          if (!ctx.canViewExecutive) return ctx.activeMembership?.departmentId ?? null;
          return prev && ctx.accessibleDepartments.some((d) => d.id === prev) ? prev : null;
        });
        setLibraryDepartmentFilter((prev) => {
          if (!ctx.canViewExecutive) return ctx.activeMembership?.departmentId ?? null;
          return prev && ctx.accessibleDepartments.some((d) => d.id === prev) ? prev : null;
        });
        if (!preserveTab) {
          setSelectedMissionId(null);
        }

        if (preserveTab) {
          setActiveTabState(preserveTab);
        } else if (ctx.canViewExecutive) {
          setActiveTabState('executive');
        } else {
          setActiveTabState('department');
        }
        return ctx;
      } catch (err) {
        setContextError(
          extractErrorMessage(err, 'Não foi possível carregar o contexto institucional.'),
        );
        if (!options?.silent) {
          setContext(null);
        }
        return null;
      } finally {
        if (!options?.silent) {
          setContextLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!enabled) {
      setContextLoading(false);
      return;
    }
    void loadContext(initialOrgId ?? undefined);
  }, [enabled, initialOrgId, loadContext]);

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

  const fetchHeatmap = useCallback(
    async (
      orgId: string,
      params?: {
        deptId?: string | null;
        missionId?: string | null;
        period?: HeatmapPeriodFilter;
      },
    ) => {
      setHeatmapLoading(true);
      setHeatmapError(null);
      try {
        const res = await kudulaApi.getInstitutionalHeatmap(orgId, {
          departmentId: params?.deptId ?? undefined,
          missionId: params?.missionId ?? undefined,
          period: params?.period ?? '30d',
        });
        setHeatmapData(res.data);
      } catch (err) {
        setHeatmapError(
          extractErrorMessage(
            err,
            'Não foi possível carregar o Mapa de Calor de Competências e Relatórios.',
          ),
        );
      } finally {
        setHeatmapLoading(false);
      }
    },
    [],
  );

  const fetchVouchers = useCallback(async (orgId: string) => {
    setVouchersLoading(true);
    setVouchersError(null);
    try {
      const res = await kudulaApi.listInstitutionalVouchers(orgId);
      setVouchersData(res.data);
    } catch (err) {
      setVouchersError(
        extractErrorMessage(err, 'Não foi possível carregar os vouchers institucionais.'),
      );
    } finally {
      setVouchersLoading(false);
    }
  }, []);

  const fetchThesisAudits = useCallback(async (orgId: string) => {
    setThesisAuditsLoading(true);
    setThesisAuditsError(null);
    try {
      const res = await kudulaApi.listThesisAudits(orgId);
      setThesisAuditsData(res.data);
    } catch (err) {
      setThesisAuditsError(
        extractErrorMessage(err, 'Não foi possível carregar as auditorias de monografia (TCC).'),
      );
    } finally {
      setThesisAuditsLoading(false);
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

  const loadAssignableMembers = useCallback(
    async (deptId: string) => {
      if (!activeOrgId || !deptId) {
        setAssignableMembers([]);
        return;
      }
      setAssignableMembersLoading(true);
      try {
        const res = await kudulaApi.listInstitutionalAssignableMembers(activeOrgId, deptId);
        setAssignableMembers(res.data);
      } catch {
        setAssignableMembers([]);
      } finally {
        setAssignableMembersLoading(false);
      }
    },
    [activeOrgId],
  );

  // Hydrate active screen automatically whenever context / tab / org / dept changes
  useEffect(() => {
    if (!enabled || !activeOrgId || !context?.activeMembership) return;
    if (skipAutoHydrateRef.current) {
      skipAutoHydrateRef.current = false;
      return;
    }

    if (context.activeMembership.role === 'member') {
      if (activeTab === 'thesis' && context.canViewThesisAudits) {
        void fetchThesisAudits(activeOrgId);
      } else {
        void fetchMemberMissions(activeOrgId);
      }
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
      if (context.canManageVouchers) {
        void fetchVouchers(activeOrgId);
      }
    } else if (activeTab === 'library' && context.canManageLibrary) {
      const libDeptScope = context.canViewExecutive
        ? libraryDepartmentFilter
        : context.activeMembership.departmentId;
      void fetchLibrary(activeOrgId, libDeptScope);
    } else if (activeTab === 'heatmap' && context.canViewHeatmap) {
      const heatmapDeptScope = context.canViewExecutive
        ? heatmapDepartmentFilter
        : context.activeMembership.departmentId;
      void fetchHeatmap(activeOrgId, {
        deptId: heatmapDeptScope,
        missionId: heatmapMissionFilter,
        period: heatmapPeriod,
      });
    } else if (activeTab === 'thesis' && context.canViewThesisAudits) {
      void fetchThesisAudits(activeOrgId);
    }
  }, [
    enabled,
    activeOrgId,
    context,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    libraryDepartmentFilter,
    heatmapDepartmentFilter,
    heatmapMissionFilter,
    heatmapPeriod,
    selectedMissionId,
    fetchExecutive,
    fetchDepartment,
    fetchAlerts,
    fetchTeam,
    fetchVouchers,
    fetchLibrary,
    fetchHeatmap,
    fetchThesisAudits,
    fetchMemberMissions,
  ]);

  const setHeatmapDepartmentFilter = useCallback((deptId: string | null) => {
    setHeatmapDepartmentFilterState(deptId);
    setHeatmapMissionFilter(null);
  }, []);

  const selectOrganization = useCallback(
    (orgId: string) => {
      setExecutiveData(null);
      setDepartmentData(null);
      setAlertsData(null);
      setTeamData(null);
      setVouchersData(null);
      setLibraryData(null);
      setHeatmapData(null);
      setThesisAuditsData(null);
      setHeatmapDepartmentFilterState(null);
      setHeatmapMissionFilter(null);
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

  const reloadContext = useCallback(
    async (orgId?: string): Promise<InstitutionalContextResponse | null> => {
      return loadContext(orgId);
    },
    [loadContext],
  );

  const refreshActiveView = useCallback(async (): Promise<boolean> => {
    setRefreshing(true);
    try {
      const hadContext = Boolean(context?.activeMembership);
      const targetOrgId = activeOrgId ?? initialOrgId ?? undefined;
      skipAutoHydrateRef.current = true;
      const freshCtx = await loadContext(targetOrgId, hadContext ? activeTab : undefined, {
        silent: hadContext,
      });

      if (!freshCtx) {
        skipAutoHydrateRef.current = false;
        return false;
      }

      const resolvedOrgId = freshCtx.activeMembership?.organizationId ?? null;
      if (!resolvedOrgId || !freshCtx.activeMembership) {
        skipAutoHydrateRef.current = false;
        return true;
      }

      const resolvedTab: InstitutionalTabId = hadContext
        ? activeTab
        : freshCtx.canViewExecutive
          ? 'executive'
          : 'department';
      const resolvedDeptId =
        selectedDepartmentId &&
        freshCtx.accessibleDepartments.some((d) => d.id === selectedDepartmentId)
          ? selectedDepartmentId
          : freshCtx.activeMembership.departmentId ??
            freshCtx.accessibleDepartments[0]?.id ??
            null;

      if (freshCtx.activeMembership.role === 'member') {
        if (resolvedTab === 'thesis' && freshCtx.canViewThesisAudits) {
          await fetchThesisAudits(resolvedOrgId);
        } else {
          await fetchMemberMissions(resolvedOrgId);
        }
        return true;
      }

      if (resolvedTab === 'executive' && freshCtx.canViewExecutive) {
        await fetchExecutive(resolvedOrgId);
      } else if (resolvedTab === 'department' && resolvedDeptId) {
        await fetchDepartment(resolvedOrgId, resolvedDeptId, selectedMissionId);
      } else if (resolvedTab === 'alerts' && freshCtx.canViewAlerts) {
        await fetchAlerts(
          resolvedOrgId,
          freshCtx.canViewExecutive
            ? alertDepartmentFilter
            : freshCtx.activeMembership.departmentId,
        );
      } else if (resolvedTab === 'team' && freshCtx.canManageTeam) {
        await Promise.allSettled([
          fetchTeam(resolvedOrgId),
          freshCtx.canManageVouchers ? fetchVouchers(resolvedOrgId) : Promise.resolve(),
        ]);
      } else if (resolvedTab === 'library' && freshCtx.canManageLibrary) {
        await fetchLibrary(
          resolvedOrgId,
          freshCtx.canViewExecutive
            ? libraryDepartmentFilter
            : freshCtx.activeMembership.departmentId,
        );
      } else if (resolvedTab === 'heatmap' && freshCtx.canViewHeatmap) {
        await fetchHeatmap(resolvedOrgId, {
          deptId: freshCtx.canViewExecutive
            ? heatmapDepartmentFilter
            : freshCtx.activeMembership.departmentId,
          missionId: heatmapMissionFilter,
          period: heatmapPeriod,
        });
      } else if (resolvedTab === 'thesis' && freshCtx.canViewThesisAudits) {
        await fetchThesisAudits(resolvedOrgId);
      }
      return true;
    } finally {
      setRefreshing(false);
    }
  }, [
    activeOrgId,
    initialOrgId,
    context,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    libraryDepartmentFilter,
    heatmapDepartmentFilter,
    heatmapMissionFilter,
    heatmapPeriod,
    selectedMissionId,
    loadContext,
    fetchExecutive,
    fetchDepartment,
    fetchAlerts,
    fetchTeam,
    fetchVouchers,
    fetchLibrary,
    fetchHeatmap,
    fetchThesisAudits,
    fetchMemberMissions,
  ]);

  const loadVouchers = useCallback(async () => {
    if (!activeOrgId) return;
    await fetchVouchers(activeOrgId);
  }, [activeOrgId, fetchVouchers]);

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

  const updateJoinCode = useCallback(
    async (
      deptId: string,
      input: UpdateDepartmentJoinCodeInput,
    ): Promise<UpdateDepartmentJoinCodeResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.updateDepartmentJoinCode(activeOrgId, deptId, input);
      await fetchTeam(activeOrgId);
      return res.data;
    },
    [activeOrgId, fetchTeam],
  );

  const createVouchers = useCallback(
    async (input: CreateVouchersInput): Promise<CreateVouchersResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.createInstitutionalVouchers(activeOrgId, input);
      await fetchVouchers(activeOrgId);
      return res.data;
    },
    [activeOrgId, fetchVouchers],
  );

  const bulkActivateCsv = useCallback(
    async (input: BulkCsvActivateInput): Promise<BulkCsvActivateResponse> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.bulkActivateCsvLicenses(activeOrgId, input);
      await Promise.allSettled([
        fetchTeam(activeOrgId),
        context?.canViewExecutive ? fetchExecutive(activeOrgId) : Promise.resolve(),
      ]);
      return res.data;
    },
    [activeOrgId, context?.canViewExecutive, fetchTeam, fetchExecutive],
  );

  const submitThesisAuditAction = useCallback(
    async (input: SubmitThesisAuditInput): Promise<ThesisAuditRecord> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.submitThesisAudit(activeOrgId, input);
      await fetchThesisAudits(activeOrgId);
      return res.data;
    },
    [activeOrgId, fetchThesisAudits],
  );

  const submitPreDefenseAction = useCallback(
    async (
      auditId: string,
      input: SubmitPreDefenseAnswersInput,
    ): Promise<ThesisAuditRecord> => {
      if (!activeOrgId) throw new Error('Organização activa não seleccionada.');
      const res = await kudulaApi.submitPreDefenseAnswers(activeOrgId, auditId, input);
      await fetchThesisAudits(activeOrgId);
      return res.data;
    },
    [activeOrgId, fetchThesisAudits],
  );

  return {
    context,
    contextLoading,
    contextError,
    refreshing,
    activeOrgId,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    libraryDepartmentFilter,
    heatmapDepartmentFilter,
    heatmapMissionFilter,
    heatmapPeriod,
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
    heatmapData,
    heatmapLoading,
    heatmapError,
    vouchersData,
    vouchersLoading,
    vouchersError,
    thesisAuditsData,
    thesisAuditsLoading,
    thesisAuditsError,
    memberData,
    memberLoading,
    memberError,
    officialDocuments,
    officialDocumentsLoading,
    assignableMembers,
    assignableMembersLoading,
    selectOrganization,
    setActiveTab,
    openDepartment,
    setAlertDepartmentFilter,
    setLibraryDepartmentFilter,
    setHeatmapDepartmentFilter,
    setHeatmapMissionFilter,
    setHeatmapPeriod,
    selectMission,
    reloadContext,
    refreshActiveView,
    loadOfficialDocuments,
    loadAssignableMembers,
    loadVouchers,
    createMission,
    createDepartment,
    addMember,
    toggleMemberStatus,
    updateJoinCode,
    createVouchers,
    bulkActivateCsv,
    submitThesisAudit: submitThesisAuditAction,
    submitPreDefense: submitPreDefenseAction,
    uploadManual,
    archiveManual,
  };
}
