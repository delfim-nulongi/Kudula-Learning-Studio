import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  CloudUpload,
  FileText,
  Globe,
  Headphones,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Lock,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Video,
  X,
} from 'lucide-react';
import {
  getReadableApiError,
  kudulaApi,
  KudulaApiError,
  MAX_CLIENT_UPLOAD_BYTES,
  MAX_CLIENT_UPLOAD_MB,
} from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type { DocumentPipelineStage, LibraryDocument } from '@/src/types/contracts';

type ActiveSourceMode = 'document' | 'pasted';

interface QueuedFile {
  id: string;
  file: File;
  format: 'pdf' | 'txt' | 'unsupported';
  valid: boolean;
  note: string;
}

const DEFAULT_DISCIPLINES = [
  'Geral',
  'Economia',
  'Engenharia Informática',
  'Matemática & Estatística',
  'Direito',
  'Biologia & Saúde',
  'Gestão & Finanças',
];

const DEFAULT_PIPELINE: DocumentPipelineStage[] = [
  {
    step: 1,
    id: 'validate',
    title: 'Carregar e Validar',
    description: `Verificação de integridade, extensão PDF/TXT e limite de ${MAX_CLIENT_UPLOAD_MB} MB.`,
    status: 'pending',
    detail: 'A aguardar ficheiro',
  },
  {
    step: 2,
    id: 'extract',
    title: 'Extrair Conteúdo',
    description:
      'Leitura de camada textual PDF, OCR multimodal assistido para slides em imagem ou descodificação UTF-8 para TXT.',
    status: 'pending',
    detail: 'A aguardar',
  },
  {
    step: 3,
    id: 'structure',
    title: 'Compreender a Estrutura',
    description: 'Contagem de páginas, parágrafos e densidade lexical do documento.',
    status: 'pending',
    detail: 'A aguardar',
  },
  {
    step: 4,
    id: 'index',
    title: 'Indexar na Pesquisa',
    description: 'Indexação do texto extraído para pesquisa imediata na Biblioteca.',
    status: 'pending',
    detail: 'A aguardar',
  },
  {
    step: 5,
    id: 'prepare',
    title: 'Preparar Leitor',
    description: 'Geração de excerto e rastreamento de progresso de leitura.',
    status: 'pending',
    detail: 'A aguardar',
  },
  {
    step: 6,
    id: 'persist',
    title: 'Guardar na Biblioteca',
    description: 'Persistência privada na conta para recuperação em sessões futuras.',
    status: 'pending',
    detail: 'Smart Library',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function classifyFile(file: File): QueuedFile {
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
  const isTxt = lower.endsWith('.txt') || file.type === 'text/plain';
  const tooLarge = file.size > MAX_CLIENT_UPLOAD_BYTES;
  const isEmpty = file.size === 0;

  if (isEmpty) {
    return {
      id: `${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      format: isPdf ? 'pdf' : isTxt ? 'txt' : 'unsupported',
      valid: false,
      note: 'Ficheiro vazio (0 B)',
    };
  }
  if (tooLarge) {
    return {
      id: `${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      format: isPdf ? 'pdf' : isTxt ? 'txt' : 'unsupported',
      valid: false,
      note: `Excede ${MAX_CLIENT_UPLOAD_MB} MB`,
    };
  }
  if (isPdf) {
    return {
      id: `${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      format: 'pdf',
      valid: true,
      note: 'PDF verificado',
    };
  }
  if (isTxt) {
    return {
      id: `${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      format: 'txt',
      valid: true,
      note: 'TXT verificado',
    };
  }
  return {
    id: `${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    file,
    format: 'unsupported',
    valid: false,
    note: 'Apenas PDF ou TXT na F1',
  };
}

export function ImportSourceView() {
  const {
    user,
    activeWorkspace,
    navigate,
    upsertLocalDocument,
    openDocumentReader,
    pushToast,
  } = useApp();

  const disciplineOptions = useMemo(() => {
    const userDomains = user?.onboarding?.focusDomains ?? [];
    return Array.from(new Set([...userDomains, ...DEFAULT_DISCIPLINES]));
  }, [user?.onboarding?.focusDomains]);

  const [sourceMode, setSourceMode] = useState<ActiveSourceMode>('document');
  const [discipline, setDiscipline] = useState(
    () =>
      (user?.profileType === 'general_education'
        ? user?.onboarding?.focusDomains?.[0]
        : undefined) ?? 'Geral',
  );
  const [customDiscipline, setCustomDiscipline] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [simulateError, setSimulateError] = useState(false);
  const [showFormatHelp, setShowFormatHelp] = useState(false);

  // Pasted text state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const [lastProcessedDoc, setLastProcessedDoc] = useState<LibraryDocument | null>(null);
  const [batchResults, setBatchResults] = useState<LibraryDocument[]>([]);
  const [uploadErrors, setUploadErrors] = useState<Array<{ filename: string; detail: string }>>([]);
  const [reprocessingId, setReprocessingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedDiscipline = customDiscipline.trim() || discipline;

  const addFilesToQueue = (fileList: FileList | File[]) => {
    setUploadErrors([]);
    const incoming = Array.from(fileList).map(classifyFile);
    setQueuedFiles((prev) => [...prev, ...incoming]);
    const invalidCount = incoming.filter((f) => !f.valid).length;
    if (invalidCount > 0) {
      pushToast({
        tone: 'warning',
        title: 'Formato ou tamanho não suportado',
        description: `Apenas ficheiros PDF (.pdf) e Texto (.txt) não vazios até ${MAX_CLIENT_UPLOAD_MB} MB podem ser processados.`,
      });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFilesToQueue(e.dataTransfer.files);
    }
  };

  const removeQueued = (id: string) => {
    setQueuedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const validQueue = queuedFiles.filter((f) => f.valid);

  const handleProcessDocuments = async () => {
    if (sourceMode === 'pasted') {
      if (noteTitle.trim().length < 2 || noteContent.trim().length < 10) {
        pushToast({
          tone: 'warning',
          title: 'Preencha o título e o conteúdo',
          description: 'Indique um título (mín. 2 caracteres) e texto (mín. 10 caracteres).',
        });
        return;
      }
      setIsProcessing(true);
      setProcessingLabel(`A guardar apontamento "${noteTitle.trim()}"...`);
      try {
        const res = await kudulaApi.createTextDocument({
          workspaceId: activeWorkspace?.id,
          title: noteTitle.trim(),
          discipline: resolvedDiscipline,
          content: noteContent.trim(),
        });
        upsertLocalDocument(res.data);
        setLastProcessedDoc(res.data);
        setBatchResults((prev) => [res.data, ...prev]);
        setNoteTitle('');
        setNoteContent('');
        pushToast({
          tone: 'success',
          title: 'Apontamento guardado na biblioteca',
          description: `"${res.data.title}" (${res.data.wordCount} palavras) está pronto para consulta.`,
        });
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Falha ao guardar texto',
          description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
        });
      } finally {
        setIsProcessing(false);
        setProcessingLabel(null);
      }
      return;
    }

    if (validQueue.length === 0) {
      pushToast({
        tone: 'warning',
        title: 'Nenhum ficheiro válido na fila',
        description: 'Seleccione pelo menos um ficheiro PDF ou TXT válido para processar.',
      });
      return;
    }

    setIsProcessing(true);
    setUploadErrors([]);
    const createdList: LibraryDocument[] = [];
    const failedUploads: Array<{ filename: string; detail: string }> = [];
    const succeededIds = new Set<string>();

    for (const item of validQueue) {
      setProcessingLabel(`A processar ${item.file.name}...`);
      try {
        const res = await kudulaApi.uploadDocumentFile({
          file: item.file,
          workspaceId: activeWorkspace?.id,
          discipline: resolvedDiscipline,
          simulateError,
        });
        upsertLocalDocument(res.data);
        setLastProcessedDoc(res.data);
        createdList.push(res.data);
        succeededIds.add(item.id);
      } catch (err) {
        const detail = getReadableApiError(err, 'Não foi possível carregar este ficheiro.');
        failedUploads.push({ filename: item.file.name, detail });
        pushToast({
          tone: 'error',
          title: `Erro em "${item.file.name}"`,
          description: detail,
        });
      }
    }

    setIsProcessing(false);
    setProcessingLabel(null);
    if (failedUploads.length > 0) {
      setUploadErrors(failedUploads);
    }
    setQueuedFiles((prev) => prev.filter((item) => !succeededIds.has(item.id)));
    if (createdList.length > 0) {
      setBatchResults((prev) => [...createdList, ...prev]);
      const readyCount = createdList.filter((d) => d.status === 'ready').length;
      const failedCount = createdList.length - readyCount;
      pushToast({
        tone: failedCount > 0 ? 'warning' : 'success',
        title:
          failedCount > 0
            ? `${readyCount} pronto(s), ${failedCount} com erro`
            : `${readyCount} fonte(s) importada(s) com sucesso`,
        description:
          failedCount > 0
            ? 'Pode reprocessar imediatamente o ficheiro com erro no Passo 3 abaixo.'
            : 'Os documentos foram extraídos e persistidos na sua Smart Library.',
      });
    }
  };

  const handleReprocessLast = async (doc: LibraryDocument) => {
    setReprocessingId(doc.id);
    try {
      const res = await kudulaApi.reprocessDocument(doc.id);
      upsertLocalDocument(res.data);
      setLastProcessedDoc(res.data);
      setBatchResults((prev) => prev.map((d) => (d.id === res.data.id ? res.data : d)));
      pushToast({
        tone: res.data.status === 'ready' ? 'success' : 'warning',
        title:
          res.data.status === 'ready'
            ? 'Reprocessamento concluído com sucesso'
            : 'Erro persistiu no ficheiro',
        description:
          res.data.status === 'ready'
            ? `"${res.data.title}" (${res.data.wordCount} palavras) está agora pronto na Biblioteca.`
            : res.data.errorMessage,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao reprocessar',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setReprocessingId(null);
    }
  };

  const activePipeline: DocumentPipelineStage[] = isProcessing
    ? DEFAULT_PIPELINE.map((stage) => ({
        ...stage,
        status: stage.step === 1 ? 'completed' : stage.step === 2 ? 'active' : 'pending',
        detail:
          stage.step === 1
            ? 'Integridade validada'
            : stage.step === 2
              ? 'A extrair texto...'
              : 'Em fila',
      }))
    : (lastProcessedDoc?.pipeline ?? DEFAULT_PIPELINE);

  const completedStepsCount = activePipeline.filter((s) => s.status === 'completed').length;

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 space-y-7">
      {/* Top Back Strip + Hero Title (Strict SCR-11 layout) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('library')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar à Biblioteca</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFormatHelp((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Dúvidas sobre formatos suportados?</span>
          </button>
        </div>

        {showFormatHelp && (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-xs text-[var(--color-text-secondary)]">
            <strong className="text-[var(--color-text-primary)]">Especificações Smart Library:</strong>{' '}
            Estão activos ficheiros <strong>PDF (.pdf)</strong> (incluindo apresentações com camada de
            texto e leitura multimodal assistida para slides em imagem até 18 MB) e ficheiros{' '}
            <strong>Texto (.txt)</strong> em UTF-8 até <strong>{MAX_CLIENT_UPLOAD_MB} MB</strong>, bem
            como apontamentos colados directamente.
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-bg-container)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent-cyan-soft)]" />
              IMPORTAÇÃO INTELIGENTE · CORE F1
            </span>
            <h1 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Traz o que queres aprender.
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--color-text-secondary)]">
              Carrega documentos PDF ou apontamentos de texto (.txt). A Kudula valida o ficheiro, extrai o conteúdo e guarda na tua biblioteca pessoal para qualquer sessão futura.
            </p>
          </div>

          <div className="inline-flex items-center gap-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 shrink-0">
            <Layers className="h-4 w-4 text-[var(--color-action-primary)]" />
            <div>
              <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                Workspace Activo
              </p>
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {activeWorkspace?.name ?? 'Workspace Principal'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PASSO 1: 6-Card Source Type Selector (Exact SCR-11 structure; PDF/TXT & Pasted Text active in F1) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              Passo 1
            </span>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              Escolhe o tipo de fonte
            </h2>
            <span className="text-xs text-[var(--color-text-muted)]">
              (PDF e Texto activos na F1 · outros formatos planeados para a F2)
            </span>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-action-primary)]">
            {sourceMode === 'document' ? 'Modo: Ficheiro PDF / TXT' : 'Modo: Texto Colado'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Card 1: Documento PDF/TXT (Active) */}
          <button
            type="button"
            onClick={() => setSourceMode('document')}
            className={`relative rounded-2xl border p-4 text-left transition-all flex flex-col justify-between min-h-[164px] cursor-pointer ${
              sourceMode === 'document'
                ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-sm'
                : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                <FileText className="h-4 w-4" />
              </div>
              {sourceMode === 'document' && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-action-primary)] text-[var(--color-action-text)]">
                  <Check className="h-3 w-3" />
                </span>
              )}
            </div>
            <div className="mt-3">
              <p className="text-sm font-bold text-[var(--color-text-primary)]">Documento</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                PDF e TXT até {MAX_CLIENT_UPLOAD_MB} MB. Extracção textual + leitura multimodal de slides.
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
              <BookOpen className="h-3 w-3" />
              Activo F1 · PDF/TXT
            </span>
          </button>

          {/* Card 2: Texto Colado (Active) */}
          <button
            type="button"
            onClick={() => setSourceMode('pasted')}
            className={`relative rounded-2xl border p-4 text-left transition-all flex flex-col justify-between min-h-[164px] cursor-pointer ${
              sourceMode === 'pasted'
                ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-sm'
                : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                <StickyNote className="h-4 w-4" />
              </div>
              {sourceMode === 'pasted' && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-action-primary)] text-[var(--color-action-text)]">
                  <Check className="h-3 w-3" />
                </span>
              )}
            </div>
            <div className="mt-3">
              <p className="text-sm font-bold text-[var(--color-text-primary)]">Texto Colado</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                Apontamentos rápidos, resumos ou excertos guardados como .txt.
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
              <Sparkles className="h-3 w-3" />
              Activo F1 · Directo
            </span>
          </button>

          {/* Cards 3..6: Upcoming Multimodal Formats (Honest Fase F2 roadmap) */}
          {[
            {
              title: 'Imagem / Foto',
              desc: 'Apontamentos de caderno, quadro branco e esquemas via OCR.',
              foot: 'OCR · Fase F2',
              icon: <ImageIcon className="h-4 w-4" />,
            },
            {
              title: 'Vídeo / YouTube',
              desc: 'Ligação de aula gravada ou MP4 com transcrição sincronizada.',
              foot: 'Timestamps · Fase F2',
              icon: <Video className="h-4 w-4" />,
            },
            {
              title: 'Áudio ou Voz',
              desc: 'Gravação de aula ou nota de voz em MP3/M4A transcrita.',
              foot: 'Transcrição · Fase F2',
              icon: <Mic className="h-4 w-4" />,
            },
            {
              title: 'Web / Artigo',
              desc: 'Artigo científico ou página pública limpa em modo leitura.',
              foot: 'Reader · Fase F2',
              icon: <Globe className="h-4 w-4" />,
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/65 p-4 flex flex-col justify-between min-h-[164px] opacity-80"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-bg-surface)] text-[var(--color-text-muted)]">
                  {card.icon}
                </div>
                <span className="rounded bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--color-text-muted)]">
                  Em breve
                </span>
              </div>
              <div className="mt-3">
                <p className="text-sm font-semibold text-[var(--color-text-secondary)]">
                  {card.title}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-muted)]">
                  {card.desc}
                </p>
              </div>
              <span className="mt-3 font-mono text-[10px] text-[var(--color-text-muted)]">
                {card.foot}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* PASSO 2: Upload Dropzone / Text Form (7-col) + Deep Navy Extraction Capabilities (5-col) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
            Passo 2
          </span>
          <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
            {sourceMode === 'document'
              ? 'Carrega os teus ficheiros PDF ou TXT'
              : 'Escreve ou cola o teu apontamento de estudo'}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7-col Dropzone + Queue Card */}
          <div className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs flex flex-col justify-between gap-5">
            {/* Discipline Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  Disciplina / Cadeira
                </label>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {disciplineOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  Ou criar nova disciplina (opcional)
                </label>
                <input
                  type="text"
                  value={customDiscipline}
                  onChange={(e) => setCustomDiscipline(e.target.value)}
                  placeholder="ex: Microeconomia II"
                  className="h-9 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            </div>

            {sourceMode === 'document' ? (
              <>
                {/* Dashed Dropzone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
                    isDragging
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/75'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,application/pdf,text/plain"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        addFilesToQueue(e.target.files);
                        e.target.value = '';
                      }
                    }}
                  />
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-xs">
                    <CloudUpload className="h-6 w-6" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-bold text-[var(--color-text-primary)]">
                    Arrasta os teus ficheiros para aqui
                  </h3>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    Suporta múltiplos documentos <strong>PDF (.pdf)</strong> (texto e apresentações) e{' '}
                    <strong>Texto (.txt)</strong> até {MAX_CLIENT_UPLOAD_MB} MB por ficheiro.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] shadow-2xs hover:bg-[var(--color-bg-container)] cursor-pointer"
                    >
                      <CloudUpload className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                      <span>Escolher ficheiros do computador</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceMode('pasted')}
                      className="text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-action-primary)] cursor-pointer"
                    >
                      ou cola texto directamente
                    </button>
                  </div>
                </div>

                {uploadErrors.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-status-error)]">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>Diagnóstico de falha na importação</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUploadErrors([])}
                        aria-label="Fechar aviso de erro"
                        className="text-[var(--color-status-error)] hover:opacity-75 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <ul className="space-y-1.5 text-xs text-[var(--color-text-primary)]">
                      {uploadErrors.map((errItem, idx) => (
                        <li key={`${errItem.filename}_${idx}`} className="leading-relaxed">
                          <span className="font-semibold">{errItem.filename}:</span> {errItem.detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Queue Manifest */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                    <span className="font-semibold text-[var(--color-text-muted)]">
                      FICHEIROS CARREGADOS (FILA DE INGESTÃO)
                    </span>
                    <span className="font-semibold text-[var(--color-action-primary)]">
                      {validQueue.length}{' '}
                      {validQueue.length === 1 ? 'Item Pronto' : 'Itens Prontos'}
                    </span>
                  </div>

                  {queuedFiles.length === 0 ? (
                    <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-4 py-3 text-xs text-[var(--color-text-muted)]">
                      Nenhum ficheiro em fila. Seleccione um PDF ou TXT acima para iniciar.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                      {queuedFiles.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold uppercase ${
                                item.valid
                                  ? 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                                  : 'bg-[var(--color-status-error-bg)] text-[var(--color-status-error)]'
                              }`}
                            >
                              {item.format === 'unsupported' ? '!' : item.format}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                                {item.file.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                                {formatBytes(item.file.size)} ·{' '}
                                <span
                                  className={
                                    item.valid
                                      ? 'text-[var(--color-action-primary)]'
                                      : 'text-[var(--color-status-error)]'
                                  }
                                >
                                  • {item.note}
                                </span>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remover ${item.file.name}`}
                            onClick={() => removeQueued(item.id)}
                            className="rounded-lg p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)] cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Optional Error-State Test Toggle for F1 QA */}
                  <label className="flex items-center gap-2 pt-1 text-[11px] text-[var(--color-text-muted)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={simulateError}
                      onChange={(e) => setSimulateError(e.target.checked)}
                      className="rounded accent-[var(--color-action-primary)]"
                    />
                    <span>
                      Simular erro na Etapa 02 (para validar o estado de erro e o botão Reprocessar)
                    </span>
                  </label>
                </div>
              </>
            ) : (
              /* Pasted Text Mode */
              <div className="space-y-3">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                    Título do apontamento
                  </label>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="ex: Resumo — Capítulo 3: Elasticidade e Procura"
                    className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                    Conteúdo de texto
                  </label>
                  <textarea
                    rows={7}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Cole aqui os seus apontamentos de aula, resumo ou excerto bibliográfico..."
                    className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 text-sm leading-relaxed text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none resize-y"
                  />
                </div>
              </div>
            )}

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-4">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                <Lock className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                Isolamento privado por conta · Validação SHA-256
              </span>

              <button
                type="button"
                disabled={isProcessing}
                onClick={handleProcessDocuments}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-dark)] px-5 text-xs font-semibold text-[var(--color-action-dark-text)] shadow-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {isProcessing
                    ? processingLabel || 'A processar...'
                    : sourceMode === 'document'
                      ? 'Processar fontes com a Kudula'
                      : 'Guardar apontamento na Biblioteca'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right 5-col Deep Navy Extraction Capabilities Card (Exact SCR-11 match) */}
          <div className="lg:col-span-5 rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white shadow-sm flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  CAPACIDADES DE EXTRACÇÃO
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#39B8FD]">
                  CORE F1
                </span>
              </div>

              <h3 className="mt-3 text-xl font-bold text-white">
                O que a Kudula extrai e prepara
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Cada documento PDF ou TXT passa por validação estrutural, extracção textual real e armazenamento persistente na sua biblioteca privada.
              </p>

              <ul className="mt-5 space-y-3.5">
                {[
                  {
                    title: 'Texto integral e paginação de documentos PDF',
                    sub: 'Extracção directa da camada textual preservando parágrafos e páginas.',
                  },
                  {
                    title: 'Normalização limpa de ficheiros TXT e notas',
                    sub: 'Descodificação UTF-8 com contagem exacta de palavras e caracteres.',
                  },
                  {
                    title: 'Assinatura de integridade SHA-256',
                    sub: 'Validação de cabeçalho binário (%PDF-) e protecção contra ficheiros inválidos.',
                  },
                  {
                    title: 'Pesquisa imediata por conteúdo e disciplina',
                    sub: 'Encontre qualquer termo dentro do texto extraído na Smart Library.',
                  },
                  {
                    title: 'Recuperação entre sessões e reprocessamento',
                    sub: 'Saia e volte a entrar: os seus documentos mantêm-se intactos e recuperáveis.',
                  },
                ].map((row) => (
                  <li key={row.title} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#39B8FD]" />
                    <div>
                      <p className="text-xs font-semibold text-white">{row.title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{row.sub}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-white/8 px-3.5 py-2.5 font-mono text-[11px] text-slate-300 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#39B8FD]" />
              <span>PDF e TXT activos na F1 · DOCX, OCR e multimédia na Fase F2</span>
            </div>
          </div>
        </div>
      </section>

      {/* PASSO 3: 6-Stage Processing Pipeline Visualizer (Exact SCR-11 horizontal strip) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              Passo 3
            </span>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              Pipeline de Processamento
            </h2>
            <span className="text-xs text-[var(--color-text-muted)]">
              (as 6 etapas de cada fonte)
            </span>
          </div>

          <div className="flex items-center gap-2">
            {lastProcessedDoc && (
              <span className="font-mono text-[11px] text-[var(--color-text-secondary)]">
                Último: <strong className="text-[var(--color-text-primary)]">{lastProcessedDoc.title}</strong>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
              <RefreshCw className={`h-3 w-3 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>Etapas: {completedStepsCount} / 6</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {activePipeline.map((stage) => {
            const isFailed = stage.status === 'failed';
            const isDone = stage.status === 'completed';
            const isActive = stage.status === 'active';
            return (
              <div
                key={stage.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between min-h-[156px] transition-all ${
                  isFailed
                    ? 'border-2 border-[var(--color-status-error)] bg-[var(--color-status-error-bg)]/40'
                    : isActive
                      ? 'border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] shadow-sm'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="text-[var(--color-text-muted)]">Etapa 0{stage.step}</span>
                    {isDone && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-action-primary)]">
                        <CheckCircle2 className="h-3 w-3" />
                        100%
                      </span>
                    )}
                    {isActive && (
                      <span className="font-semibold text-[var(--color-action-primary)]">
                        Em curso
                      </span>
                    )}
                    {isFailed && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-status-error)]">
                        <AlertTriangle className="h-3 w-3" />
                        Falhou
                      </span>
                    )}
                    {stage.status === 'pending' && (
                      <span className="text-[var(--color-text-muted)]">A aguardar</span>
                    )}
                  </div>

                  <h3 className="mt-2 text-sm font-bold text-[var(--color-text-primary)] leading-snug">
                    {stage.title}
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    {stage.description}
                  </p>
                </div>

                <div className="mt-3 space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-container)]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isFailed
                          ? 'bg-[var(--color-status-error)] w-1/3'
                          : isDone
                            ? 'bg-[var(--color-action-primary)] w-full'
                            : isActive
                              ? 'bg-[var(--color-accent-cyan-soft)] w-3/4'
                              : 'w-0'
                      }`}
                    />
                  </div>
                  <p className="truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                    {stage.detail || 'Pendente'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Immediate Result Banner (Success or Error + Reprocess) */}
        {batchResults.length > 0 && (
          <div className="space-y-2 pt-1">
            {batchResults.slice(0, 3).map((doc) => (
              <div
                key={doc.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                  doc.status === 'failed'
                    ? 'border-[var(--color-status-error)]/40 bg-[var(--color-status-error-bg)]'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {doc.status === 'failed' ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--color-status-error)]" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-status-success)]" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                      {doc.title}{' '}
                      <span className="font-mono font-normal text-[var(--color-text-muted)]">
                        ({doc.format.toUpperCase()} · {doc.discipline})
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                      {doc.status === 'failed'
                        ? doc.errorMessage
                        : `${doc.wordCount.toLocaleString('pt-PT')} palavras extraídas · Guardado permanentemente na Biblioteca`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {doc.status === 'failed' ? (
                    <button
                      type="button"
                      disabled={reprocessingId === doc.id}
                      onClick={() => handleReprocessLast(doc)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${reprocessingId === doc.id ? 'animate-spin' : ''}`}
                      />
                      <span>Reprocessar agora</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openDocumentReader(doc.id)}
                        className="rounded-lg bg-[var(--color-action-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-90 cursor-pointer"
                      >
                        Abrir Leitor
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('library')}
                        className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
                      >
                        Ver na Biblioteca
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* PASSO 4: Estuda de todas as formas (7-card destination strip + 2 bottom banners matching SCR-11) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              Passo 4
            </span>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              Estuda de todas as formas
            </h2>
            <span className="text-xs text-[var(--color-text-muted)]">
              (Destinos conectados à tua biblioteca)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            {
              title: 'Reading Workspace',
              desc: 'Leitura directa do texto extraído com progresso guardado.',
              cta: 'Abrir Biblioteca',
              active: true,
              onClick: () => navigate('library'),
              icon: <BookOpen className="h-4 w-4" />,
            },
            {
              title: 'Estúdio Cognitivo',
              desc: 'Organização de fontes e tarefas assíncronas do workspace.',
              cta: 'Abrir Estúdio',
              active: true,
              onClick: () => navigate('studio'),
              icon: <Layers className="h-4 w-4" />,
            },
            {
              title: 'Tutor Kudu RAG',
              desc: 'Perguntas com citação directa nas tuas fontes.',
              cta: 'Fase F2',
              active: false,
              icon: <Sparkles className="h-4 w-4" />,
            },
            {
              title: 'Resumo em 3 Níveis',
              desc: 'Express, Essencial e Exaustivo para exame.',
              cta: 'Fase F2',
              active: false,
              icon: <FileText className="h-4 w-4" />,
            },
            {
              title: 'Quizzes Calibrados',
              desc: 'Validação conceptual com medição de certeza.',
              cta: 'Fase F2',
              active: false,
              icon: <CheckCircle2 className="h-4 w-4" />,
            },
            {
              title: 'Cartões FSRS',
              desc: 'Repetição espaçada por disciplina.',
              cta: 'Fase F2',
              active: false,
              icon: <StickyNote className="h-4 w-4" />,
            },
            {
              title: 'Áudio Reflexivo',
              desc: 'Sínteses em áudio para revisão móvel.',
              cta: 'Fase F2',
              active: false,
              icon: <Headphones className="h-4 w-4" />,
            },
          ].map((dest) => (
            <div
              key={dest.title}
              className={`rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 flex flex-col justify-between gap-3 ${
                dest.active ? '' : 'opacity-75'
              }`}
            >
              <div>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                  {dest.icon}
                </div>
                <h3 className="mt-3 text-xs font-bold text-[var(--color-text-primary)]">
                  {dest.title}
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                  {dest.desc}
                </p>
              </div>
              {dest.active && dest.onClick ? (
                <button
                  type="button"
                  onClick={dest.onClick}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                >
                  <span>{dest.cta}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              ) : (
                <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                  {dest.cta}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Bottom 2-Col Info Callouts (Exact SCR-11 bottom strip) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5 flex items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
                Organização por Cadeira
              </p>
              <h3 className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                Junta PDFs e apontamentos no mesmo espaço
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Agrupa o manual oficial em PDF com os teus apontamentos em texto (.txt) na mesma disciplina para pesquisar tudo num só lugar.
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs">
                <FileText className="h-4 w-4" />
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs">
                <StickyNote className="h-4 w-4" />
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 flex items-start gap-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                E se o ficheiro PDF estiver protegido ou corrompido?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                A Kudula regista exactamente em que etapa ocorreu o problema sem perder o ficheiro, permitindo reprocessar ou substituir sem bloquear a tua biblioteca.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
