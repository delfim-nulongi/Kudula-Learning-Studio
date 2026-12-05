import type { ExamModeGeneratedMaterial, ExamModeKind } from '@/src/types/contracts';

const STORAGE_KEY = 'kudula_exam_mode_materials_v1';
const MAX_STORED_DOCS = 15;

export type ExamModeDocCache = Partial<Record<ExamModeKind, ExamModeGeneratedMaterial>>;

interface StoredCachePayload {
  version: 1;
  byDocumentId: Record<
    string,
    {
      updatedAt: string;
      modes: ExamModeDocCache;
    }
  >;
}

function readRawStore(): StoredCachePayload {
  if (typeof window === 'undefined') {
    return { version: 1, byDocumentId: {} };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1, byDocumentId: {} };
    const parsed = JSON.parse(raw) as Partial<StoredCachePayload>;
    if (parsed && parsed.version === 1 && parsed.byDocumentId && typeof parsed.byDocumentId === 'object') {
      return { version: 1, byDocumentId: parsed.byDocumentId };
    }
  } catch {
    // Ignore malformed or restricted storage
  }
  return { version: 1, byDocumentId: {} };
}

function writeRawStore(payload: StoredCachePayload): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep only the most recently updated MAX_STORED_DOCS documents to stay lean
    const entries = Object.entries(payload.byDocumentId).sort((a, b) =>
      (b[1]?.updatedAt ?? '').localeCompare(a[1]?.updatedAt ?? ''),
    );
    const trimmed: StoredCachePayload = {
      version: 1,
      byDocumentId: Object.fromEntries(entries.slice(0, MAX_STORED_DOCS)),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors in private browsing
  }
}

export function loadExamMaterialsForDocument(documentId: string | null | undefined): ExamModeDocCache {
  if (!documentId) return {};
  const store = readRawStore();
  return store.byDocumentId[documentId]?.modes ?? {};
}

export function saveExamMaterialToLocalCache(material: ExamModeGeneratedMaterial): ExamModeDocCache {
  const store = readRawStore();
  const existing = store.byDocumentId[material.documentId]?.modes ?? {};
  const nextModes: ExamModeDocCache = {
    ...existing,
    [material.mode]: material,
  };
  store.byDocumentId[material.documentId] = {
    updatedAt: material.generatedAt || new Date().toISOString(),
    modes: nextModes,
  };
  writeRawStore(store);
  return nextModes;
}

export function formatExamMaterialPlainText(material: ExamModeGeneratedMaterial): string {
  const cleanBody = material.contentMarkdown
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();

  const headerLines = [
    'KUDULA LEARNING STUDIO — GUIA DE ESTUDO (MODO EXAME)',
    `${material.title}`,
    `Sebenta: ${material.documentTitle}`,
    ...(material.examDocumentTitle ? [`Enunciado: ${material.examDocumentTitle}`] : []),
    '------------------------------------------------------------',
    '',
    cleanBody,
  ];

  if (material.citations.length > 0) {
    headerLines.push(
      '',
      '------------------------------------------------------------',
      'REFERÊNCIAS CITADAS NA SEBENTA:',
      ...material.citations.map(
        (cit, idx) =>
          `[C${idx + 1}] ${cit.documentTitle} — ${cit.sectionHeading} (Pág. ${cit.pageNumber})`,
      ),
    );
  }

  return headerLines.join('\n');
}
