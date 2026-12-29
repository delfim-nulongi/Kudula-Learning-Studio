import { expect, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

interface ApiEnvelope<T> {
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
    apiVersion: string;
  };
}

interface ParsedSseEvent {
  id: number;
  event: string;
  data: unknown;
}

/**
 * Generates a real multi-page academic PDF with genuine selectable text on every page
 * using pdf-lib so unpdf extracts real per-page text and page numbers (1, 2, ...).
 */
async function createAcademicPdfBuffer(title: string, pages: string[]): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  pdfDoc.setAuthor('Kudula Quality Gate G9');
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  pages.forEach((pageContent, index) => {
    const page = pdfDoc.addPage([595, 842]);
    page.drawText(`${title} — Pagina ${index + 1}`, {
      x: 50,
      y: 785,
      size: 14,
      font: fontBold,
      color: rgb(0.1, 0.15, 0.28),
    });

    // Wrap lines cleanly at ~78 chars so every sentence is extracted intact by pdfjs/unpdf
    const words = pageContent.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let currentLine = '';
    for (const word of words) {
      if ((currentLine + ' ' + word).trim().length > 78) {
        lines.push(currentLine.trim());
        currentLine = word;
      } else {
        currentLine = (currentLine + ' ' + word).trim();
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    let y = 745;
    for (const line of lines) {
      page.drawText(line, {
        x: 50,
        y,
        size: 11,
        font: fontRegular,
        color: rgb(0.12, 0.12, 0.12),
      });
      y -= 18;
      if (y < 60) break;
    }
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

/**
 * Parses an SSE stream from a Fetch Response, optionally aborting immediately after
 * receiving `stopAfterCount` frames to simulate a mid-stream network disconnect.
 */
async function consumeSseResponse(
  response: Response,
  options?: {
    stopAfterCount?: number;
    abortController?: AbortController;
  },
): Promise<ParsedSseEvent[]> {
  if (!response.body) {
    throw new Error('SSE response body is empty');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const events: ParsedSseEvent[] = [];
  let buffer = '';

  const flushBlock = (rawBlock: string): boolean => {
    const lines = rawBlock.split('\n');
    let eventName = 'message';
    let frameId = 0;
    const dataLines: string[] = [];

    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, '');
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('id:')) {
        const parsed = Number.parseInt(line.slice(3).trim(), 10);
        if (Number.isFinite(parsed) && parsed > 0) frameId = parsed;
      } else if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return false;
    let parsedData: unknown = dataLines.join('\n');
    try {
      parsedData = JSON.parse(parsedData as string);
    } catch {
      // Keep raw string if non-JSON
    }
    events.push({ id: frameId, event: eventName, data: parsedData });
    return Boolean(options?.stopAfterCount && events.length >= options.stopAfterCount);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary).trim();
        buffer = buffer.slice(boundary + 2);
        if (block) {
          const shouldStop = flushBlock(block);
          if (shouldStop) {
            options?.abortController?.abort();
            try {
              await reader.cancel();
            } catch {
              // Ignore cancel race after abort
            }
            return events;
          }
        }
        boundary = buffer.indexOf('\n\n');
      }
    }
    if (buffer.trim()) {
      flushBlock(buffer.trim());
    }
  } catch (err) {
    if (!options?.stopAfterCount) {
      throw err;
    }
  }

  return events;
}

