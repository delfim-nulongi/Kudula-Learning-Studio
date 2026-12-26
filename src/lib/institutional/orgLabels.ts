/**
 * Mapeamento visual dinâmico por `org_type` ('corporate' | 'university' | 'academy').
 * Adapta rótulos de interface sem alterar os códigos de papel/entidade na base de dados.
 */
import type {
  MissionProgressStatus,
  OrgMemberRole,
  OrgType,
  ReadinessStatus,
} from '@/src/types/contracts';

export interface OrgVisualLabels {
  orgTypeName: string;
  unitSingular: string;
  unitPlural: string;
  leadColumnLabel: string;
  memberSingular: string;
  memberPlural: string;
  teamScopeLabel: string;
  executiveTitle: string;
  executiveSubtitle: string;
  departmentScreenTitle: string;
  alertsScreenTitle: string;
  teamScreenTitle: string;
  libraryScreenTitle: string;
  heatmapScreenTitle: string;
  thesisScreenTitle: string;
  newMissionCta: string;
  newUnitCta: string;
  addMemberCta: string;
  uploadManualCta: string;
  openUnitCta: string;
  roleLabels: Record<OrgMemberRole, string>;
}

const ORG_LABELS_MAP: Record<OrgType, OrgVisualLabels> = {
  corporate: {
    orgTypeName: 'Corporativo',
    unitSingular: 'Departamento',
    unitPlural: 'Departamentos',
    leadColumnLabel: 'Gestor / Supervisor',
    memberSingular: 'Colaborador',
    memberPlural: 'Colaboradores / Estagiários',
    teamScopeLabel: 'Minha Equipa',
    executiveTitle: 'Visão Executiva da Organização',
    executiveSubtitle: 'Comparativo consolidado de prontidão, conclusão e desempenho por departamento.',
    departmentScreenTitle: 'Visão de Departamento',
    alertsScreenTitle: 'Alertas & Tópicos Críticos',
    teamScreenTitle: 'Equipa & Departamentos',
    libraryScreenTitle: 'Biblioteca Oficial',
    heatmapScreenTitle: 'Heatmap & Relatórios',
    thesisScreenTitle: 'Auditoria de TCC',
    newMissionCta: 'Nova Missão',
    newUnitCta: 'Novo Departamento',
    addMemberCta: 'Adicionar Membro',
    uploadManualCta: 'Carregar Manual Oficial',
    openUnitCta: 'Abrir Departamento',
    roleLabels: {
      owner: 'Proprietário / Admin',
      org_admin: 'Director Geral / Admin',
      dept_manager: 'Gestor de Departamento',
      dept_supervisor: 'Supervisor',
      member: 'Estagiário / Colaborador',
      analyst: 'Analista Institucional',
    },
  },
  university: {
    orgTypeName: 'Universidade',
    unitSingular: 'Curso',
    unitPlural: 'Cursos',
    leadColumnLabel: 'Coordenador / Docente',
    memberSingular: 'Estudante',
    memberPlural: 'Estudantes',
    teamScopeLabel: 'Minha Turma',
    executiveTitle: 'Visão Executiva Académica',
    executiveSubtitle: 'Comparativo consolidado de prontidão, conclusão no prazo e notas por curso.',
    departmentScreenTitle: 'Visão do Curso',
    alertsScreenTitle: 'Alertas & Tópicos Críticos',
    teamScreenTitle: 'Equipa & Departamentos',
    libraryScreenTitle: 'Biblioteca Oficial',
    heatmapScreenTitle: 'Heatmap & Relatórios',
    thesisScreenTitle: 'Auditoria de TCC',
    newMissionCta: 'Nova Missão',
    newUnitCta: 'Novo Curso',
    addMemberCta: 'Adicionar Membro',
    uploadManualCta: 'Carregar Manual Oficial',
    openUnitCta: 'Abrir Curso',
    roleLabels: {
      owner: 'Reitoria / Proprietário',
      org_admin: 'Reitoria / Admin',
      dept_manager: 'Coordenador de Curso',
      dept_supervisor: 'Docente / Orientador',
      member: 'Estudante',
      analyst: 'Analista Académico',
    },
  },
  academy: {
    orgTypeName: 'Academia',
    unitSingular: 'Área',
    unitPlural: 'Áreas',
    leadColumnLabel: 'Coordenador / Formador',
    memberSingular: 'Formando',
    memberPlural: 'Formandos',
    teamScopeLabel: 'Minha Turma',
    executiveTitle: 'Visão Executiva da Academia',
    executiveSubtitle: 'Comparativo consolidado de prontidão, conclusão e aproveitamento por área.',
    departmentScreenTitle: 'Visão da Área',
    alertsScreenTitle: 'Alertas & Tópicos Críticos',
    teamScreenTitle: 'Equipa & Departamentos',
    libraryScreenTitle: 'Biblioteca Oficial',
    heatmapScreenTitle: 'Heatmap & Relatórios',
    thesisScreenTitle: 'Auditoria de TCC',
    newMissionCta: 'Nova Missão',
    newUnitCta: 'Nova Área',
    addMemberCta: 'Adicionar Membro',
    uploadManualCta: 'Carregar Manual Oficial',
    openUnitCta: 'Abrir Área',
    roleLabels: {
      owner: 'Direcção / Proprietário',
      org_admin: 'Director Académico / Admin',
      dept_manager: 'Coordenador de Área',
      dept_supervisor: 'Formador / Supervisor',
      member: 'Formando',
      analyst: 'Analista Pedagógico',
    },
  },
};

export function getOrgVisualLabels(orgType: OrgType | undefined | null): OrgVisualLabels {
  if (orgType === 'university') return ORG_LABELS_MAP.university;
  if (orgType === 'academy') return ORG_LABELS_MAP.academy;
  return ORG_LABELS_MAP.corporate;
}

export function getRoleDisplayLabel(
  orgType: OrgType | undefined | null,
  role: OrgMemberRole,
): string {
  return getOrgVisualLabels(orgType).roleLabels[role] ?? role;
}

export function getMissionStatusLabel(status: MissionProgressStatus | null): string {
  switch (status) {
    case 'completed':
      return 'Concluído';
    case 'in_progress':
      return 'Em curso';
    case 'overdue':
      return 'Atrasado';
    case 'pending':
      return 'Pendente';
    default:
      return 'Sem missão';
  }
}

export function getReadinessLabel(readiness: ReadinessStatus): string {
  switch (readiness) {
    case 'apto':
      return 'Apto';
    case 'at_risk':
      return 'Em risco / Não apto';
    default:
      return 'Em progresso';
  }
}

export function computeReadinessStatus(
  bestScore: number,
  minScore: number,
  attempts: number,
): ReadinessStatus {
  if (bestScore >= minScore) return 'apto';
  if (attempts >= 2 && bestScore < minScore) return 'at_risk';
  return 'in_progress';
}
