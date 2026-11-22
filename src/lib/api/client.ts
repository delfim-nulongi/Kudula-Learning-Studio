import type {
  AccountProfileType,
  AgeBand,
  AIHealthCheckResult,
  AIModelSpec,
  AIProviderDescriptor,
  AIProviderId,
  AITaskClass,
  ApiEnvelope,
  AsyncTask,
  AuthSession,
  CareerHubOverview,
  CareerProfileUpdatePayload,
  DocumentChunk,
  LibraryDocument,
  ListenTtsResponse,
  OnboardingUpdatePayload,
  PracticalCaseDifficulty,
  PracticalCaseDomain,
  ProblemDetails,
  RecoveryChannel,
  RecoveryRequestResponse,
  RecoveryVerifyResponse,
  SafetyProfile,
  StudioAnalysisSynthesis,
  StudioArtifact,
  StudioComparisonMatrix,
  StudioLayeredSummary,
  StudioMindMap,
  StudioOntologyGraph,
  StudioPracticalExamples,
  StudioProposalResponse,
  StudioSemanticGraph,
  StudioSession,
  StudioTabId,
  StudyProgramModule,
  SystemReadiness,
  TaskSseEvent,
  TutorActionKind,
  TutorAskResponse,
  UserPreferences,
  UserProfile,
  UserRole,
  WorkspaceContext,
} from '@/src/types/contracts';

export const MAX_CLIENT_UPLOAD_MB = 25;
export const MAX_CLIENT_UPLOAD_BYTES = MAX_CLIENT_UPLOAD_MB * 1024 * 1024;

export class KudulaApiError extends Error {
  public readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail || problem.title);
    this.name = 'KudulaApiError';
    this.problem = problem;
  }
}

export function getReadableApiError(err: unknown, fallback: string): string {
  if (err instanceof KudulaApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  if (err instanceof Error && err.message?.trim()) {
    return `${fallback} (${err.message.trim()})`;
  }
  return fallback;
}

function generateClientId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

/**
 * In-memory session token holder — intentionally never persisted to localStorage/sessionStorage.
 */
let inMemoryBearerToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  inMemoryBearerToken = token;
}

export function getApiAuthToken(): string | null {
  return inMemoryBearerToken;
}

function buildNonJsonHttpDetail(status: number): string {
  if (status === 413) {
    return 'O servidor ou proxy de pré-visualização recusou o ficheiro por exceder o limite de envio (HTTP 413). Comprima o PDF ou divida-o em partes menores.';
  }
  if (status === 401 || status === 403) {
    return `A sua sessão não foi validada para este pedido (HTTP ${status}). Inicie sessão novamente e volte a tentar.`;
  }
  if (status === 502 || status === 503 || status === 504) {
    return `O servidor demorou demasiado a processar ou está temporariamente a reiniciar (HTTP ${status}). Aguarde alguns segundos e tente novamente.`;
  }
  return `O servidor devolveu uma resposta inesperada (HTTP ${status}). Verifique o ficheiro e tente novamente.`;
}