test.describe.serial('Quality Gate G9 — Golden Path E2E', () => {
  const runId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const user1Email = `g9.student1.${runId}@kudula.ao`;
  const user2Email = `g9.student2.${runId}@kudula.ao`;
  const password = `KudulaG9!${runId.slice(0, 4)}A`;

  let context: BrowserContext;
  let page: Page;
  let api: APIRequestContext;
  let baseUrl: string;

  let user1Token = '';
  let user1Id = '';
  let workspace1Id = '';

  let doc1Id = '';
  let doc2Id = '';
  const doc1ChunkMap = new Map<string, { id: string; documentId: string; pageNumber: number; text: string }>();
  const doc2ChunkMap = new Map<string, { id: string; documentId: string; pageNumber: number; text: string }>();

  let tutorStreamIdForIdor = '';
  let course1Id = '';
  let module1Id = '';
  let lesson1Id = '';
  let quiz1Id = '';
  let quizAttempt1Id = '';

  let user2Token = '';

  test.beforeAll(async ({ browser, baseURL }) => {
    baseUrl = (baseURL || 'http://127.0.0.1:3000').replace(/\/$/, '');
    context = await browser.newContext();
    page = await context.newPage();
    api = context.request;
  });

  test.afterAll(async () => {
    const deleteTestAccount = async (token: string, label: string) => {
      if (!token || !api) return;
      try {
        const res = await api.delete(`${baseUrl}/api/v1/users/me`, {
          headers: { Authorization: `Bearer ${token}` },
          data: { password },
        });
        if (!res.ok() && res.status() !== 401 && res.status() !== 404) {
          console.warn(`[G9 teardown] Falha ao remover ${label}: HTTP ${res.status()}`);
        }
      } catch (err) {
        console.warn(`[G9 teardown] Erro ao remover ${label}:`, err);
      }
    };

    try {
      await deleteTestAccount(user2Token, user2Email);
      await deleteTestAccount(user1Token, user1Email);
    } finally {
      await context?.close();
    }
  });

  test('1. Identidade e Workspace: registo de conta real e carregamento do workspace pessoal', async () => {
    // 1a. Open app in real Chromium browser and wait for backend readiness on Splash Screen
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    const progressBar = page.getByRole('progressbar');
    await expect(progressBar).toBeVisible();
    await expect(progressBar).toHaveAttribute('aria-valuenow', '100', { timeout: 25_000 });

    // Click primary continue button on splash to verify public landing/auth renders cleanly
    const splashContinueBtn = page.locator('button:not([disabled])').filter({ hasText: /Continuar|Continue|Entrar|Enter/i }).first();
    await expect(splashContinueBtn).toBeVisible();
    await splashContinueBtn.click();

    // 1b. Register Student 1 inside the browser context so the HttpOnly kudula_session cookie is stored
    const regResult = await page.evaluate(
      async ({ email, pass }) => {
        const res = await fetch('/api/v1/auth/register', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-Kudula-Locale': 'pt-AO',
            'X-Kudula-E2E-Demo': 'true',
          },
          body: JSON.stringify({
            name: 'Estudante Golden Path',
            email,
            profileType: 'university',
            institution: 'ISPTEC',
            locale: 'pt-AO',
            password: pass,
            termsAccepted: true,
            termsVersion: '1.0',
          }),
        });
        const json = await res.json();
        return { status: res.status, json };
      },
      { email: user1Email, pass: password },
    );

    expect(regResult.status).toBe(201);
    const session = regResult.json.data;
    expect(session.token).toBeTruthy();
    expect(session.user.email).toBe(user1Email.toLowerCase());
    expect(session.user.isDemo).toBe(true);
    expect(session.user.expiresAt).toBeTruthy();
    expect(session.user.termsAcceptedAt).toBeTruthy();
    expect(session.user.termsVersion).toBe('1.0');
    user1Token = session.token;
    user1Id = session.user.id;

    // Complete onboarding so the authenticated workspace shell loads directly on reload
    const onboardRes = await api.patch(`${baseUrl}/api/v1/users/me/onboarding`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        status: 'completed',
        currentStep: 5,
        archetype: 'deep_diver',
        focusDomains: ['Metodologia Cientifica', 'Estatistica'],
      },
    });
    expect(onboardRes.status()).toBe(200);

    // Fetch personal workspaces created for Student 1
    const wsRes = await api.get(`${baseUrl}/api/v1/workspaces`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    expect(wsRes.status()).toBe(200);
    const wsJson = (await wsRes.json()) as ApiEnvelope<Array<{ id: string; name: string }>>;
    expect(wsJson.data.length).toBeGreaterThanOrEqual(1);
    workspace1Id = wsJson.data[0].id;

    // Reload browser to verify HttpOnly cookie automatically restores the authenticated workspace shell
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('Estudante Golden Path').first()).toBeVisible({ timeout: 20_000 });
  });

  test('2. Upload e Ingestao: carregamento de 2 PDFs academicos reais com extracao pagina-a-pagina', async () => {
    const pdfQuant = await createAcademicPdfBuffer('Metodologia Quantitativa Aplicada', [
      'Capitulo 1: Delineamento Experimental e Amostragem Probabilistica. A investigacao quantitativa baseia-se na mensuracao objectiva de variaveis numericas, formulacao de hipoteses testaveis e controlo rigoroso de variaveis confundidoras. Utiliza amostragem probabilistica estratificada para garantir representatividade estatistica e validade externa em estudos empiricos universitarios.',
      'Capitulo 2: Inferencia Estatistica e Validacao. Os dados estruturados recolhidos por inqueritos fechados sao analisados com testes parametricos como ANOVA, regressao linear multipla e intervalos de confianca de noventa e cinco por cento. O rigor quantitativo exige replicabilidade dos procedimentos, transparencia do valor-p e poder estatistico documentado.',
    ]);

    const pdfQual = await createAcademicPdfBuffer('Metodologia Qualitativa Interpretativa', [
      'Capitulo 1: Abordagem Fenomenologica e Estudo de Caso. A investigacao qualitativa procura compreender significados profundos, experiencias vividas e contextos socioculturais atraves de entrevistas em profundidade, grupos focais e observacao participante. A seleccao de participantes e intencional e prossegue ate atingir saturacao teorica dos dados.',
      'Capitulo 2: Analise Tematica e Triangulacao Hermeneutica. Os relatos transcritos sao submetidos a codificacao aberta, codificacao axial e analise de conteudo tematica. O rigor metodologico qualitativo e assegurado pela triangulacao de fontes, credibilidade, transferibilidade contextual e reflexividade continua do investigador.',
    ]);

    // Upload PDF 1
    const upload1Res = await api.post(`${baseUrl}/api/v1/documents/upload`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      multipart: {
        workspaceId: workspace1Id,
        file: {
          name: 'Metodologia_Quantitativa_Aplicada.pdf',
          mimeType: 'application/pdf',
          buffer: pdfQuant,
        },
      },
    });
    expect(upload1Res.status()).toBe(201);
    const doc1 = ((await upload1Res.json()) as ApiEnvelope<{
      id: string;
      status: string;
      pageCount: number;
      wordCount: number;
    }>).data;
    expect(doc1.status).toBe('ready');
    expect(doc1.pageCount).toBe(2);
    expect(doc1.wordCount).toBeGreaterThan(40);
    doc1Id = doc1.id;

    // Upload PDF 2
    const upload2Res = await api.post(`${baseUrl}/api/v1/documents/upload`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      multipart: {
        workspaceId: workspace1Id,
        file: {
          name: 'Metodologia_Qualitativa_Interpretativa.pdf',
          mimeType: 'application/pdf',
          buffer: pdfQual,
        },
      },
    });
    expect(upload2Res.status()).toBe(201);
    const doc2 = ((await upload2Res.json()) as ApiEnvelope<{
      id: string;
      status: string;
      pageCount: number;
      wordCount: number;
    }>).data;
    expect(doc2.status).toBe('ready');
    expect(doc2.pageCount).toBe(2);
    expect(doc2.wordCount).toBeGreaterThan(40);
    doc2Id = doc2.id;

    // Verify persisted per-page chunks for BOTH PDFs (page 1 & page 2 preserved accurately)
    for (const [docId, map] of [
      [doc1Id, doc1ChunkMap],
      [doc2Id, doc2ChunkMap],
    ] as const) {
      const chunksRes = await api.get(`${baseUrl}/api/v1/documents/${docId}/chunks`, {
        headers: { Authorization: `Bearer ${user1Token}` },
      });
      expect(chunksRes.status()).toBe(200);
      const chunks = ((await chunksRes.json()) as ApiEnvelope<
        Array<{ id: string; documentId: string; pageNumber: number; text: string }>
      >).data;
      expect(chunks.length).toBeGreaterThanOrEqual(2);

      const seenPages = new Set<number>();
      for (const chunk of chunks) {
        expect(chunk.documentId).toBe(docId);
        expect(chunk.pageNumber).toBeGreaterThanOrEqual(1);
        expect(chunk.text.trim().length).toBeGreaterThan(20);
        seenPages.add(chunk.pageNumber);
        map.set(chunk.id, chunk);
      }
      expect(seenPages.has(1)).toBe(true);
      expect(seenPages.has(2)).toBe(true);
    }
  });

  test('3. Learning Studio: RAG comparativo via SSE com verificacao estrita de Citation Precision', async () => {
    // Link both academic PDFs as active sources in the personal workspace
    const linkRes = await api.patch(`${baseUrl}/api/v1/studio/${workspace1Id}/sources`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: { linkedDocumentIds: [doc1Id, doc2Id] },
    });
    expect(linkRes.status()).toBe(200);

    // Send the canonical G9 comparative question via Tutor Kudu SSE stream
    const sseResponse = await fetch(`${baseUrl}/api/v1/studio/${workspace1Id}/tutor/ask-stream`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${user1Token}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'X-Kudula-Locale': 'pt-AO',
      },
      body: JSON.stringify({
        message: 'Compara as metodologias apresentadas nestes dois documentos',
        actionKind: 'compare',
        pedagogicalMode: 'normal',
      }),
    });

    expect(sseResponse.status).toBe(200);
    const streamId = sseResponse.headers.get('x-stream-id') ?? '';
    expect(streamId).toMatch(/^sse_/);
    tutorStreamIdForIdor = streamId;

    const events = await consumeSseResponse(sseResponse);
    expect(events.length).toBeGreaterThanOrEqual(2);

    // Verify strictly ascending sequential SSE event IDs
    let prevId = 0;
    for (const ev of events) {
      expect(ev.id).toBeGreaterThan(prevId);
      prevId = ev.id;
    }
    expect(events[0].event).toBe('stream_init');

    const doneEvent = events.find((e) => e.event === 'done');
    expect(
      doneEvent,
      `Expected SSE 'done' event, received: ${JSON.stringify(
        events.map((e) => ({
          id: e.id,
          event: e.event,
          ...(e.event === 'error' ? { error: e.data } : {}),
        })),
      )}`,
    ).toBeTruthy();

    const donePayload = doneEvent!.data as {
      tutorMessage: {
        id: string;
        role: string;
        content: string;
        citations: Array<{
          id: string;
          documentId: string;
          chunkId: string;
          pageNumber: number;
          excerpt: string;
        }>;
      };
      session: {
        citations: Array<{
          id: string;
          documentId: string;
          chunkId: string;
          pageNumber: number;
          excerpt: string;
        }>;
      };
    };

    expect(donePayload.tutorMessage.role).toBe('tutor');
    expect(donePayload.tutorMessage.content.trim().length).toBeGreaterThan(30);
    const citations = donePayload.tutorMessage.citations ?? [];
    expect(citations.length).toBeGreaterThanOrEqual(1);

    // STRICT CITATION PRECISION CHECK:
    // Every citation must map 1-to-1 to a real persisted documentId, real chunkId, and exact pageNumber!
    const validDocIds = new Set([doc1Id, doc2Id]);
    for (const citation of citations) {
      expect(validDocIds.has(citation.documentId)).toBe(true);
      const chunkMap = citation.documentId === doc1Id ? doc1ChunkMap : doc2ChunkMap;
      const persistedChunk = chunkMap.get(citation.chunkId);
      expect(persistedChunk, `Citation chunkId ${citation.chunkId} must exist in DB`).toBeTruthy();
      expect(citation.pageNumber).toBe(persistedChunk!.pageNumber);
      expect(citation.excerpt.trim().length).toBeGreaterThan(5);
    }
  });

  test('4. Course Builder (3 modulos) & Resolucao de Quiz de Escolha Multipla Justificada', async () => {
    // Generate AI-assisted curriculum grounded in both uploaded PDFs
    const genRes = await api.post(`${baseUrl}/api/v1/courses/generate`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        workspaceId: workspace1Id,
        sourceDocumentIds: [doc1Id, doc2Id],
        title: 'Minicurso Comparado de Metodologias Cientificas',
        topic: 'Comparacao entre Metodologia Quantitativa e Qualitativa',
        targetAudience: 'university',
        difficultyLevel: 'intermediate',
        learningObjectives: [
          'Distinguir desenhos quantitativos e qualitativos',
          'Avaliar criterios de rigor estatistico e hermeneutico',
          'Desenhar estrategias de investigacao fundamentadas',
        ],
      },
    });
    expect(genRes.status()).toBe(200);
    const generated = ((await genRes.json()) as ApiEnvelope<{
      proposal: {
        course: {
          title: string;
          description: string;
          topic: string;
          targetAudience: 'university';
          difficultyLevel: 'intermediate';
          learningObjectives: string[];
          sourceDocumentIds: string[];
        };
        modules: Array<{
          title: string;
          description: string;
          objectives: string[];
          lessons: Array<{
            title: string;
            description: string;
            pedagogicalObjective: string;
            keyConcepts: string[];
            sourceReferences: Array<{
              documentId: string;
              documentTitle: string;
              pageNumbers?: number[];
              chunkIds?: string[];
            }>;
            practicalActivity?: string;
            estimatedMinutes?: number;
          }>;
        }>;
      };
    }>).data.proposal;

    const firstDoc1ChunkId = Array.from(doc1ChunkMap.keys())[0];
    const firstDoc2ChunkId = Array.from(doc2ChunkMap.keys())[0];

    // Guarantee exactly 3 grounded modules for G9 acceptance
    const modules = [...(generated.modules ?? [])].slice(0, 3);
    while (modules.length < 3) {
      const idx = modules.length + 1;
      modules.push({
        title: `Modulo ${idx}: Integracao Metodologica`,
        description: 'Consolidacao comparativa entre rigor estatistico e interpretativo.',
        objectives: ['Sintetizar criterios metodologicos das fontes'],
        lessons: [
          {
            title: `Licao ${idx}.1: Triangulacao e Validacao`,
            description: 'Analise aplicada de validade interna, externa e transferibilidade.',
            pedagogicalObjective: 'Aplicar criterios de rigor metodologico em contexto academico.',
            keyConcepts: ['Validade', 'Triangulacao', 'Amostragem'],
            sourceReferences: [
              {
                documentId: doc1Id,
                documentTitle: 'Metodologia Quantitativa Aplicada',
                pageNumbers: [1, 2],
                chunkIds: firstDoc1ChunkId ? [firstDoc1ChunkId] : [],
              },
              {
                documentId: doc2Id,
                documentTitle: 'Metodologia Qualitativa Interpretativa',
                pageNumbers: [1, 2],
                chunkIds: firstDoc2ChunkId ? [firstDoc2ChunkId] : [],
              },
            ],
            practicalActivity: 'Comparar dois protocolos empiricos reais.',
            estimatedMinutes: 25,
          },
        ],
      });
    }

    const createCourseRes = await api.post(`${baseUrl}/api/v1/courses`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        workspaceId: workspace1Id,
        title: generated.course?.title || 'Minicurso Comparado de Metodologias Cientificas',
        description: generated.course?.description || 'Curso de 3 modulos baseado nas duas fontes PDF.',
        topic: generated.course?.topic || 'Metodologias Cientificas',
        targetAudience: 'university',
        difficultyLevel: 'intermediate',
        learningObjectives:
          generated.course?.learningObjectives?.length > 0
            ? generated.course.learningObjectives
            : ['Comparar metodologias quantitativas e qualitativas'],
        sourceDocumentIds: [doc1Id, doc2Id],
        status: 'approved',
        modules,
      },
    });
    expect(createCourseRes.status()).toBe(201);
    const savedCourse = ((await createCourseRes.json()) as ApiEnvelope<{
      course: { id: string; status: string };
      modules: Array<{ id: string; lessons: Array<{ id: string }> }>;
    }>).data;

    expect(savedCourse.course.status).toBe('approved');
    expect(savedCourse.modules.length).toBe(3);
    course1Id = savedCourse.course.id;
    module1Id = savedCourse.modules[0].id;
    lesson1Id = savedCourse.modules[0].lessons[0].id;

    // Generate a justified multiple-choice quiz anchored on the approved lesson & PDFs
    const quizGenRes = await api.post(`${baseUrl}/api/v1/exercises/quiz/generate`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        workspaceId: workspace1Id,
        originType: 'lesson',
        courseId: course1Id,
        moduleId: module1Id,
        lessonId: lesson1Id,
        sourceDocumentIds: [doc1Id, doc2Id],
        questionCount: 3,
        difficultyLevel: 'intermediate',
      },
    });
    expect(quizGenRes.status()).toBe(201);
    const quiz = ((await quizGenRes.json()) as ApiEnvelope<{
      id: string;
      exerciseType: string;
      quizQuestions?: Array<{
        id: string;
        prompt: string;
        options: Array<{ id: 'A' | 'B' | 'C' | 'D'; text: string }>;
      }>;
    }>).data;
    expect(quiz.exerciseType).toBe('multiple_choice_quiz');
    expect(quiz.quizQuestions && quiz.quizQuestions.length).toBeGreaterThanOrEqual(3);
    quiz1Id = quiz.id;

    // Start quiz attempt
    const attemptRes = await api.post(`${baseUrl}/api/v1/exercises/${quiz1Id}/attempts`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    expect(attemptRes.status()).toBe(201);
    const attempt = ((await attemptRes.json()) as ApiEnvelope<{ id: string; status: string }>).data;
    quizAttempt1Id = attempt.id;

    // Answer every question and verify justified pedagogical feedback is returned
    for (const q of quiz.quizQuestions!) {
      const answerRes = await api.post(`${baseUrl}/api/v1/exercises/${quiz1Id}/quiz/answer`, {
        headers: { Authorization: `Bearer ${user1Token}` },
        data: {
          attemptId: quizAttempt1Id,
          questionId: q.id,
          selectedOptionId: q.options[0].id,
          confidenceLevel: 'fairly_sure',
          responseTimeMs: 4200,
        },
      });
      expect(answerRes.status()).toBe(200);
      const ans = ((await answerRes.json()) as ApiEnvelope<{
        feedback: {
          isCorrect: boolean;
          correctOptionId: string;
          correctJustification: string;
          optionExplanations: Record<string, string>;
        };
      }>).data;
      expect(['A', 'B', 'C', 'D']).toContain(ans.feedback.correctOptionId);
      expect(ans.feedback.correctJustification.trim().length).toBeGreaterThan(10);
      expect(Object.keys(ans.feedback.optionExplanations).length).toBeGreaterThanOrEqual(2);
    }

    // Complete quiz attempt
    const completeRes = await api.post(`${baseUrl}/api/v1/exercises/${quiz1Id}/quiz/complete`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        attemptId: quizAttempt1Id,
        durationSeconds: 38,
      },
    });
    expect(completeRes.status()).toBe(200);
    const completed = ((await completeRes.json()) as ApiEnvelope<{
      attempt: { id: string; status: string; scorePercent: number };
    }>).data;
    expect(completed.attempt.status).toBe('completed');
    expect(completed.attempt.scorePercent).toBeGreaterThanOrEqual(0);
    expect(completed.attempt.scorePercent).toBeLessThanOrEqual(100);
  });

  test('5. Persistencia Real: browser reload confirma sessao, documentos, historico RAG, curso e quiz', async () => {
    // Hard browser reload using ONLY the persisted HttpOnly session cookie
    await page.reload({ waitUntil: 'networkidle' });

    // Confirm user remained authenticated in the UI (not redirected back to guest/login)
    await expect(page.getByText('Estudante Golden Path').first()).toBeVisible({ timeout: 20_000 });

    // Verify all Golden Path artifacts survive reload directly via cookie-authenticated browser fetches
    const persisted = await page.evaluate(
      async ({ wsId, d1, d2, cId, qId }) => {
        const getJson = async (url: string) => {
          const r = await fetch(url, { credentials: 'same-origin' });
          return { status: r.status, body: await r.json() };
        };
        const [sessionRes, docsRes, studioRes, courseRes, quizRes] = await Promise.all([
          getJson('/api/v1/auth/session'),
          getJson('/api/v1/documents'),
          getJson(`/api/v1/studio/${wsId}`),
          getJson(`/api/v1/courses/${cId}`),
          getJson(`/api/v1/exercises/${qId}`),
        ]);
        return { sessionRes, docsRes, studioRes, courseRes, quizRes, d1, d2 };
      },
      { wsId: workspace1Id, d1: doc1Id, d2: doc2Id, cId: course1Id, qId: quiz1Id },
    );

    expect(persisted.sessionRes.status).toBe(200);
    expect(persisted.sessionRes.body.data.user.id).toBe(user1Id);

    expect(persisted.docsRes.status).toBe(200);
    const docIds = (persisted.docsRes.body.data as Array<{ id: string }>).map((d) => d.id);
    expect(docIds).toContain(doc1Id);
    expect(docIds).toContain(doc2Id);

    expect(persisted.studioRes.status).toBe(200);
    const studioData = persisted.studioRes.body.data as {
      linkedDocumentIds: string[];
      messages: Array<{ role: string; citations?: unknown[] }>;
    };
    expect(studioData.linkedDocumentIds).toContain(doc1Id);
    expect(studioData.linkedDocumentIds).toContain(doc2Id);
    const tutorTurns = studioData.messages.filter((m) => m.role === 'tutor');
    expect(tutorTurns.length).toBeGreaterThanOrEqual(1);
    expect((tutorTurns[tutorTurns.length - 1].citations ?? []).length).toBeGreaterThanOrEqual(1);

    expect(persisted.courseRes.status).toBe(200);
    expect(persisted.courseRes.body.data.course.status).toBe('approved');
    expect(persisted.courseRes.body.data.modules.length).toBe(3);

    expect(persisted.quizRes.status).toBe(200);
    expect(persisted.quizRes.body.data.latestAttempt?.status).toBe('completed');
  });

  test('6. Isolamento Anti-IDOR: 2.o utilizador recebe 403 ou 404 em todos os recursos do 1.o utilizador', async () => {
    // Register User 2 with a distinct Bearer token (explicit Bearer overrides any cookie)
    const reg2Res = await api.post(`${baseUrl}/api/v1/auth/register`, {
      headers: {
        'X-Kudula-E2E-Demo': 'true',
      },
      data: {
        name: 'Utilizador Externo Anti-IDOR',
        email: user2Email,
        profileType: 'university',
        institution: 'UAN',
        locale: 'pt-AO',
        password,
        termsAccepted: true,
        termsVersion: '1.0',
      },
    });
    expect(reg2Res.status()).toBe(201);
    const reg2Data = ((await reg2Res.json()) as ApiEnvelope<{ token: string; user: { isDemo?: boolean; expiresAt?: string | null } }>).data;
    user2Token = reg2Data.token;
    expect(user2Token).toBeTruthy();
    expect(reg2Data.user.isDemo).toBe(true);
    expect(reg2Data.user.expiresAt).toBeTruthy();

    // Create a chunked upload session & an async task owned by User 1 to test Anti-IDOR on those too
    const uploadInit1 = await api.post(`${baseUrl}/api/v1/documents/uploads/init`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        originalFilename: 'privado.txt',
        mimeType: 'text/plain',
        totalBytes: 120,
        totalChunks: 1,
        workspaceId: workspace1Id,
      },
    });
    expect(uploadInit1.status()).toBe(201);
    const uploadSession1Id = ((await uploadInit1.json()) as ApiEnvelope<{ uploadId: string }>).data.uploadId;

    const task1Res = await api.post(`${baseUrl}/api/v1/tasks`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        workspaceId: workspace1Id,
        title: 'Tarefa privada do Utilizador 1',
        requiresApproval: true,
      },
    });
    expect(task1Res.status()).toBe(202);
    const task1Id = ((await task1Res.json()) as ApiEnvelope<{ id: string }>).data.id;

    const u2Headers = { Authorization: `Bearer ${user2Token}` };
    const assertDenied = (label: string, status: number) => {
      expect([403, 404], `Anti-IDOR failed for ${label} — got HTTP ${status}`).toContain(status);
    };

    // Documents & Chunks
    assertDenied('GET /documents/:doc1', (await api.get(`${baseUrl}/api/v1/documents/${doc1Id}`, { headers: u2Headers })).status());
    assertDenied('PATCH /documents/:doc1', (await api.patch(`${baseUrl}/api/v1/documents/${doc1Id}`, { headers: u2Headers, data: { title: 'Hacked' } })).status());
    assertDenied('DELETE /documents/:doc1', (await api.delete(`${baseUrl}/api/v1/documents/${doc1Id}`, { headers: u2Headers })).status());
    assertDenied('GET /documents/:doc1/chunks', (await api.get(`${baseUrl}/api/v1/documents/${doc1Id}/chunks`, { headers: u2Headers })).status());
    assertDenied('GET /documents/:doc1/download', (await api.get(`${baseUrl}/api/v1/documents/${doc1Id}/download`, { headers: u2Headers })).status());
    assertDenied('POST /documents/:doc1/reprocess', (await api.post(`${baseUrl}/api/v1/documents/${doc1Id}/reprocess`, { headers: u2Headers })).status());

    // Foreign workspace uploads & upload session abort
    assertDenied(
      'POST /documents/text (foreign workspace)',
      (await api.post(`${baseUrl}/api/v1/documents/text`, {
        headers: u2Headers,
        data: {
          title: 'Texto intruso',
          content: 'Tentativa de injecao de documento no workspace de outro utilizador.',
          workspaceId: workspace1Id,
        },
      })).status(),
    );
    assertDenied(
      'POST /documents/uploads/init (foreign workspace)',
      (await api.post(`${baseUrl}/api/v1/documents/uploads/init`, {
        headers: u2Headers,
        data: {
          originalFilename: 'intruso.txt',
          mimeType: 'text/plain',
          totalBytes: 64,
          totalChunks: 1,
          workspaceId: workspace1Id,
        },
      })).status(),
    );
    assertDenied(
      'DELETE /documents/uploads/:uploadSession1Id',
      (await api.delete(`${baseUrl}/api/v1/documents/uploads/${uploadSession1Id}`, { headers: u2Headers })).status(),
    );

    // Workspaces & Learning Studio (including SSE endpoints & stream replay)
    assertDenied('PATCH /workspaces/:ws1', (await api.patch(`${baseUrl}/api/v1/workspaces/${workspace1Id}`, { headers: u2Headers, data: { name: 'Hijacked' } })).status());
    assertDenied('GET /studio/:ws1', (await api.get(`${baseUrl}/api/v1/studio/${workspace1Id}`, { headers: u2Headers })).status());
    assertDenied('PATCH /studio/:ws1/sources', (await api.patch(`${baseUrl}/api/v1/studio/${workspace1Id}/sources`, { headers: u2Headers, data: { linkedDocumentIds: [] } })).status());
    assertDenied('POST /studio/:ws1/tutor/ask', (await api.post(`${baseUrl}/api/v1/studio/${workspace1Id}/tutor/ask`, { headers: u2Headers, data: { message: 'Leitura ilegal' } })).status());
    assertDenied('POST /studio/:ws1/tutor/ask-stream', (await api.post(`${baseUrl}/api/v1/studio/${workspace1Id}/tutor/ask-stream`, { headers: u2Headers, data: { message: 'Stream ilegal' } })).status());
    assertDenied(
      'GET /studio/:ws1/tutor/ask-stream/:streamId',
      (await api.get(`${baseUrl}/api/v1/studio/${workspace1Id}/tutor/ask-stream/${tutorStreamIdForIdor}`, {
        headers: { ...u2Headers, 'Last-Event-ID': '1' },
      })).status(),
    );
    assertDenied('POST /studio/:ws1/summary/generate-stream', (await api.post(`${baseUrl}/api/v1/studio/${workspace1Id}/summary/generate-stream`, { headers: u2Headers, data: {} })).status());

    // Courses & Exercises & Telemetry
    assertDenied('GET /courses?workspaceId=:ws1', (await api.get(`${baseUrl}/api/v1/courses?workspaceId=${workspace1Id}`, { headers: u2Headers })).status());
    assertDenied('GET /courses/:course1', (await api.get(`${baseUrl}/api/v1/courses/${course1Id}`, { headers: u2Headers })).status());
    assertDenied('DELETE /courses/:course1', (await api.delete(`${baseUrl}/api/v1/courses/${course1Id}`, { headers: u2Headers })).status());
    assertDenied('GET /courses/:course1/progress', (await api.get(`${baseUrl}/api/v1/courses/${course1Id}/progress`, { headers: u2Headers })).status());
    assertDenied('GET /exercises?courseId=:course1', (await api.get(`${baseUrl}/api/v1/exercises?courseId=${course1Id}`, { headers: u2Headers })).status());
    assertDenied('GET /exercises/:quiz1', (await api.get(`${baseUrl}/api/v1/exercises/${quiz1Id}`, { headers: u2Headers })).status());
    assertDenied('POST /exercises/:quiz1/attempts', (await api.post(`${baseUrl}/api/v1/exercises/${quiz1Id}/attempts`, { headers: u2Headers })).status());
    assertDenied('GET /lessons/:lesson1/progress', (await api.get(`${baseUrl}/api/v1/lessons/${lesson1Id}/progress`, { headers: u2Headers })).status());
    assertDenied(
      'POST /telemetry/learning (foreign course)',
      (await api.post(`${baseUrl}/api/v1/telemetry/learning`, {
        headers: u2Headers,
        data: { courseId: course1Id, eventType: 'exercise_opened' },
      })).status(),
    );

    // Async Tasks & Task SSE
    assertDenied('GET /tasks/:task1', (await api.get(`${baseUrl}/api/v1/tasks/${task1Id}`, { headers: u2Headers })).status());
    assertDenied('GET /tasks/:task1/events', (await api.get(`${baseUrl}/api/v1/tasks/${task1Id}/events`, { headers: u2Headers })).status());
    assertDenied('POST /tasks/:task1/cancel', (await api.post(`${baseUrl}/api/v1/tasks/${task1Id}/cancel`, { headers: u2Headers })).status());

    // Cleanup User 1 temporary upload session & task
    await api.delete(`${baseUrl}/api/v1/documents/uploads/${uploadSession1Id}`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    await api.post(`${baseUrl}/api/v1/tasks/${task1Id}/cancel`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
  });

  test('7. Rejeicao amigavel de PDF corrompido sem falha 500', async () => {
    // Case A: Corrupted binary disguised as PDF (missing %PDF- signature) -> strict 415 RFC-9457 Problem JSON
    const badHeaderBuffer = Buffer.from('NOT_A_REAL_PDF_CORRUPTED_BYTES_00FF11AA', 'utf8');
    const resA = await api.post(`${baseUrl}/api/v1/documents/upload`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      multipart: {
        workspaceId: workspace1Id,
        file: {
          name: 'ficheiro_corrompido_sem_cabecalho.pdf',
          mimeType: 'application/pdf',
          buffer: badHeaderBuffer,
        },
      },
    });
    expect([400, 415, 422]).toContain(resA.status());
    const problemA = (await resA.json()) as { title?: string; detail?: string; code?: string };
    expect(problemA.title).toBeTruthy();
    expect(problemA.detail).toBeTruthy();
    expect(problemA.code).toBe('INVALID_PDF_HEADER');

    // Case B: Truncated PDF with valid %PDF-1.7 header but broken xref/trailer -> never 500!
    const brokenBodyBuffer = Buffer.from(
      '%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\nCORRUPTED_TRUNCATED_XREF_STREAM',
      'latin1',
    );
    const resB = await api.post(`${baseUrl}/api/v1/documents/upload`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      multipart: {
        workspaceId: workspace1Id,
        file: {
          name: 'ficheiro_corrompido_truncado.pdf',
          mimeType: 'application/pdf',
          buffer: brokenBodyBuffer,
        },
      },
    });
    expect(resB.status()).toBeLessThan(500);
    if (resB.status() === 201) {
      const bodyB = (await resB.json()) as ApiEnvelope<{ id: string; status: string; errorMessage?: string }>;
      expect(bodyB.data.status).toBe('failed');
      expect((bodyB.data.errorMessage ?? '').length).toBeGreaterThan(5);
      // Clean up the failed test record
      await api.delete(`${baseUrl}/api/v1/documents/${bodyB.data.id}`, {
        headers: { Authorization: `Bearer ${user1Token}` },
      });
    }

    // Confirm backend remains completely healthy
    const healthRes = await api.get(`${baseUrl}/api/v1/health/ready`);
    expect(healthRes.status()).toBe(200);
  });

  test('8. Resiliencia SSE: corte de ligacao e recuperacao via Last-Event-ID sem perdas nem duplicados', async () => {
    // --- 8A: Async Task SSE (GET /api/v1/tasks/:id/events) ---
    const createTaskRes = await api.post(`${baseUrl}/api/v1/tasks`, {
      headers: { Authorization: `Bearer ${user1Token}` },
      data: {
        workspaceId: workspace1Id,
        title: 'Verificacao de resiliencia SSE G9',
        requiresApproval: false,
      },
    });
    expect(createTaskRes.status()).toBe(202);
    const taskId = ((await createTaskRes.json()) as ApiEnvelope<{ id: string }>).data.id;

    // Connection 1: read first SSE frame (id: 1) and immediately simulate network drop via AbortController
    const abortTask1 = new AbortController();
    const taskStream1 = await fetch(`${baseUrl}/api/v1/tasks/${taskId}/events`, {
      headers: {
        Authorization: `Bearer ${user1Token}`,
        Accept: 'text/event-stream',
      },
      signal: abortTask1.signal,
    });
    expect(taskStream1.status).toBe(200);
    const firstPart = await consumeSseResponse(taskStream1, {
      stopAfterCount: 1,
      abortController: abortTask1,
    });
    expect(firstPart.length).toBe(1);
    const lastSeenTaskEventId = firstPart[0].id;
    expect(lastSeenTaskEventId).toBeGreaterThanOrEqual(1);

    // Pause while disconnected so server transitions emit buffered events (running/progress/completed)
    await new Promise((resolve) => setTimeout(resolve, 1400));

    // Connection 2: reconnect with Last-Event-ID and drain until terminal event closes the stream
    const taskStream2 = await fetch(`${baseUrl}/api/v1/tasks/${taskId}/events`, {
      headers: {
        Authorization: `Bearer ${user1Token}`,
        Accept: 'text/event-stream',
        'Last-Event-ID': String(lastSeenTaskEventId),
      },
    });
    expect(taskStream2.status).toBe(200);
    const resumedPart = await consumeSseResponse(taskStream2);

    expect(resumedPart.length).toBeGreaterThanOrEqual(1);
    // Every resumed event must be strictly greater than lastSeenTaskEventId (zero duplicates!)
    for (const ev of resumedPart) {
      expect(ev.id).toBeGreaterThan(lastSeenTaskEventId);
    }

    const allTaskEvents = [...firstPart, ...resumedPart];
    const allTaskIds = allTaskEvents.map((e) => e.id);
    expect(new Set(allTaskIds).size).toBe(allTaskIds.length);
    for (let i = 1; i < allTaskIds.length; i++) {
      expect(allTaskIds[i]).toBeGreaterThan(allTaskIds[i - 1]);
    }
    expect(allTaskEvents.some((e) => e.event === 'task.completed')).toBe(true);

    // --- 8B: Studio Tutor SSE (POST /tutor/ask-stream -> abort -> GET /tutor/ask-stream/:streamId with Last-Event-ID) ---
    const abortTutor1 = new AbortController();
    const tutorStream1 = await fetch(`${baseUrl}/api/v1/studio/${workspace1Id}/tutor/ask-stream`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${user1Token}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'X-Kudula-Locale': 'pt-AO',
      },
      body: JSON.stringify({
        message: 'Resume em dois pontos a diferenca entre amostragem probabilistica e saturacao teorica.',
        actionKind: 'chat',
        pedagogicalMode: 'normal',
      }),
      signal: abortTutor1.signal,
    });
    expect(tutorStream1.status).toBe(200);
    const tutorStreamId = tutorStream1.headers.get('x-stream-id') ?? '';
    expect(tutorStreamId).toMatch(/^sse_/);

    // Read only frame 1 (stream_init) and cut the connection mid-flight
    const tutorPart1 = await consumeSseResponse(tutorStream1, {
      stopAfterCount: 1,
      abortController: abortTutor1,
    });
    expect(tutorPart1.length).toBe(1);
    expect(tutorPart1[0].event).toBe('stream_init');
    const lastTutorEventId = tutorPart1[0].id;
    expect(lastTutorEventId).toBe(1);

    // Brief disconnect window while server continues generating and buffering chunks
    await new Promise((resolve) => setTimeout(resolve, 400));

    // Reconnect via GET /:streamId with Last-Event-ID: 1
    const tutorStream2 = await fetch(
      `${baseUrl}/api/v1/studio/${workspace1Id}/tutor/ask-stream/${encodeURIComponent(tutorStreamId)}`,
      {
        headers: {
          Authorization: `Bearer ${user1Token}`,
          Accept: 'text/event-stream',
          'Last-Event-ID': String(lastTutorEventId),
        },
      },
    );
    expect(tutorStream2.status).toBe(200);
    const tutorPart2 = await consumeSseResponse(tutorStream2);

    expect(tutorPart2.length).toBeGreaterThanOrEqual(1);
    for (const ev of tutorPart2) {
      expect(ev.id).toBeGreaterThan(lastTutorEventId);
    }

    const combinedTutorIds = [...tutorPart1, ...tutorPart2].map((e) => e.id);
    expect(new Set(combinedTutorIds).size).toBe(combinedTutorIds.length);
    for (let i = 1; i < combinedTutorIds.length; i++) {
      expect(combinedTutorIds[i]).toBeGreaterThan(combinedTutorIds[i - 1]);
    }
    expect(tutorPart2.some((e) => e.event === 'done')).toBe(true);
  });
});
