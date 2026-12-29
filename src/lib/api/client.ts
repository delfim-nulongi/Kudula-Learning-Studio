import {
  CURRENT_TERMS_VERSION,
  type AccountDeletionResponse,
  type AccountProfileType,
  AgeBand,
  AdminAccountScope,
  AdminB2bHealthResponse,
  AdminGlobalVoucherRecord,
  AdminGlobalVouchersResponse,
  AdminManageSubscriptionInput,
  AdminOrgMemberOverrideInput,
  AdminOrgStructureResponse,
  AdminOrganizationRecord,
  AdminOrganizationsListResponse,
  AdminOverviewMetrics,
  AdminPaymentProofRecord,
  AdminTelemetryOverview,
  AdminUserRecord,
  AdminUsersListResponse,
  CreateAdminOrganizationInput,
  CreateAdminOrganizationResponse,
  UpdateAdminOrganizationInput,
  AIHealthCheckResult,
  AIModelSpec,
  AIProviderDescriptor,
  AIProviderId,
  AITaskClass,
  ApiEnvelope,
  AppLocale,
  AsyncTask,
  AuthSession,
  BillingStatusSnapshot,
  CareerHubOverview,
  CareerProfileUpdatePayload,
  CompleteFlashcardSessionRequest,
  CompleteFlashcardSessionResponse,
  CompleteQuizAttemptRequest,
  CompleteQuizAttemptResponse,
  CompleteSocraticSessionResponse,
  CourseDetail,
  CourseProgressOverviewResponse,
  CourseSummary,
  AddOrganizationMemberInput,
  AddOrganizationMemberResponse,
  ArchiveOfficialManualInput,
  ArchiveOfficialManualResponse,
  CreateDepartmentInput,
  CreateDepartmentResponse,
  CreateMissionInput,
  CreateMissionResponse,
  DepartmentDetailResponse,
  DocumentChunk,
  ExamModeGeneratedMaterial,
  ExamModeGenerateRequest,
  HeatmapPeriodFilter,
  InstitutionalAlertsResponse,
  InstitutionalAssignableMemberOption,
  InstitutionalContextResponse,
  InstitutionalExecutiveOverview,
  InstitutionalHeatmapResponse,
  InstitutionalLibraryResponse,
  InstitutionalTeamManagementResponse,
  MemberMissionsResponse,
  OfficialDocumentOption,
  OrgType,
  PaidMonetizationPlanId,
  PaymentProofRecord,
  PaymentProofStatus,
  BulkCsvActivateInput,
  BulkCsvActivateResponse,
  CreateVouchersInput,
  CreateVouchersResponse,
  InstitutionalVouchersListResponse,
  JoinClassByCodeResponse,
  RedeemVoucherResponse,
  SubmitPreDefenseAnswersInput,
  SubmitThesisAuditInput,
  ThesisAuditRecord,
  ThesisAuditsListResponse,
  UpdateDepartmentJoinCodeInput,
  UpdateDepartmentJoinCodeResponse,
  UpdateMemberStatusResponse,
  UploadOfficialManualInput,
  UploadOfficialManualResponse,
  GenerateCourseRequest,
  GenerateCourseResponse,
  GenerateFlashcardsRequest,
  GenerateQuizRequest,
  LearningExerciseAttemptRecord,
  LearningExerciseClientView,
  LearningExerciseType,
  LearningTelemetryEventRecord,
  LessonProgressRecord,
  RecordFlashcardReviewRequest,
  RecordFlashcardReviewResponse,
  RecordLearningTelemetryRequest,
  SaveCoursePayload,
  SubmitQuizAnswerRequest,
  SubmitQuizAnswerResponse,
  SuggestCourseObjectivesRequest,
  SuggestCourseObjectivesResponse,
  KuduVoiceArtifactResponse,
  KuduVoiceCapabilities,
  KuduVoiceCompleteResponse,
  KuduVoiceMode,
  KuduVoiceName,
  KuduVoiceSessionRecord,
  KuduVoiceTicketResponse,
  KuduVoiceTranscriptTurn,
  KuduVoiceUsageSummary,
  KuduVoiceVisualAid,
  LearningVoiceAvailableContextsResponse,
  LearningVoiceContextInput,
  KuiAssessmentKind,
  KuiBehavioralEventType,
  KuiLearningFormatPreference,
  KuiModuleName,
  KuiOverviewResponse,
  KuiPreferredDepth,
  KuiPreferredPace,
  LibraryDocument,
  ListenTtsResponse,
  ListenVoiceProfileId,
  OnboardingUpdatePayload,
  PracticalCaseDifficulty,
  PracticalCaseDomain,
  ProblemDetails,
  RecoveryChannel,
  RecoveryRequestResponse,
  RecoveryVerifyResponse,
  SafetyProfile,
  SocraticIntent,
  StudioAnalysisSynthesis,
  StudioArtifact,
  StudioCitation,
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
  TutorPedagogicalMode,
  KuduVideoAssetItem,
  KuduVideoCatalogResponse,
  UserPreferences,
  UserProfile,
  UserRole,
  WaitlistEntry,
  WaitlistProfileId,
  WaitlistSummaryResponse,
  WorkspaceContext,
} from '@/src/types/contracts';

export const MAX_CLIENT_UPLOAD_MB = 25;
export const MAX_CLIENT_UPLOAD_BYTES = MAX_CLIENT_UPLOAD_MB * 1024 * 1024;
const CLIENT_UPLOAD_CHUNK_BYTES = 384 * 1024; // 384 KB binary -> ~512 KB base64 JSON per request
const CLIENT_UPLOAD_CONCURRENCY = 3;

