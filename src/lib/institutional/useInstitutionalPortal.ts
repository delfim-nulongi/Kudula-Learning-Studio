import { useCallback, useEffect, useState } from 'react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import type {
  CreateMissionInput,
  CreateMissionResponse,
  DepartmentDetailResponse,
  InstitutionalAlertsResponse,
  InstitutionalContextResponse,
  InstitutionalExecutiveOverview,
  MemberMissionsResponse,
  OfficialDocumentOption,
} from '@/src/types/contracts';

export type InstitutionalTabId = 'executive' | 'department' | 'alerts';

export interface UseInstitutionalPortalState {
  context: InstitutionalContextResponse | null;
  contextLoading: boolean;
  contextError: string | null;

  activeOrgId: string | null;
  activeTab: InstitutionalTabId;
  selectedDepartmentId: string | null;
  alertDepartmentFilter: string | null;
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

  memberData: MemberMissionsResponse | null;
  memberLoading: boolean;
  memberError: string | null;

  officialDocuments: OfficialDocumentOption[];
  officialDocumentsLoading: boolean;

  selectOrganization: (orgId: string) => void;
  setActiveTab: (tab: InstitutionalTabId) => void;
  openDepartment: (deptId: string) => void;
  setAlertDepartmentFilter: (deptId: string | null) => void;
  selectMission: (missionId: string) => void;
  refreshActiveView: () => Promise<void>;
  loadOfficialDocuments: (deptId?: string) => Promise<void>;
  createMission: (deptId: string, input: CreateMissionInput) => Promise<CreateMissionResponse>;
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

  const [memberData, setMemberData] = useState<MemberMissionsResponse | null>(null);
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  const [officialDocuments, setOfficialDocuments] = useState<OfficialDocumentOption[]>([]);
  const [officialDocumentsLoading, setOfficialDocumentsLoading] = useState(false);

  const loadContext = useCallback(async (orgId?: string) => {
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
      setSelectedDepartmentId(defaultDeptId);
      setAlertDepartmentFilter(ctx.canViewExecutive ? null : ctx.activeMembership?.departmentId ?? null);
      setSelectedMissionId(null);

      if (ctx.canViewExecutive) {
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
        setOfficialDocuments(res.data);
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
    }
  }, [
    enabled,
    activeOrgId,
    context,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    selectedMissionId,
    fetchExecutive,
    fetchDepartment,
    fetchAlerts,
    fetchMemberMissions,
  ]);

  const selectOrganization = useCallback(
    (orgId: string) => {
      setExecutiveData(null);
      setDepartmentData(null);
      setAlertsData(null);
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
    }
  }, [
    activeOrgId,
    context,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
    selectedMissionId,
    fetchExecutive,
    fetchDepartment,
    fetchAlerts,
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

  return {
    context,
    contextLoading,
    contextError,
    activeOrgId,
    activeTab,
    selectedDepartmentId,
    alertDepartmentFilter,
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
    memberData,
    memberLoading,
    memberError,
    officialDocuments,
    officialDocumentsLoading,
    selectOrganization,
    setActiveTab,
    openDepartment,
    setAlertDepartmentFilter,
    selectMission,
    refreshActiveView,
    loadOfficialDocuments,
    createMission,
  };
}