async function parseErrorResponse(
  response: Response,
  path: string,
  requestId: string,
): Promise<KudulaApiError> {
  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('json');
  const payload = isJson ? await response.json().catch(() => null) : null;

  const problem: ProblemDetails =
    payload && typeof payload === 'object' && 'status' in payload && 'title' in payload
      ? (payload as ProblemDetails)
      : {
          type: 'https://kudula.ao/problems/http_error',
          title: `Erro HTTP ${response.status}`,
          status: response.status,
          detail: buildNonJsonHttpDetail(response.status),
          instance: `/api/v1${path}`,
          code: response.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'HTTP_ERROR',
          requestId: response.headers.get('X-Request-ID') ?? requestId,
        };
  return new KudulaApiError(problem);
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    formData?: FormData;
    signal?: AbortSignal;
    idempotent?: boolean;
    skipAuth?: boolean;
  } = {},
): Promise<ApiEnvelope<T>> {
  const requestId = generateClientId('req');
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Request-ID': requestId,
  };

  if (options.body !== undefined && !options.formData) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.idempotent) {
    headers['Idempotency-Key'] = generateClientId('idem');
  }
  if (!options.skipAuth && inMemoryBearerToken) {
    headers.Authorization = `Bearer ${inMemoryBearerToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.formData
        ? options.formData
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
      signal: options.signal,
    });
  } catch (networkErr) {
    if ((networkErr as Error)?.name === 'AbortError' && options.signal?.aborted) {
      throw networkErr;
    }
    const rawMsg = networkErr instanceof Error && networkErr.message ? ` (${networkErr.message})` : '';
    const isFileUpload = Boolean(options.formData);
    throw new KudulaApiError({
      type: 'https://kudula.ao/problems/network_error',
      title: isFileUpload ? 'Falha durante o envio do ficheiro' : 'Sem comunicação com o servidor',
      status: 0,
      detail: isFileUpload
        ? `O envio foi interrompido antes de chegar ao servidor${rawMsg}. Verifique se o ficheiro está guardado localmente (fora apenas da nuvem) e se não excede o limite de ligação.`
        : `Não foi possível contactar a API local da Kudula${rawMsg}. Verifique a ligação e tente novamente.`,
      instance: `/api/v1${path}`,
      code: 'NETWORK_ERROR',
      requestId,
    });
  }

  if (!response.ok) {
    throw await parseErrorResponse(response, path, requestId);
  }

  try {
    return (await response.json()) as ApiEnvelope<T>;
  } catch {
    const contentType = response.headers.get('content-type') || 'desconhecido';
    throw new KudulaApiError({
      type: 'https://kudula.ao/problems/invalid_json_response',
      title: 'Resposta inválida do servidor',
      status: response.status,
      detail: `O servidor respondeu com HTTP ${response.status} mas o formato (${contentType}) não era JSON válido — possível intercepção do proxy ou sessão expirada. Recarregue a página e tente novamente.`,
      instance: `/api/v1${path}`,
      code: 'INVALID_JSON_RESPONSE',
      requestId: response.headers.get('X-Request-ID') ?? requestId,
    });
  }
}

/**
 * Streams Server-Sent Events using fetch() with Authorization header
 * so session tokens are never exposed in query strings.
 */
export async function streamTaskEvents(
  taskId: string,
  onEvent: (event: TaskSseEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'X-Request-ID': generateClientId('sse'),
  };
  if (inMemoryBearerToken) {
    headers.Authorization = `Bearer ${inMemoryBearerToken}`;
  }

  const response = await fetch(`/api/v1/tasks/${encodeURIComponent(taskId)}/events`, {
    method: 'GET',
    headers,
    signal,
  });

  if (!response.ok || !response.body) {
    throw new KudulaApiError({
      type: 'https://kudula.ao/problems/sse_error',
      title: 'Falha ao abrir canal de eventos',
      status: response.status,
      detail: 'Não foi possível subscrever os eventos em tempo real desta tarefa.',
      instance: `/api/v1/tasks/${taskId}/events`,
      code: 'SSE_ERROR',
      requestId: response.headers.get('X-Request-ID') ?? generateClientId('sse'),
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const dataLine = frame
        .split('\n')
        .find((line) => line.startsWith('data:'));
      if (!dataLine) continue;
      const jsonStr = dataLine.slice('data:'.length).trim();
      if (!jsonStr) continue;
      try {
        const parsed = JSON.parse(jsonStr) as TaskSseEvent;
        onEvent(parsed);
      } catch {
        // Ignore malformed comment/heartbeat chunks
      }
    }
  }
}

export const kudulaApi = {
  getReadiness: (signal?: AbortSignal) =>
    request<SystemReadiness>('/health/ready', { skipAuth: true, signal }),

  registerAccount: (input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    profileType: AccountProfileType;
    institution?: string;
    gradeLevel?: string;
    ageBand?: AgeBand;
    guardianContactEmail?: string;
  }) =>
    request<AuthSession>('/auth/register', {
      method: 'POST',
      body: input,
      skipAuth: true,
      idempotent: true,
    }),

  loginWithPassword: (input: {
    identifier: string;
    password: string;
    rememberDevice?: boolean;
  }) => request<AuthSession>('/auth/login', { method: 'POST', body: input, skipAuth: true }),

  requestPasswordRecovery: (input: { identifier: string; channel: RecoveryChannel }) =>
    request<RecoveryRequestResponse>('/auth/recovery/request', {
      method: 'POST',
      body: input,
      skipAuth: true,
    }),

  resendRecoveryOtp: (input: { challengeId: string; channel?: RecoveryChannel }) =>
    request<RecoveryRequestResponse>('/auth/recovery/resend', {
      method: 'POST',
      body: input,
      skipAuth: true,
    }),

  verifyRecoveryOtp: (input: {
    challengeId: string;
    code: string;
    simulateExpired?: boolean;
  }) =>
    request<RecoveryVerifyResponse>('/auth/recovery/verify-otp', {
      method: 'POST',
      body: input,
      skipAuth: true,
    }),

  resetPasswordWithToken: (input: {
    challengeId: string;
    resetToken: string;
    newPassword: string;
    revokeOtherSessions: boolean;
  }) =>
    request<AuthSession>('/auth/recovery/reset-password', {
      method: 'POST',
      body: input,
      skipAuth: true,
    }),

  createSession: (input?: {
    name?: string;
    email?: string;
    role?: UserRole;
    institution?: string;
  }) => request<AuthSession>('/auth/session', { method: 'POST', body: input ?? {}, skipAuth: true }),

  logout: () => request<{ signedOut: boolean }>('/auth/logout', { method: 'POST' }),

  updateRole: (role: UserRole) =>
    request<UserProfile>('/auth/role', { method: 'PATCH', body: { role } }),

  getCurrentUser: () => request<UserProfile>('/users/me'),

  updateProfile: (patch: {
    name?: string;
    phone?: string;
    profileType?: AccountProfileType;
    institution?: string;
    courseOrFocus?: string;
    safetyProfile?: Partial<SafetyProfile>;
  }) => request<UserProfile>('/users/me', { method: 'PATCH', body: patch }),

  updatePreferences: (prefs: Partial<UserPreferences>) =>
    request<UserProfile>('/users/me/preferences', { method: 'PATCH', body: prefs }),

  updateOnboarding: (patch: OnboardingUpdatePayload) =>
    request<UserProfile>('/users/me/onboarding', { method: 'PATCH', body: patch }),

  exportUserData: () => request<Record<string, unknown>>('/users/me/export'),

  // --- Smart Library Documents (SCR-10 & SCR-11) ---
  listDocuments: (params?: {
    q?: string;
    discipline?: string;
    format?: string;
    status?: string;
    sort?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.q) query.set('q', params.q);
    if (params?.discipline && params.discipline !== 'all') query.set('discipline', params.discipline);
    if (params?.format && params.format !== 'all') query.set('format', params.format);
    if (params?.status && params.status !== 'all') query.set('status', params.status);
    if (params?.sort) query.set('sort', params.sort);
    const qs = query.toString();
    return request<LibraryDocument[]>(`/documents${qs ? `?${qs}` : ''}`);
  },

  uploadDocumentFile: (input: {
    file: File;
    workspaceId?: string;
    discipline?: string;
    title?: string;
    simulateError?: boolean;
  }) => {
    const formData = new FormData();
    formData.append('file', input.file);
    if (input.workspaceId) formData.append('workspaceId', input.workspaceId);
    if (input.discipline) formData.append('discipline', input.discipline);
    if (input.title) formData.append('title', input.title);
    if (input.simulateError) formData.append('simulateError', 'true');

    return request<LibraryDocument>('/documents/upload', {
      method: 'POST',
      formData,
      idempotent: true,
    });
  },

  createTextDocument: (input: {
    workspaceId?: string;
    title: string;
    discipline?: string;
    content: string;
  }) =>
    request<LibraryDocument>('/documents/text', {
      method: 'POST',
      body: input,
      idempotent: true,
    }),

  getDocument: (id: string) => request<LibraryDocument>(`/documents/${encodeURIComponent(id)}`),

  updateDocument: (
    id: string,
    patch: {
      title?: string;
      discipline?: string;
      readingProgress?: number;
      markOpened?: boolean;
    },
  ) =>
    request<LibraryDocument>(`/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),

  reprocessDocument: (id: string) =>
    request<LibraryDocument>(`/documents/${encodeURIComponent(id)}/reprocess`, {
      method: 'POST',
    }),

  deleteDocument: (id: string) =>
    request<{ deletedId: string }>(`/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  downloadDocumentFile: async (id: string, fallbackFilename: string): Promise<void> => {
    const requestId = generateClientId('dl');
    const headers: Record<string, string> = {
      'X-Request-ID': requestId,
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }

    const response = await fetch(`/api/v1/documents/${encodeURIComponent(id)}/download`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw await parseErrorResponse(response, `/documents/${id}/download`, requestId);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  listWorkspaces: () => request<WorkspaceContext[]>('/workspaces'),

  createWorkspace: (input: {
    name: string;
    description: string;
    defaultStudioTab?: StudioTabId;
  }) => request<WorkspaceContext>('/workspaces', { method: 'POST', body: input, idempotent: true }),

  listTasks: () => request<AsyncTask[]>('/tasks'),

  createTask: (input: {
    workspaceId: string;
    title: string;
    kind?: AsyncTask['kind'];
    requiresApproval?: boolean;
  }) => request<AsyncTask>('/tasks', { method: 'POST', body: input, idempotent: true }),

  approveTask: (taskId: string) =>
    request<AsyncTask>(`/tasks/${encodeURIComponent(taskId)}/approve`, { method: 'POST' }),

  cancelTask: (taskId: string) =>
    request<AsyncTask>(`/tasks/${encodeURIComponent(taskId)}/cancel`, { method: 'POST' }),

  listAIProviders: () => request<AIProviderDescriptor[]>('/ai/providers'),

  getAICapabilities: () =>
    request<{
      defaultProvider: AIProviderId;
      routingTable: Record<AITaskClass, { provider: AIProviderId; model: string }>;
      models: AIModelSpec[];
      foundationNote: string;
    }>('/ai/capabilities'),

  runAIHealthCheck: (input?: { provider?: AIProviderId; model?: string }) =>
    request<AIHealthCheckResult>('/ai/health-check', { method: 'POST', body: input ?? {} }),

  // --- Learning Studio 1.1 & Tutor Kudu Contextual (Phase F2) ---
  getDocumentChunks: (docId: string) =>
    request<DocumentChunk[]>(`/documents/${encodeURIComponent(docId)}/chunks`),

  getStudioSession: (workspaceId: string) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}`),

  updateStudioSources: (
    workspaceId: string,
    input: { linkedDocumentIds: string[]; activeDocumentId?: string | null },
  ) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/sources`, {
      method: 'PATCH',
      body: input,
    }),

  askTutorKudu: (
    workspaceId: string,
    input: {
      message: string;
      activeDocumentId?: string | null;
      focusedChunkId?: string | null;
      actionKind?: TutorActionKind;
    },
  ) =>
    request<TutorAskResponse>(`/studio/${encodeURIComponent(workspaceId)}/tutor/ask`, {
      method: 'POST',
      body: input,
    }),

  generateOverviewProposal: (workspaceId: string) =>
    request<StudioProposalResponse>(`/studio/${encodeURIComponent(workspaceId)}/proposals/overview`, {
      method: 'POST',
      body: {},
    }),

  generateProgramProposal: (workspaceId: string, focusPrompt?: string) =>
    request<StudioProposalResponse>(`/studio/${encodeURIComponent(workspaceId)}/proposals/program`, {
      method: 'POST',
      body: focusPrompt ? { focusPrompt } : {},
    }),

  decideStudioProposal: (
    workspaceId: string,
    proposalId: string,
    input: { decision: 'approve' | 'reject'; refinementNote?: string },
  ) =>
    request<StudioSession>(
      `/studio/${encodeURIComponent(workspaceId)}/approvals/${encodeURIComponent(proposalId)}/decide`,
      {
        method: 'POST',
        body: input,
      },
    ),

  saveStudioArtifact: (
    workspaceId: string,
    input: {
      title: string;
      content: string;
      kind: StudioArtifact['kind'];
      messageId?: string;
      citationIds?: string[];
    },
  ) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/artifacts`, {
      method: 'POST',
      body: input,
    }),

  deleteStudioArtifact: (workspaceId: string, artifactId: string) =>
    request<StudioSession>(
      `/studio/${encodeURIComponent(workspaceId)}/artifacts/${encodeURIComponent(artifactId)}`,
      {
        method: 'DELETE',
      },
    ),

  addStudioMarginNote: (
    workspaceId: string,
    input: {
      documentId: string;
      chunkId?: string;
      pageNumber: number;
      excerpt: string;
      note: string;
    },
  ) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/notes`, {
      method: 'POST',
      body: input,
    }),

  deleteStudioMarginNote: (workspaceId: string, noteId: string) =>
    request<StudioSession>(
      `/studio/${encodeURIComponent(workspaceId)}/notes/${encodeURIComponent(noteId)}`,
      {
        method: 'DELETE',
      },
    ),

  updateStudioProgram: (workspaceId: string, programModules: StudyProgramModule[]) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/program`, {
      method: 'PATCH',
      body: { programModules },
    }),

  // --- Phase F3: Learning Studio 1.2 Document Intelligence ---
  generateAnalysisSynthesis: (workspaceId: string, focusPrompt?: string) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/analysis/generate`, {
      method: 'POST',
      body: focusPrompt ? { focusPrompt } : {},
    }),

  saveAnalysisSynthesis: (workspaceId: string, analysis: StudioAnalysisSynthesis) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/analysis`, {
      method: 'PATCH',
      body: { analysis },
    }),

  generateLayeredSummary: (workspaceId: string, documentId?: string | null) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/summary/generate`, {
      method: 'POST',
      body: documentId ? { documentId } : {},
    }),

  saveLayeredSummary: (workspaceId: string, layeredSummary: StudioLayeredSummary) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/summary`, {
      method: 'PATCH',
      body: { layeredSummary },
    }),

  generateMindMap: (workspaceId: string, documentId?: string | null) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/mindmap/generate`, {
      method: 'POST',
      body: documentId ? { documentId } : {},
    }),

  saveMindMap: (workspaceId: string, mindMap: StudioMindMap) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/mindmap`, {
      method: 'PATCH',
      body: { mindMap },
    }),

  generateSemanticGraph: (workspaceId: string) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/semantic-graph/generate`, {
      method: 'POST',
      body: {},
    }),

  saveSemanticGraph: (workspaceId: string, semanticGraph: StudioSemanticGraph) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/semantic-graph`, {
      method: 'PATCH',
      body: { semanticGraph },
    }),

  generateOntologyGraph: (workspaceId: string) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/ontology/generate`, {
      method: 'POST',
      body: {},
    }),

  saveOntologyGraph: (workspaceId: string, ontologyGraph: StudioOntologyGraph) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/ontology`, {
      method: 'PATCH',
      body: { ontologyGraph },
    }),

  generatePracticalExamples: (
    workspaceId: string,
    input?: {
      domain?: 'all' | PracticalCaseDomain;
      difficulty?: PracticalCaseDifficulty;
      focusPrompt?: string;
    },
  ) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/examples/generate`, {
      method: 'POST',
      body: input ?? {},
    }),

  savePracticalExamples: (workspaceId: string, practicalExamples: StudioPracticalExamples) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/examples`, {
      method: 'PATCH',
      body: { practicalExamples },
    }),

  generateComparisonMatrix: (workspaceId: string, options?: { syncFromAnalysis?: boolean }) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/comparison/generate`, {
      method: 'POST',
      body: options ?? {},
    }),

  saveComparisonMatrix: (workspaceId: string, comparisonMatrix: StudioComparisonMatrix) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/comparison`, {
      method: 'PATCH',
      body: { comparisonMatrix },
    }),

  prepareListenScript: (
    workspaceId: string,
    input?: { documentId?: string | null; mode?: 'full' | 'essential' },
  ) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/listen/prepare`, {
      method: 'POST',
      body: input ?? {},
    }),

  synthesizeListenAudio: (
    workspaceId: string,
    input: { text: string; voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' },
  ) =>
    request<ListenTtsResponse>(`/studio/${encodeURIComponent(workspaceId)}/listen/tts`, {
      method: 'POST',
      body: input,
    }),

  saveExportedReportToLibrary: (
    workspaceId: string,
    input: { title: string; markdownContent: string; discipline?: string },
  ) =>
    request<LibraryDocument>(
      `/studio/${encodeURIComponent(workspaceId)}/export/save-to-library`,
      {
        method: 'POST',
        body: input,
      },
    ),

  // --- Career Hub Architectural Foundation (Prepared F1/F2 -> Full Launch F7) ---
  getCareerOverview: () => request<CareerHubOverview>('/career/overview'),

  updateCareerProfile: (patch: CareerProfileUpdatePayload) =>
    request<CareerHubOverview>('/career/profile', {
      method: 'PATCH',
      body: patch,
    }),

  triggerSampleError: () => request<never>('/diagnostics/error-sample'),
};