export interface UploadProgressInfo {
  phase: 'reading' | 'uploading' | 'extracting';
  percent: number;
  uploadedChunks?: number;
  totalChunks?: number;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const SLICE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += SLICE) {
    const sub = bytes.subarray(i, Math.min(i + SLICE, bytes.length));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableTransportError(err: unknown): boolean {
  if (!(err instanceof KudulaApiError)) return false;
  const { code, status } = err.problem;
  return (
    code === 'NETWORK_ERROR' ||
    code === 'INVALID_JSON_RESPONSE' ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

async function pingBackendHealth(): Promise<void> {
  try {
    await fetch(`/api/v1/health/live?_t=${Date.now()}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    // Best-effort connection warm-up
  }
}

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
let currentApiLocale: AppLocale = 'pt-AO';

export function setApiAuthToken(token: string | null): void {
  inMemoryBearerToken = token;
}

export function getApiAuthToken(): string | null {
  return inMemoryBearerToken;
}

export function setApiLocale(locale: AppLocale): void {
  currentApiLocale = locale;
}

export function getApiLocale(): AppLocale {
  return currentApiLocale;
}

function locMsg(map: { pt: string; en: string; fr: string }): string {
  if (currentApiLocale === 'en-US') return map.en;
  if (currentApiLocale === 'fr-FR') return map.fr;
  return map.pt;
}

function buildNonJsonHttpDetail(status: number): string {
  if (status === 413) {
    return locMsg({
      pt: 'O servidor recusou o ficheiro por exceder o limite de envio (HTTP 413). Comprima o documento ou divida-o em partes menores.',
      en: 'The server rejected the file because it exceeds the upload size limit (HTTP 413). Compress or split the file and try again.',
      fr: 'Le serveur a refusé le fichier car il dépasse la limite d’envoi (HTTP 413). Compressez ou divisez le document et réessayez.',
    });
  }
  if (status === 401 || status === 403) {
    return locMsg({
      pt: `A sua sessão não foi validada para este pedido (HTTP ${status}). Inicie sessão novamente e volte a tentar.`,
      en: `Your session could not be verified for this request (HTTP ${status}). Please sign in again and retry.`,
      fr: `Votre session n’a pas pu être vérifiée pour cette requête (HTTP ${status}). Veuillez vous reconnecter et réessayer.`,
    });
  }
  if (status === 502 || status === 503 || status === 504) {
    return locMsg({
      pt: `O servidor demorou demasiado a processar ou está temporariamente a reiniciar (HTTP ${status}). Aguarde alguns segundos e tente novamente.`,
      en: `The server timed out or is temporarily restarting (HTTP ${status}). Please wait a few seconds and try again.`,
      fr: `Le serveur a mis trop de temps à répondre ou redémarre temporairement (HTTP ${status}). Patientez quelques secondes et réessayez.`,
    });
  }
  return locMsg({
    pt: `O servidor devolveu uma resposta inesperada (HTTP ${status}). Verifique os dados e tente novamente.`,
    en: `The server returned an unexpected response (HTTP ${status}). Please try again.`,
    fr: `Le serveur a renvoyé une réponse inattendue (HTTP ${status}). Veuillez réessayer.`,
  });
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
    retries?: number;
  } = {},
): Promise<ApiEnvelope<T>> {
  const maxRetries = Math.max(0, options.retries ?? 0);
  const method = options.method ?? 'GET';
  const idempotencyKey = options.idempotent ? generateClientId('idem') : undefined;

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      if (options.signal?.aborted) {
        throw new DOMException('Pedido cancelado pelo utilizador.', 'AbortError');
      }
      await sleepMs(450 * Math.pow(2, attempt - 1));
      await pingBackendHealth();
    }

    const requestId = generateClientId('req');
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
    };

    if (options.body !== undefined && !options.formData) {
      headers['Content-Type'] = 'application/json';
    }
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    if (!options.skipAuth && inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }

    let response: Response;
    try {
      response = await fetch(`/api/v1${path}`, {
        method,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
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
      const rawMsg =
        networkErr instanceof Error && networkErr.message ? ` (${networkErr.message})` : '';
      const isFileUpload = Boolean(options.formData);
      const errObj = new KudulaApiError({
        type: 'https://kudula.ao/problems/network_error',
        title: isFileUpload
          ? locMsg({
              pt: 'Falha durante o envio do ficheiro',
              en: 'File upload failed',
              fr: 'Échec de l’envoi du fichier',
            })
          : locMsg({
              pt: 'Sem comunicação com o servidor',
              en: 'Unable to reach the server',
              fr: 'Impossible de joindre le serveur',
            }),
        status: 0,
        detail: isFileUpload
          ? locMsg({
              pt: `O envio foi interrompido antes de chegar ao servidor${rawMsg}. Verifique se o ficheiro está guardado localmente e tente novamente.`,
              en: `The upload was interrupted before reaching the server${rawMsg}. Ensure the file is stored locally and try again.`,
              fr: `L’envoi a été interrompu avant d’atteindre le serveur${rawMsg}. Vérifiez que le fichier est stocké localement et réessayez.`,
            })
          : locMsg({
              pt: `Não foi possível contactar a API da Kudula${rawMsg}. Verifique a ligação e tente novamente.`,
              en: `Could not reach the Kudula API${rawMsg}. Check your connection and try again.`,
              fr: `Impossible de contacter l’API Kudula${rawMsg}. Vérifiez votre connexion et réessayez.`,
            }),
        instance: `/api/v1${path}`,
        code: 'NETWORK_ERROR',
        requestId,
      });
      lastError = errObj;
      if (attempt < maxRetries) continue;
      throw errObj;
    }

    if (!response.ok) {
      const errObj = await parseErrorResponse(response, path, requestId);
      lastError = errObj;
      if (attempt < maxRetries && isRetryableTransportError(errObj)) continue;
      throw errObj;
    }

    try {
      return (await response.json()) as ApiEnvelope<T>;
    } catch {
      const contentType = response.headers.get('content-type') || 'desconhecido';
      const errObj = new KudulaApiError({
        type: 'https://kudula.ao/problems/invalid_json_response',
        title: 'Resposta inválida do servidor',
        status: response.status,
        detail: `O servidor respondeu com HTTP ${response.status} mas o formato (${contentType}) não era JSON válido — possível intercepção temporária do proxy ou sessão expirada. Recarregue a página e tente novamente.`,
        instance: `/api/v1${path}`,
        code: 'INVALID_JSON_RESPONSE',
        requestId: response.headers.get('X-Request-ID') ?? requestId,
      });
      lastError = errObj;
      if (attempt < maxRetries) continue;
      throw errObj;
    }
  }

  throw lastError;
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
  let lastEventId = 0;
  let reachedTerminal = false;
  const maxReconnects = 3;

  for (let attempt = 0; attempt <= maxReconnects; attempt++) {
    if (signal?.aborted) return;

    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 350 * attempt));
      if (signal?.aborted) return;
    }

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'X-Request-ID': generateClientId('sse'),
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }
    if (lastEventId > 0) {
      headers['Last-Event-ID'] = String(lastEventId);
    }

    let response: Response;
    try {
      response = await fetch(`/api/v1/tasks/${encodeURIComponent(taskId)}/events`, {
        method: 'GET',
        headers,
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (attempt < maxReconnects) continue;
      throw err;
    }

    if (!response.ok || !response.body) {
      if (response.status >= 400 && response.status < 500) {
        throw new KudulaApiError({
          type: 'https://kudula.ao/problems/sse_error',
          title: locMsg({
            pt: 'Falha ao abrir canal de eventos',
            en: 'Failed to open event stream',
            fr: 'Échec de l’ouverture du flux d’événements',
          }),
          status: response.status,
          detail: locMsg({
            pt: 'Não foi possível subscrever os eventos em tempo real desta tarefa.',
            en: 'Could not subscribe to real-time events for this task.',
            fr: 'Impossible de s’abonner aux événements en temps réel de cette tâche.',
          }),
          instance: `/api/v1/tasks/${taskId}/events`,
          code: 'SSE_ERROR',
          requestId: response.headers.get('X-Request-ID') ?? generateClientId('sse'),
        });
      }
      if (attempt < maxReconnects) continue;
      throw new KudulaApiError({
        type: 'https://kudula.ao/problems/sse_error',
        title: locMsg({
          pt: 'Falha ao abrir canal de eventos',
          en: 'Failed to open event stream',
          fr: 'Échec de l’ouverture du flux d’événements',
        }),
        status: response.status,
        detail: locMsg({
          pt: 'Não foi possível subscrever os eventos em tempo real desta tarefa.',
          en: 'Could not subscribe to real-time events for this task.',
          fr: 'Impossible de s’abonner aux événements en temps réel de cette tâche.',
        }),
        instance: `/api/v1/tasks/${taskId}/events`,
        code: 'SSE_ERROR',
        requestId: response.headers.get('X-Request-ID') ?? generateClientId('sse'),
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const processTaskFrame = (frame: string) => {
      let frameId: number | null = null;
      const dataLines: string[] = [];
      for (const line of frame.split('\n')) {
        if (line.startsWith(':')) continue;
        if (line.startsWith('id:')) {
          const parsedId = Number.parseInt(line.slice('id:'.length).trim(), 10);
          if (Number.isSafeInteger(parsedId) && parsedId > 0) {
            frameId = parsedId;
          }
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice('data:'.length).trim());
        }
      }
      if (frameId !== null && frameId <= lastEventId) {
        return; // Deduplicate already processed event
      }
      if (frameId !== null) {
        lastEventId = frameId;
      }
      if (dataLines.length === 0) return;
      const jsonStr = dataLines.join('\n');
      if (!jsonStr) return;
      try {
        const parsed = JSON.parse(jsonStr) as TaskSseEvent;
        if (
          parsed.type === 'task.completed' ||
          parsed.type === 'task.failed' ||
          parsed.type === 'task.cancelled' ||
          parsed.task?.state === 'completed' ||
          parsed.task?.state === 'failed' ||
          parsed.task?.state === 'cancelled'
        ) {
          reachedTerminal = true;
        }
        onEvent(parsed);
      } catch {
        // Ignore malformed comment/heartbeat chunks
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          if (frame.trim()) processTaskFrame(frame);
        }
      }
      if (buffer.trim()) {
        processTaskFrame(buffer);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (reachedTerminal) return;
      if (attempt < maxReconnects) continue;
      throw err;
    }

    if (reachedTerminal) return;
  }
}

async function postSseStream<TDone>(
  path: string,
  body: unknown,
  handlers: {
    onStatus?: (stage: string, detail?: string) => void;
    onDelta?: (text: string) => void;
  },
  signal?: AbortSignal,
): Promise<TDone> {
  const requestId = generateClientId('sse');
  let streamId: string | null = null;
  let lastEventId = 0;
  let finalResult: TDone | undefined;
  let streamError: { code?: string; title?: string; detail?: string } | null = null;
  const maxReconnects = 3;

  const processFrame = (frame: string) => {
    let eventName = 'message';
    let frameId: number | null = null;
    const dataLines: string[] = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('id:')) {
        const parsedId = Number.parseInt(line.slice('id:'.length).trim(), 10);
        if (Number.isSafeInteger(parsedId) && parsedId > 0) {
          frameId = parsedId;
        }
      } else if (line.startsWith('event:')) {
        eventName = line.slice('event:'.length).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice('data:'.length).trim());
      }
    }
    if (frameId !== null && frameId <= lastEventId) {
      return; // Strictly deduplicate replayed events
    }
    if (frameId !== null) {
      lastEventId = frameId;
    }
    if (dataLines.length === 0) return;
    const raw = dataLines.join('\n');
    try {
      const payload = JSON.parse(raw) as Record<string, unknown>;
      if (eventName === 'stream_init') {
        if (typeof payload.streamId === 'string' && payload.streamId) {
          streamId = payload.streamId;
        }
      } else if (eventName === 'status') {
        handlers.onStatus?.(
          typeof payload.stage === 'string' ? payload.stage : '',
          typeof payload.detail === 'string' ? payload.detail : undefined,
        );
      } else if (eventName === 'delta') {
        if (typeof payload.text === 'string' && payload.text) {
          handlers.onDelta?.(payload.text);
        }
      } else if (eventName === 'done') {
        finalResult = payload as unknown as TDone;
      } else if (eventName === 'error') {
        streamError = {
          code: typeof payload.code === 'string' ? payload.code : 'AI_STREAM_ERROR',
          title:
            typeof payload.title === 'string'
              ? payload.title
              : locMsg({
                  pt: 'Falha temporária',
                  en: 'Temporary failure',
                  fr: 'Défaillance temporaire',
                }),
          detail:
            typeof payload.detail === 'string'
              ? payload.detail
              : locMsg({
                  pt: 'Não foi possível concluir o pedido em tempo real.',
                  en: 'Could not complete the real-time request.',
                  fr: 'Impossible de terminer la requête en temps réel.',
                }),
        };
      }
    } catch {
      // Ignore non-JSON keepalive frames
    }
  };

  for (let attempt = 0; attempt <= maxReconnects; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const isResume = attempt > 0 && Boolean(streamId);
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
    };
    if (!isResume) {
      headers['Content-Type'] = 'application/json';
    }
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }
    if (isResume && lastEventId > 0) {
      headers['Last-Event-ID'] = String(lastEventId);
    }

    const targetUrl = isResume
      ? `/api/v1${path}/${encodeURIComponent(streamId!)}`
      : `/api/v1${path}`;

    let response: Response;
    try {
      response = await fetch(targetUrl, {
        method: isResume ? 'GET' : 'POST',
        headers,
        body: isResume ? undefined : JSON.stringify(body ?? {}),
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (streamId && attempt < maxReconnects) continue;
      throw new KudulaApiError({
        type: 'https://kudula.ao/problems/network_error',
        title: locMsg({
          pt: 'Falha de ligação ao servidor Kudula',
          en: 'Connection to Kudula server failed',
          fr: 'Échec de connexion au serveur Kudula',
        }),
        status: 0,
        detail: locMsg({
          pt: 'Não foi possível abrir o canal em tempo real com o servidor.',
          en: 'Could not open a real-time channel with the server.',
          fr: 'Impossible d’ouvrir le canal en temps réel avec le serveur.',
        }),
        instance: targetUrl,
        code: 'NETWORK_ERROR',
        requestId,
      });
    }

    const headerStreamId = response.headers.get('X-Stream-Id');
    if (headerStreamId) {
      streamId = headerStreamId;
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || !response.body || !contentType.includes('text/event-stream')) {
      if (response.status >= 400 && response.status < 500) {
        throw await parseErrorResponse(response, path, requestId);
      }
      if (streamId && attempt < maxReconnects) continue;
      throw await parseErrorResponse(response, path, requestId);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          if (frame.trim()) processFrame(frame);
        }
      }
      if (buffer.trim()) {
        processFrame(buffer);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (finalResult !== undefined || streamError !== null) {
        break;
      }
      if (streamId && attempt < maxReconnects) {
        continue;
      }
      throw err;
    }

    if (finalResult !== undefined || streamError !== null || !streamId) {
      break;
    }
  }

  if (streamError) {
    const errInfo = streamError as { code?: string; title?: string; detail?: string };
    throw new KudulaApiError({
      type: `https://kudula.ao/problems/${(errInfo.code ?? 'stream_error').toLowerCase()}`,
      title:
        errInfo.title ??
        locMsg({
          pt: 'Falha no processamento em tempo real',
          en: 'Real-time processing failed',
          fr: 'Échec du traitement en temps réel',
        }),
      status: 502,
      detail:
        errInfo.detail ??
        locMsg({
          pt: 'Não foi possível concluir a resposta. Tente novamente.',
          en: 'Could not finish the response. Please try again.',
          fr: 'Impossible de terminer la réponse. Veuillez réessayer.',
        }),
      instance: `/api/v1${path}`,
      code: errInfo.code ?? 'AI_STREAM_ERROR',
      requestId,
    });
  }

  if (finalResult === undefined) {
    throw new KudulaApiError({
      type: 'https://kudula.ao/problems/incomplete_stream',
      title: locMsg({
        pt: 'Ligação interrompida',
        en: 'Connection interrupted',
        fr: 'Connexion interrompue',
      }),
      status: 502,
      detail: locMsg({
        pt: 'O fluxo em tempo real terminou antes de concluir o resultado. Tente novamente.',
        en: 'The real-time stream ended before finishing. Please try again.',
        fr: 'Le flux en temps réel s’est interrompu avant la fin. Veuillez réessayer.',
      }),
      instance: `/api/v1${path}`,
      code: 'INCOMPLETE_STREAM',
      requestId,
    });
  }

  return finalResult;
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
    locale?: AppLocale;
    termsAccepted: boolean;
    termsVersion?: string;
    ref?: string;
    createOrganization?: boolean;
    organizationName?: string;
    organizationType?: OrgType;
  }) =>
    request<AuthSession>('/auth/register', {
      method: 'POST',
      body: {
        ...input,
        termsVersion: input.termsVersion ?? CURRENT_TERMS_VERSION,
        locale: input.locale ?? currentApiLocale,
      },
      skipAuth: true,
      idempotent: true,
    }),

  markWelcomeCardSeen: async (): Promise<ApiEnvelope<UserProfile>> => {
    const requestId = generateClientId('req');
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }
    const response = await fetch('/api/user/welcome-card-seen', {
      method: 'PATCH',
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!response.ok) {
      throw await parseErrorResponse(response, '/user/welcome-card-seen', requestId);
    }
    return (await response.json()) as ApiEnvelope<UserProfile>;
  },

  resendWelcomeCardEmail: async (): Promise<
    ApiEnvelope<{
      sent: boolean;
      mode: 'resend' | 'skipped';
      maskedEmail: string;
      memberNumber: number;
      referralCode: string;
      messageId?: string;
    }>
  > => {
    const requestId = generateClientId('req');
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }
    const response = await fetch('/api/user/resend-welcome-card', {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!response.ok) {
      throw await parseErrorResponse(response, '/user/resend-welcome-card', requestId);
    }
    return (await response.json()) as ApiEnvelope<{
      sent: boolean;
      mode: 'resend' | 'skipped';
      maskedEmail: string;
      memberNumber: number;
      referralCode: string;
      messageId?: string;
    }>;
  },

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

  restoreSession: () =>
    request<AuthSession>('/auth/session', {
      method: 'GET',
      skipAuth: true,
    }),

  createSession: (input?: {
    name?: string;
    email?: string;
    role?: UserRole;
    institution?: string;
    locale?: AppLocale;
  }) =>
    request<AuthSession>('/auth/session', {
      method: 'POST',
      body: { ...(input ?? {}), locale: input?.locale ?? currentApiLocale },
      skipAuth: true,
    }),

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

  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<UserProfile>('/users/me/avatar', { method: 'POST', formData });
  },

  removeAvatar: () => request<UserProfile>('/users/me/avatar', { method: 'DELETE' }),

  getKuduVideos: () =>
    request<KuduVideoCatalogResponse>('/kudu/videos', { skipAuth: true }),

  uploadKuduVideo: (stateId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<{ item: KuduVideoAssetItem; catalog: KuduVideoCatalogResponse }>(
      `/kudu/videos/${encodeURIComponent(stateId)}`,
      { method: 'POST', formData },
    );
  },

  deleteKuduVideo: (stateId: string) =>
    request<{ stateId: string; deleted: boolean; catalog: KuduVideoCatalogResponse }>(
      `/kudu/videos/${encodeURIComponent(stateId)}`,
      { method: 'DELETE' },
    ),

  updateOnboarding: (patch: OnboardingUpdatePayload) =>
    request<UserProfile>('/users/me/onboarding', { method: 'PATCH', body: patch }),

  exportUserData: () => request<Record<string, unknown>>('/users/me/export'),

  deleteAccount: (password: string) =>
    request<AccountDeletionResponse>('/users/me', {
      method: 'DELETE',
      body: { password },
    }),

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

  uploadDocumentFile: async (input: {
    file: File;
    preloadedBuffer?: ArrayBuffer;
    workspaceId?: string;
    discipline?: string;
    title?: string;
    simulateError?: boolean;
    signal?: AbortSignal;
    onProgress?: (info: UploadProgressInfo) => void;
  }): Promise<ApiEnvelope<LibraryDocument>> => {
    input.onProgress?.({ phase: 'reading', percent: 4 });

    let rawBuffer: ArrayBuffer;
    if (input.preloadedBuffer && input.preloadedBuffer.byteLength > 0) {
      rawBuffer = input.preloadedBuffer;
    } else {
      try {
        rawBuffer = await input.file.arrayBuffer();
      } catch {
        throw new KudulaApiError({
          type: 'https://kudula.ao/problems/file_read_locked',
          title: 'Ficheiro bloqueado ou indisponível no computador',
          status: 0,
          detail: `O navegador não conseguiu ler os bytes de "${input.file.name}". Se o ficheiro estiver aberto no Excel/PowerPoint ou guardado apenas na nuvem (OneDrive/Google Drive), feche-o ou guarde uma cópia local e tente novamente.`,
          instance: '/api/v1/documents/uploads/init',
          code: 'FILE_READ_LOCKED',
          requestId: generateClientId('read'),
        });
      }
    }

    const bytes = new Uint8Array(rawBuffer);
    if (bytes.byteLength === 0) {
      throw new KudulaApiError({
        type: 'https://kudula.ao/problems/empty_file',
        title: 'Ficheiro vazio',
        status: 400,
        detail: `O ficheiro "${input.file.name}" tem 0 bytes e não pode ser importado.`,
        instance: '/api/v1/documents/uploads/init',
        code: 'EMPTY_FILE',
        requestId: generateClientId('read'),
      });
    }

    const chunkSize = CLIENT_UPLOAD_CHUNK_BYTES;
    const totalChunks = Math.max(1, Math.ceil(bytes.byteLength / chunkSize));

    // Step 1: Initialize resumable chunked JSON upload session (immune to multipart proxy limits)
    const initRes = await request<{
      uploadId: string;
      chunkSizeBytes: number;
      totalChunks: number;
      expiresInMs: number;
    }>('/documents/uploads/init', {
      method: 'POST',
      body: {
        workspaceId: input.workspaceId,
        originalFilename: input.file.name,
        mimeType: input.file.type || 'application/octet-stream',
        totalBytes: bytes.byteLength,
        totalChunks,
        discipline: input.discipline,
        title: input.title,
        simulateError: input.simulateError,
      },
      idempotent: true,
      retries: 2,
      signal: input.signal,
    });

    const uploadId = initRes.data.uploadId;
    input.onProgress?.({ phase: 'uploading', percent: 8, uploadedChunks: 0, totalChunks });

    // Step 2: Stream chunks in parallel (3x concurrency) with per-chunk automatic retry
    let completedChunks = 0;
    let nextChunkIdx = 0;

    const uploadWorker = async (): Promise<void> => {
      while (true) {
        const idx = nextChunkIdx++;
        if (idx >= totalChunks) return;
        const start = idx * chunkSize;
        const end = Math.min(bytes.byteLength, start + chunkSize);
        const slice = bytes.subarray(start, end);
        const dataBase64 = uint8ArrayToBase64(slice);

        await request(`/documents/uploads/${encodeURIComponent(uploadId)}/chunk`, {
          method: 'POST',
          body: {
            chunkIndex: idx,
            dataBase64,
          },
          retries: 3,
          signal: input.signal,
        });

        completedChunks += 1;
        const pct = 8 + Math.round((completedChunks / totalChunks) * 78);
        input.onProgress?.({
          phase: 'uploading',
          percent: Math.min(86, pct),
          uploadedChunks: completedChunks,
          totalChunks,
        });
      }
    };

    try {
      const workerCount = Math.min(CLIENT_UPLOAD_CONCURRENCY, totalChunks);
      await Promise.all(Array.from({ length: workerCount }, () => uploadWorker()));

      // Step 3: Assemble on server, validate magic bytes, extract content, and persist
      input.onProgress?.({
        phase: 'extracting',
        percent: 90,
        uploadedChunks: totalChunks,
        totalChunks,
      });

      const finalRes = await request<LibraryDocument>(
        `/documents/uploads/${encodeURIComponent(uploadId)}/complete`,
        {
          method: 'POST',
          body: {},
          signal: input.signal,
        },
      );

      input.onProgress?.({
        phase: 'extracting',
        percent: 100,
        uploadedChunks: totalChunks,
        totalChunks,
      });

      return finalRes;
    } catch (err) {
      // Best-effort cleanup of incomplete upload session on failure/abort
      void request(`/documents/uploads/${encodeURIComponent(uploadId)}`, {
        method: 'DELETE',
      }).catch(() => {
        // Ignore cleanup failure
      });
      throw err;
    }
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
      extractedText?: string;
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
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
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
      pedagogicalMode?: TutorPedagogicalMode;
      oneOffSocratic?: boolean;
      socraticIntent?: SocraticIntent;
    },
  ) =>
    request<TutorAskResponse>(`/studio/${encodeURIComponent(workspaceId)}/tutor/ask`, {
      method: 'POST',
      body: input,
    }),

  askTutorKuduStream: (
    workspaceId: string,
    input: {
      message: string;
      activeDocumentId?: string | null;
      focusedChunkId?: string | null;
      actionKind?: TutorActionKind;
      pedagogicalMode?: TutorPedagogicalMode;
      oneOffSocratic?: boolean;
      socraticIntent?: SocraticIntent;
    },
    handlers: {
      onStatus?: (stage: string, detail?: string) => void;
      onDelta?: (text: string) => void;
    },
    signal?: AbortSignal,
  ) =>
    postSseStream<TutorAskResponse>(
      `/studio/${encodeURIComponent(workspaceId)}/tutor/ask-stream`,
      input,
      handlers,
      signal,
    ),

  updateTutorMode: (workspaceId: string, mode: TutorPedagogicalMode) =>
    request<StudioSession>(`/studio/${encodeURIComponent(workspaceId)}/tutor/mode`, {
      method: 'PATCH',
      body: { mode },
    }),

  completeSocraticSession: (
    workspaceId: string,
    input?: { studentConclusion?: string; switchToNormal?: boolean },
  ) =>
    request<CompleteSocraticSessionResponse>(
      `/studio/${encodeURIComponent(workspaceId)}/tutor/socratic/complete`,
      {
        method: 'POST',
        body: input ?? {},
      },
    ),

  updateStudioMessage: (workspaceId: string, messageId: string, content: string) =>
    request<StudioSession>(
      `/studio/${encodeURIComponent(workspaceId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        body: { content },
      },
    ),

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

  generateExamMode: (workspaceId: string, input: ExamModeGenerateRequest) =>
    request<ExamModeGeneratedMaterial>(
      `/studio/${encodeURIComponent(workspaceId)}/exam-mode/generate`,
      {
        method: 'POST',
        body: {
          ...input,
          locale: input.locale ?? currentApiLocale,
        },
      },
    ),

  generateLayeredSummaryStream: (
    workspaceId: string,
    documentId: string | null | undefined,
    handlers: {
      onStatus?: (stage: string, detail?: string) => void;
    },
    signal?: AbortSignal,
  ) =>
    postSseStream<StudioSession>(
      `/studio/${encodeURIComponent(workspaceId)}/summary/generate-stream`,
      documentId ? { documentId } : {},
      handlers,
      signal,
    ),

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
    input: {
      text: string;
      voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
      voiceProfileId?: ListenVoiceProfileId;
    },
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

  // --- Kudu Voice (V0, V1, V2, V3 Learning Voice + V4–V5 Foundation) ---
  getKuduVoiceCapabilities: () => request<KuduVoiceCapabilities>('/voice/capabilities'),

  getLearningVoiceContexts: (workspaceId: string) =>
    request<LearningVoiceAvailableContextsResponse>(
      `/studio/${encodeURIComponent(workspaceId)}/voice/learning-contexts`,
    ),

  listKuduVoiceSessions: (workspaceId: string) =>
    request<{ sessions: KuduVoiceSessionRecord[]; usage: KuduVoiceUsageSummary }>(
      `/studio/${encodeURIComponent(workspaceId)}/voice/sessions`,
    ),

  createKuduVoiceTicket: (
    workspaceId: string,
    input?: {
      mode?: KuduVoiceMode;
      voiceName?: KuduVoiceName;
      activeDocumentId?: string | null;
      activeTab?: string;
      learningVoice?: LearningVoiceContextInput;
    },
  ) =>
    request<KuduVoiceTicketResponse>(`/studio/${encodeURIComponent(workspaceId)}/voice/ticket`, {
      method: 'POST',
      body: input ?? {},
    }),

  recordLearningVoiceEvent: (
    workspaceId: string,
    voiceSessionId: string,
    input: {
      event:
        | 'hint_requested'
        | 'direct_explanation_requested'
        | 'retry_requested'
        | 'socratic_toggled'
        | 'next_question'
        | 'activity_completed';
      socraticEnabled?: boolean;
    },
  ) =>
    request<{ voiceSession: KuduVoiceSessionRecord }>(
      `/studio/${encodeURIComponent(workspaceId)}/voice/${encodeURIComponent(voiceSessionId)}/event`,
      {
        method: 'POST',
        body: input,
      },
    ),

  completeKuduVoiceSession: (
    workspaceId: string,
    voiceSessionId: string,
    input: {
      durationSeconds?: number;
      status?: 'completed' | 'fallback_text' | 'error';
      syncToChat?: boolean;
      transcript?: KuduVoiceTranscriptTurn[];
      visualAids?: KuduVoiceVisualAid[];
      citations?: StudioCitation[];
    },
  ) =>
    request<KuduVoiceCompleteResponse>(
      `/studio/${encodeURIComponent(workspaceId)}/voice/${encodeURIComponent(voiceSessionId)}/complete`,
      {
        method: 'POST',
        body: input,
      },
    ),

  saveKuduVoiceArtifact: (
    workspaceId: string,
    voiceSessionId: string,
    input?: { title?: string },
  ) =>
    request<KuduVoiceArtifactResponse>(
      `/studio/${encodeURIComponent(workspaceId)}/voice/${encodeURIComponent(voiceSessionId)}/artifact`,
      {
        method: 'POST',
        body: input ?? {},
      },
    ),

  // --- Career Hub Architectural Foundation (Prepared F1/F2 -> Full Launch F7) ---
  getCareerOverview: () => request<CareerHubOverview>('/career/overview'),

  updateCareerProfile: (patch: CareerProfileUpdatePayload) =>
    request<CareerHubOverview>('/career/profile', {
      method: 'PATCH',
      body: patch,
    }),

  // --- Kudula User Intelligence (KUI — KUDULA-STR-005: Phases 0, 1 & 2) ---
  getKuiProfile: () => request<KuiOverviewResponse>('/kui/profile'),

  updateKuiPreferences: (patch: {
    preferredFormats?: KuiLearningFormatPreference[];
    preferredDepth?: KuiPreferredDepth;
    preferredPace?: KuiPreferredPace;
    motivationFocus?: string;
    origin?: 'onboarding' | 'settings';
  }) =>
    request<KuiOverviewResponse>('/kui/preferences', {
      method: 'PATCH',
      body: patch,
    }),

  submitKuiAssessment: (input: { kind: KuiAssessmentKind; answers: Record<string, number> }) =>
    request<KuiOverviewResponse>('/kui/assessments', {
      method: 'POST',
      body: input,
    }),

  recordKuiEvent: (input: {
    eventType: KuiBehavioralEventType;
    module: KuiModuleName;
    activityId?: string;
    contextId?: string;
    sessionId?: string;
    properties?: Record<string, string | number | boolean>;
  }) =>
    request<{ recorded: boolean; eventId: string | null }>('/kui/events', {
      method: 'POST',
      body: input,
    }),

  updateKuiConsent: (patch: {
    behavioralPersonalization?: boolean;
    exploratoryAssessmentsConsent?: boolean;
  }) =>
    request<KuiOverviewResponse>('/kui/consent', {
      method: 'PATCH',
      body: patch,
    }),

  reviewKuiInference: (inferenceId: string, decision: 'accepted' | 'dismissed') =>
    request<KuiOverviewResponse>(`/kui/inferences/${encodeURIComponent(inferenceId)}`, {
      method: 'PATCH',
      body: { decision },
    }),

  clearKuiBehavioralData: () =>
    request<{
      removedEvents: number;
      removedInferences: number;
      overview: KuiOverviewResponse;
    }>('/kui/behavioral-data', {
      method: 'DELETE',
    }),

  getWaitlistRecent: () => request<WaitlistSummaryResponse>('/waitlist/recent'),

  joinWaitlist: (input: {
    profile: WaitlistProfileId;
    name: string;
    email: string;
    phone: string;
  }) =>
    request<{
      entry: WaitlistEntry;
      recentEntries: WaitlistEntry[];
      nextQueueNumber: number;
    }>('/waitlist', {
      method: 'POST',
      body: input,
    }),

  // --- Sprint S9: SCR-24 Courses / AI Course Builder ---
  listCourses: (workspaceId?: string) => {
    const query = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
    return request<CourseSummary[]>(`/courses${query}`);
  },

  getCourse: (courseId: string) =>
    request<CourseDetail>(`/courses/${encodeURIComponent(courseId)}`),

  suggestCourseObjectives: (input: SuggestCourseObjectivesRequest) =>
    request<SuggestCourseObjectivesResponse>('/courses/suggest-objectives', {
      method: 'POST',
      body: input,
    }),

  generateCourse: (input: GenerateCourseRequest) =>
    request<GenerateCourseResponse>('/courses/generate', {
      method: 'POST',
      body: input,
    }),

  createCourse: (payload: SaveCoursePayload) =>
    request<CourseDetail>('/courses', {
      method: 'POST',
      body: payload,
    }),

  updateCourse: (courseId: string, payload: SaveCoursePayload) =>
    request<CourseDetail>(`/courses/${encodeURIComponent(courseId)}`, {
      method: 'PUT',
      body: payload,
    }),

  approveCourse: (courseId: string, payload?: SaveCoursePayload) =>
    request<CourseDetail>(`/courses/${encodeURIComponent(courseId)}/approve`, {
      method: 'POST',
      body: payload ?? {},
    }),

  deleteCourse: (courseId: string) =>
    request<{ deletedId: string }>(`/courses/${encodeURIComponent(courseId)}`, {
      method: 'DELETE',
    }),

  // --- Sprint S10: Active Learning Engine (SCR-35, SCR-36, SCR-37, Lesson Progress, Telemetry) ---
  listExercises: (filters?: {
    workspaceId?: string;
    courseId?: string;
    moduleId?: string;
    lessonId?: string;
    exerciseType?: LearningExerciseType;
  }) => {
    const params = new URLSearchParams();
    if (filters?.workspaceId) params.set('workspaceId', filters.workspaceId);
    if (filters?.courseId) params.set('courseId', filters.courseId);
    if (filters?.moduleId) params.set('moduleId', filters.moduleId);
    if (filters?.lessonId) params.set('lessonId', filters.lessonId);
    if (filters?.exerciseType) params.set('exerciseType', filters.exerciseType);
    const qs = params.toString();
    return request<LearningExerciseClientView[]>(`/exercises${qs ? `?${qs}` : ''}`);
  },

  getExercise: (exerciseId: string) =>
    request<LearningExerciseClientView>(`/exercises/${encodeURIComponent(exerciseId)}`),

  deleteExercise: (exerciseId: string) =>
    request<{ deletedId: string; lessonProgress: LessonProgressRecord | null }>(
      `/exercises/${encodeURIComponent(exerciseId)}`,
      { method: 'DELETE' },
    ),

  generateFlashcards: (input: GenerateFlashcardsRequest) =>
    request<LearningExerciseClientView>('/exercises/flashcards/generate', {
      method: 'POST',
      body: input,
    }),

  generateQuiz: (input: GenerateQuizRequest) =>
    request<LearningExerciseClientView>('/exercises/quiz/generate', {
      method: 'POST',
      body: input,
    }),

  startExerciseAttempt: (exerciseId: string) =>
    request<LearningExerciseAttemptRecord>(
      `/exercises/${encodeURIComponent(exerciseId)}/attempts`,
      { method: 'POST', body: {} },
    ),

  submitQuizAnswer: (exerciseId: string, input: SubmitQuizAnswerRequest) =>
    request<SubmitQuizAnswerResponse>(
      `/exercises/${encodeURIComponent(exerciseId)}/quiz/answer`,
      { method: 'POST', body: input },
    ),

  completeQuizAttempt: (exerciseId: string, input: CompleteQuizAttemptRequest) =>
    request<CompleteQuizAttemptResponse>(
      `/exercises/${encodeURIComponent(exerciseId)}/quiz/complete`,
      { method: 'POST', body: input },
    ),

  recordFlashcardReview: (exerciseId: string, input: RecordFlashcardReviewRequest) =>
    request<RecordFlashcardReviewResponse>(
      `/exercises/${encodeURIComponent(exerciseId)}/flashcards/review`,
      { method: 'POST', body: input },
    ),

  completeFlashcardSession: (exerciseId: string, input: CompleteFlashcardSessionRequest) =>
    request<CompleteFlashcardSessionResponse>(
      `/exercises/${encodeURIComponent(exerciseId)}/flashcards/complete`,
      { method: 'POST', body: input },
    ),

  getLessonProgress: (lessonId: string) =>
    request<LessonProgressRecord>(`/lessons/${encodeURIComponent(lessonId)}/progress`),

  getCourseProgress: (courseId: string) =>
    request<CourseProgressOverviewResponse>(`/courses/${encodeURIComponent(courseId)}/progress`),

  recordLearningTelemetry: (input: RecordLearningTelemetryRequest) =>
    request<LearningTelemetryEventRecord>('/telemetry/learning', {
      method: 'POST',
      body: input,
    }),

  listLearningTelemetry: (filters?: { exerciseId?: string; lessonId?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters?.exerciseId) params.set('exerciseId', filters.exerciseId);
    if (filters?.lessonId) params.set('lessonId', filters.lessonId);
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return request<LearningTelemetryEventRecord[]>(`/telemetry/learning${qs ? `?${qs}` : ''}`);
  },

  // --- Bloco 2: Monetização Local & Multicaixa Express ---
  getBillingStatus: () => request<BillingStatusSnapshot>('/billing/status'),

  submitPaymentProof: async (input: {
    planId: PaidMonetizationPlanId;
    referenceCode: string;
    payerPhone?: string;
    file: File;
  }): Promise<ApiEnvelope<{ proof: PaymentProofRecord; billing: BillingStatusSnapshot }>> => {
    const formData = new FormData();
    formData.append('planId', input.planId);
    formData.append('referenceCode', input.referenceCode);
    if (input.payerPhone && input.payerPhone.trim()) {
      formData.append('payerPhone', input.payerPhone.trim());
    }
    formData.append('file', input.file, input.file.name);

    const response = await fetch('/api/v1/billing/payment-proofs', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'KudulaSPA',
        'X-Kudula-Locale': currentApiLocale,
      },
      body: formData,
    });

    const json = await response.json().catch(() => null);
    if (!response.ok) {
      throw new KudulaApiError(
        (json as ProblemDetails) ?? {
          type: 'https://kudula.ao/problems/proof_upload_failed',
          title: 'Falha ao enviar comprovativo',
          status: response.status,
          detail: 'Não foi possível submeter o comprovativo Multicaixa Express. Tente novamente.',
          instance: '/api/v1/billing/payment-proofs',
          code: 'PROOF_UPLOAD_FAILED',
          requestId: generateClientId('prf'),
        },
      );
    }
    return json as ApiEnvelope<{ proof: PaymentProofRecord; billing: BillingStatusSnapshot }>;
  },

  getPaymentProofFileUrl: (proofId: string) =>
    `/api/v1/billing/payment-proofs/${encodeURIComponent(proofId)}/file`,

  listAdminPaymentProofs: (status?: PaymentProofStatus | 'all') => {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return request<AdminPaymentProofRecord[]>(`/admin/payment-proofs${qs}`);
  },

  approveAdminPaymentProof: (proofId: string) =>
    request<AdminPaymentProofRecord>(
      `/admin/payment-proofs/${encodeURIComponent(proofId)}/approve`,
      { method: 'POST', body: {} },
    ),

  rejectAdminPaymentProof: (proofId: string, reason?: string) =>
    request<AdminPaymentProofRecord>(
      `/admin/payment-proofs/${encodeURIComponent(proofId)}/reject`,
      { method: 'POST', body: reason ? { reason } : {} },
    ),

  // --- Admin Console (/admin) ---
  getAdminOverview: (scopeOrIncludeTest: AdminAccountScope | boolean = 'real') => {
    const scope: AdminAccountScope =
      typeof scopeOrIncludeTest === 'boolean'
        ? scopeOrIncludeTest
          ? 'all'
          : 'real'
        : scopeOrIncludeTest;
    return request<AdminOverviewMetrics>(
      `/admin/overview?scope=${encodeURIComponent(scope)}&includeTest=${scope !== 'real' ? 'true' : 'false'}`,
    );
  },

  listAdminUsers: (params?: {
    search?: string;
    role?: string;
    includeTest?: boolean;
    scope?: AdminAccountScope;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.role && params.role !== 'all') qs.set('role', params.role);
    const scope: AdminAccountScope =
      params?.scope ?? (params?.includeTest ? 'all' : 'real');
    qs.set('scope', scope);
    if (scope !== 'real') qs.set('includeTest', 'true');
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.offset) qs.set('offset', String(params.offset));
    const queryStr = qs.toString();
    return request<AdminUsersListResponse>(`/admin/users${queryStr ? `?${queryStr}` : ''}`);
  },

  updateAdminUserRole: (userId: string, role: UserRole) =>
    request<AdminUserRecord>(`/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: { role },
    }),

  grantAdminUserSubscription: (userId: string, input: AdminManageSubscriptionInput) =>
    request<AdminUserRecord>(`/admin/users/${encodeURIComponent(userId)}/subscription`, {
      method: 'POST',
      body: input,
    }),

  getAdminTelemetry: (scopeOrIncludeTest: AdminAccountScope | boolean = 'real') => {
    const scope: AdminAccountScope =
      typeof scopeOrIncludeTest === 'boolean'
        ? scopeOrIncludeTest
          ? 'all'
          : 'real'
        : scopeOrIncludeTest;
    return request<AdminTelemetryOverview>(
      `/admin/telemetry?scope=${encodeURIComponent(scope)}&includeTest=${scope !== 'real' ? 'true' : 'false'}`,
    );
  },

  listAdminOrganizations: (scope: AdminAccountScope = 'real') =>
    request<AdminOrganizationsListResponse>(
      `/admin/organizations?scope=${encodeURIComponent(scope)}`,
    ),

  createAdminOrganization: (input: CreateAdminOrganizationInput) =>
    request<CreateAdminOrganizationResponse>('/admin/organizations', {
      method: 'POST',
      body: input,
    }),

  updateAdminOrganization: (orgId: string, input: UpdateAdminOrganizationInput) =>
    request<AdminOrganizationRecord>(`/admin/organizations/${encodeURIComponent(orgId)}`, {
      method: 'PATCH',
      body: input,
    }),

  getAdminOrganizationStructure: (orgId: string) =>
    request<AdminOrgStructureResponse>(
      `/admin/organizations/${encodeURIComponent(orgId)}/structure`,
    ),

  addOrPromoteAdminOrgMember: (orgId: string, input: AdminOrgMemberOverrideInput) =>
    request<AdminOrgStructureResponse>(
      `/admin/organizations/${encodeURIComponent(orgId)}/members`,
      {
        method: 'POST',
        body: input,
      },
    ),

  toggleAdminOrgMemberStatus: (orgId: string, membershipId: string, isActive: boolean) =>
    request<AdminOrgStructureResponse>(
      `/admin/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(membershipId)}`,
      {
        method: 'PATCH',
        body: { isActive },
      },
    ),

  listGlobalAdminVouchers: () =>
    request<AdminGlobalVouchersResponse>('/admin/vouchers'),

  deactivateGlobalAdminVoucher: (voucherId: string) =>
    request<AdminGlobalVoucherRecord>(
      `/admin/vouchers/${encodeURIComponent(voucherId)}/deactivate`,
      {
        method: 'PATCH',
      },
    ),

  getAdminB2bHealth: (scope: AdminAccountScope = 'real') =>
    request<AdminB2bHealthResponse>(`/admin/b2b-health?scope=${encodeURIComponent(scope)}`),

  downloadAdminTelemetryCsv: async (
    scopeOrIncludeTest: AdminAccountScope | boolean = 'real',
  ): Promise<void> => {
    const scope: AdminAccountScope =
      typeof scopeOrIncludeTest === 'boolean'
        ? scopeOrIncludeTest
          ? 'all'
          : 'real'
        : scopeOrIncludeTest;
    const requestId = generateClientId('csv');
    const headers: Record<string, string> = {
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
      'X-Requested-With': 'KudulaSPA',
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }

    const endpoint = `/api/v1/admin/telemetry/export.csv?scope=${encodeURIComponent(scope)}&includeTest=${scope !== 'real' ? 'true' : 'false'}`;
    const response = await fetch(endpoint, {
      method: 'GET',
      credentials: 'include',
      headers,
    });

    if (!response.ok) {
      throw await parseErrorResponse(response, endpoint, requestId);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.download = `kudula-relatorio-academico-${dateStamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // --- Painel Institucional / Corporativo (/institucional — Fase 1) ---
  getInstitutionalContext: (organizationId?: string) => {
    const qs = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
    return request<InstitutionalContextResponse>(`/institutional/context${qs}`);
  },

  getInstitutionalExecutive: (orgId: string) =>
    request<InstitutionalExecutiveOverview>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/executive`,
    ),

  getInstitutionalDepartment: (orgId: string, deptId: string, missionId?: string) => {
    const qs = missionId ? `?missionId=${encodeURIComponent(missionId)}` : '';
    return request<DepartmentDetailResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/departments/${encodeURIComponent(deptId)}${qs}`,
    );
  },

  getInstitutionalAlerts: (orgId: string, departmentId?: string) => {
    const qs = departmentId ? `?departmentId=${encodeURIComponent(departmentId)}` : '';
    return request<InstitutionalAlertsResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/alerts${qs}`,
    );
  },

  listInstitutionalOfficialDocuments: (orgId: string, departmentId?: string) => {
    const qs = departmentId ? `?departmentId=${encodeURIComponent(departmentId)}` : '';
    return request<OfficialDocumentOption[]>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/official-documents${qs}`,
    );
  },

  listInstitutionalAssignableMembers: (orgId: string, deptId: string) =>
    request<InstitutionalAssignableMemberOption[]>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/departments/${encodeURIComponent(deptId)}/assignable-members`,
    ),

  createInstitutionalMission: (orgId: string, deptId: string, input: CreateMissionInput) =>
    request<CreateMissionResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/departments/${encodeURIComponent(deptId)}/missions`,
      {
        method: 'POST',
        body: input,
      },
    ),

  getInstitutionalMemberMissions: (orgId: string) =>
    request<MemberMissionsResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/my-missions`,
    ),

  // --- Painel Institucional / Corporativo (/institucional — Fase 2) ---
  getInstitutionalTeam: (orgId: string) =>
    request<InstitutionalTeamManagementResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/team`,
    ),

  createInstitutionalDepartment: (orgId: string, input: CreateDepartmentInput) =>
    request<CreateDepartmentResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/departments`,
      {
        method: 'POST',
        body: input,
      },
    ),

  addInstitutionalMember: (orgId: string, input: AddOrganizationMemberInput) =>
    request<AddOrganizationMemberResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/members`,
      {
        method: 'POST',
        body: input,
      },
    ),

  updateInstitutionalMemberStatus: (orgId: string, membershipId: string, isActive: boolean) =>
    request<UpdateMemberStatusResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(membershipId)}/status`,
      {
        method: 'PATCH',
        body: { isActive },
      },
    ),

  getInstitutionalLibrary: (orgId: string, departmentId?: string) => {
    const qs = departmentId ? `?departmentId=${encodeURIComponent(departmentId)}` : '';
    return request<InstitutionalLibraryResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/library${qs}`,
    );
  },

  uploadInstitutionalManual: async (
    orgId: string,
    input: UploadOfficialManualInput,
  ): Promise<ApiEnvelope<UploadOfficialManualResponse>> => {
    if (!input.file) {
      return request<UploadOfficialManualResponse>(
        `/institutional/organizations/${encodeURIComponent(orgId)}/library`,
        {
          method: 'POST',
          body: {
            title: input.title,
            departmentId: input.departmentId,
            versionLabel: input.versionLabel,
            summaryText: input.summaryText,
          },
        },
      );
    }

    const requestId = generateClientId('req');
    const formData = new FormData();
    formData.append('title', input.title);
    formData.append('departmentId', input.departmentId);
    formData.append('versionLabel', input.versionLabel);
    if (input.summaryText) formData.append('summaryText', input.summaryText);
    formData.append('file', input.file, input.file.name);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
      'X-Requested-With': 'KudulaSPA',
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }

    const endpoint = `/api/v1/institutional/organizations/${encodeURIComponent(orgId)}/library`;
    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });
    if (!response.ok) {
      throw await parseErrorResponse(response, endpoint, requestId);
    }
    return (await response.json()) as ApiEnvelope<UploadOfficialManualResponse>;
  },

  archiveInstitutionalManual: async (
    orgId: string,
    docId: string,
    input?: ArchiveOfficialManualInput,
  ): Promise<ApiEnvelope<ArchiveOfficialManualResponse>> => {
    if (!input?.replacementFile) {
      return request<ArchiveOfficialManualResponse>(
        `/institutional/organizations/${encodeURIComponent(orgId)}/library/${encodeURIComponent(docId)}/archive`,
        {
          method: 'PATCH',
          body: {
            replacementTitle: input?.replacementTitle,
            replacementVersionLabel: input?.replacementVersionLabel,
          },
        },
      );
    }

    const requestId = generateClientId('req');
    const formData = new FormData();
    if (input.replacementTitle) formData.append('replacementTitle', input.replacementTitle);
    if (input.replacementVersionLabel) {
      formData.append('replacementVersionLabel', input.replacementVersionLabel);
    }
    formData.append('file', input.replacementFile, input.replacementFile.name);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
      'X-Requested-With': 'KudulaSPA',
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }

    const endpoint = `/api/v1/institutional/organizations/${encodeURIComponent(orgId)}/library/${encodeURIComponent(docId)}/archive`;
    const response = await fetch(endpoint, {
      method: 'PATCH',
      credentials: 'include',
      headers,
      body: formData,
    });
    if (!response.ok) {
      throw await parseErrorResponse(response, endpoint, requestId);
    }
    return (await response.json()) as ApiEnvelope<ArchiveOfficialManualResponse>;
  },

  // --- Painel Institucional / Corporativo (/institucional — Fase 3) ---
  getInstitutionalHeatmap: (
    orgId: string,
    params?: {
      departmentId?: string;
      missionId?: string;
      period?: HeatmapPeriodFilter;
    },
  ) => {
    const query = new URLSearchParams();
    if (params?.departmentId) query.set('departmentId', params.departmentId);
    if (params?.missionId) query.set('missionId', params.missionId);
    if (params?.period) query.set('period', params.period);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<InstitutionalHeatmapResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/heatmap${qs}`,
    );
  },

  // --- Módulo Universitário / B2B2C (Códigos de Turma, Vouchers/CSV & Auditoria de TCC) ---
  updateDepartmentJoinCode: (
    orgId: string,
    deptId: string,
    input: UpdateDepartmentJoinCodeInput,
  ) =>
    request<UpdateDepartmentJoinCodeResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/departments/${encodeURIComponent(deptId)}/join-code`,
      {
        method: 'PATCH',
        body: input,
      },
    ),

  joinClassByCode: (code: string) =>
    request<JoinClassByCodeResponse>('/institutional/join-by-code', {
      method: 'POST',
      body: { code },
    }),

  listInstitutionalVouchers: (orgId: string) =>
    request<InstitutionalVouchersListResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/vouchers`,
    ),

  createInstitutionalVouchers: (orgId: string, input: CreateVouchersInput) =>
    request<CreateVouchersResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/vouchers`,
      {
        method: 'POST',
        body: input,
      },
    ),

  bulkActivateCsvLicenses: (orgId: string, input: BulkCsvActivateInput) =>
    request<BulkCsvActivateResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/licenses/bulk-csv`,
      {
        method: 'POST',
        body: input,
      },
    ),

  redeemInstitutionalVoucher: (code: string) =>
    request<RedeemVoucherResponse>('/institutional/vouchers/redeem', {
      method: 'POST',
      body: { code },
    }),

  listThesisAudits: (orgId: string) =>
    request<ThesisAuditsListResponse>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/thesis-audits`,
    ),

  submitThesisAudit: async (
    orgId: string,
    input: SubmitThesisAuditInput,
  ): Promise<ApiEnvelope<ThesisAuditRecord>> => {
    const hasFiles = Boolean(input.thesisFile) || Boolean(input.referenceFiles?.length);
    if (!hasFiles) {
      return request<ThesisAuditRecord>(
        `/institutional/organizations/${encodeURIComponent(orgId)}/thesis-audits`,
        {
          method: 'POST',
          body: {
            title: input.title,
            departmentId: input.departmentId,
            thesisExcerpt: input.thesisExcerpt,
          },
        },
      );
    }

    const requestId = generateClientId('req');
    const formData = new FormData();
    formData.append('title', input.title);
    if (input.departmentId) formData.append('departmentId', input.departmentId);
    if (input.thesisExcerpt) formData.append('thesisExcerpt', input.thesisExcerpt);
    if (input.thesisFile) {
      formData.append('thesisFile', input.thesisFile, input.thesisFile.name);
    }
    for (const refFile of input.referenceFiles ?? []) {
      formData.append('referenceFiles', refFile, refFile.name);
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-ID': requestId,
      'X-Kudula-Locale': currentApiLocale,
      'Accept-Language': currentApiLocale,
      'X-Requested-With': 'KudulaSPA',
    };
    if (inMemoryBearerToken) {
      headers.Authorization = `Bearer ${inMemoryBearerToken}`;
    }

    const endpoint = `/api/v1/institutional/organizations/${encodeURIComponent(orgId)}/thesis-audits`;
    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });
    if (!response.ok) {
      throw await parseErrorResponse(response, endpoint, requestId);
    }
    return (await response.json()) as ApiEnvelope<ThesisAuditRecord>;
  },

  submitPreDefenseAnswers: (
    orgId: string,
    auditId: string,
    input: SubmitPreDefenseAnswersInput,
  ) =>
    request<ThesisAuditRecord>(
      `/institutional/organizations/${encodeURIComponent(orgId)}/thesis-audits/${encodeURIComponent(auditId)}/pre-defense`,
      {
        method: 'POST',
        body: input,
      },
    ),

  triggerSampleError: () => request<never>('/diagnostics/error-sample'),
};
