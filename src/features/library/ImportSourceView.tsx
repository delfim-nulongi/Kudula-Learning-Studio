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
  type UploadProgressInfo,
} from '@/src/lib/api/client';
import { formatBytes, formatNumber, pickLocale, type AppLocale } from '@/src/lib/i18n';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { useApp } from '@/src/stores/appContext';
import type { DocumentPipelineStage, LibraryDocument } from '@/src/types/contracts';

type ActiveSourceMode = 'document' | 'pasted';

interface QueuedFile {
  id: string;
  file: File;
  format: 'pdf' | 'txt' | 'xlsx' | 'pptx' | 'unsupported';
  valid: boolean;
  note: string;
  snapshotState: 'pending' | 'reading' | 'ready' | 'locked';
  buffer?: ArrayBuffer;
}

function getDefaultDisciplines(locale: AppLocale): string[] {
  return pickLocale(locale, {
    pt: [
      'Geral',
      'Economia',
      'Engenharia Informática',
      'Matemática & Estatística',
      'Direito',
      'Biologia & Saúde',
      'Gestão & Finanças',
    ],
    en: [
      'General',
      'Economics',
      'Computer Engineering',
      'Mathematics & Statistics',
      'Law',
      'Biology & Health',
      'Management & Finance',
    ],
    fr: [
      'Général',
      'Économie',
      'Génie Informatique',
      'Mathématiques & Statistiques',
      'Droit',
      'Biologie & Santé',
      'Gestion & Finances',
    ],
  });
}

function getDefaultPipeline(locale: AppLocale): DocumentPipelineStage[] {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      step: 1,
      id: 'validate',
      title: L({ pt: 'Carregar e Validar', en: 'Upload & Validate', fr: 'Charger et valider' }),
      description: L({
        pt: `Verificação de integridade, extensão PDF/TXT/Excel/PPTX e limite de ${MAX_CLIENT_UPLOAD_MB} MB.`,
        en: `Integrity check, PDF/TXT/Excel/PPTX extension validation, and ${MAX_CLIENT_UPLOAD_MB} MB limit.`,
        fr: `Vérification d’intégrité, extension PDF/TXT/Excel/PPTX et limite de ${MAX_CLIENT_UPLOAD_MB} Mo.`,
      }),
      status: 'pending',
      detail: L({ pt: 'A aguardar ficheiro', en: 'Waiting for file', fr: 'En attente de fichier' }),
    },
    {
      step: 2,
      id: 'extract',
      title: L({ pt: 'Extrair Conteúdo', en: 'Extract Content', fr: 'Extraire le contenu' }),
      description: L({
        pt: 'Leitura de PDF, folhas e tabelas Excel (.xlsx/.xls/.csv), diapositivos PowerPoint (.pptx) e texto UTF-8.',
        en: 'Parsing PDF, Excel sheets & tables (.xlsx/.xls/.csv), PowerPoint slides (.pptx), and UTF-8 text.',
        fr: 'Lecture PDF, feuilles et tableaux Excel (.xlsx/.xls/.csv), diapositives PowerPoint (.pptx) et texte UTF-8.',
      }),
      status: 'pending',
      detail: L({ pt: 'A aguardar', en: 'Pending', fr: 'En attente' }),
    },
    {
      step: 3,
      id: 'structure',
      title: L({ pt: 'Compreender a Estrutura', en: 'Analyze Structure', fr: 'Analyser la structure' }),
      description: L({
        pt: 'Contagem de páginas, folhas, diapositivos, parágrafos e densidade lexical.',
        en: 'Counting pages, sheets, slides, paragraphs, and lexical density.',
        fr: 'Comptage des pages, feuilles, diapositives, paragraphes et densité lexicale.',
      }),
      status: 'pending',
      detail: L({ pt: 'A aguardar', en: 'Pending', fr: 'En attente' }),
    },
    {
      step: 4,
      id: 'index',
      title: L({ pt: 'Indexar na Pesquisa', en: 'Index for Search', fr: 'Indexer pour la recherche' }),
      description: L({
        pt: 'Indexação do texto extraído para pesquisa imediata na Biblioteca e RAG.',
        en: 'Indexing extracted text for instant Library search and grounded RAG.',
        fr: 'Indexation du texte extrait pour la recherche immédiate dans la bibliothèque et le RAG.',
      }),
      status: 'pending',
      detail: L({ pt: 'A aguardar', en: 'Pending', fr: 'En attente' }),
    },
    {
      step: 5,
      id: 'prepare',
      title: L({ pt: 'Preparar Leitor & Studio', en: 'Prepare Reader & Studio', fr: 'Préparer Lecteur & Studio' }),
      description: L({
        pt: 'Geração de passagens verificáveis para Tutor Kudu, Resumo em 3 Níveis e Áudio.',
        en: 'Preparing verifiable passages for Tutor Kudu, 3-Level Summary, and Listen Mode.',
        fr: 'Préparation de passages vérifiables pour Tuteur Kudu, Résumé en 3 niveaux et Mode Écoute.',
      }),
      status: 'pending',
      detail: L({ pt: 'A aguardar', en: 'Pending', fr: 'En attente' }),
    },
    {
      step: 6,
      id: 'persist',
      title: L({ pt: 'Guardar na Biblioteca', en: 'Save to Library', fr: 'Enregistrer dans la bibliothèque' }),
      description: L({
        pt: 'Persistência privada na conta para recuperação em sessões futuras.',
        en: 'Private account persistence for seamless recovery across future sessions.',
        fr: 'Persistance privée sur votre compte pour les sessions futures.',
      }),
      status: 'pending',
      detail: 'Smart Library',
    },
  ];
}

function classifyFile(file: File, locale: AppLocale): QueuedFile {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
  const isTxt = lower.endsWith('.txt') || lower.endsWith('.md') || file.type === 'text/plain';
  const isExcel =
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xlsm') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.tsv') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.type === 'application/vnd.ms-excel.sheet.macroenabled.12' ||
    file.type === 'application/vnd.ms-excel' ||
    file.type === 'text/csv' ||
    file.type === 'text/tab-separated-values';
  const isPptx =
    lower.endsWith('.pptx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const isLegacyPpt = lower.endsWith('.ppt') || file.type === 'application/vnd.ms-powerpoint';
  const tooLarge = file.size > MAX_CLIENT_UPLOAD_BYTES;
  const isEmpty = file.size === 0;

  const detectedFormat: QueuedFile['format'] = isPdf
    ? 'pdf'
    : isExcel
      ? 'xlsx'
      : isPptx
        ? 'pptx'
        : isTxt
          ? 'txt'
          : 'unsupported';

  const id = `${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (isEmpty) {
    return {
      id,
      file,
      format: detectedFormat,
      valid: false,
      note: L({ pt: 'Ficheiro vazio (0 B)', en: 'Empty file (0 B)', fr: 'Fichier vide (0 o)' }),
      snapshotState: 'pending',
    };
  }
  if (tooLarge) {
    return {
      id,
      file,
      format: detectedFormat,
      valid: false,
      note: L({
        pt: `Excede ${MAX_CLIENT_UPLOAD_MB} MB`,
        en: `Exceeds ${MAX_CLIENT_UPLOAD_MB} MB`,
        fr: `Dépasse ${MAX_CLIENT_UPLOAD_MB} Mo`,
      }),
      snapshotState: 'pending',
    };
  }
  if (isLegacyPpt) {
    return {
      id,
      file,
      format: 'unsupported',
      valid: false,
      note: L({
        pt: 'Guarde como .pptx (PowerPoint moderno)',
        en: 'Save as .pptx (modern PowerPoint)',
        fr: 'Enregistrez en .pptx (PowerPoint moderne)',
      }),
      snapshotState: 'pending',
    };
  }
  if (isPdf) {
    return {
      id,
      file,
      format: 'pdf',
      valid: true,
      note: L({ pt: 'PDF verificado', en: 'PDF verified', fr: 'PDF vérifié' }),
      snapshotState: 'reading',
    };
  }
  if (isExcel) {
    return {
      id,
      file,
      format: 'xlsx',
      valid: true,
      note: L({
        pt: 'Excel / Tabela verificada',
        en: 'Excel / Spreadsheet verified',
        fr: 'Excel / Tableur vérifié',
      }),
      snapshotState: 'reading',
    };
  }
  if (isPptx) {
    return {
      id,
      file,
      format: 'pptx',
      valid: true,
      note: L({
        pt: 'PowerPoint (.pptx) verificado',
        en: 'PowerPoint (.pptx) verified',
        fr: 'PowerPoint (.pptx) vérifié',
      }),
      snapshotState: 'reading',
    };
  }
  if (isTxt) {
    return {
      id,
      file,
      format: 'txt',
      valid: true,
      note: L({ pt: 'TXT verificado', en: 'TXT verified', fr: 'TXT vérifié' }),
      snapshotState: 'reading',
    };
  }
  return {
    id,
    file,
    format: 'unsupported',
    valid: false,
    note: L({
      pt: 'Formatos: PDF, TXT, Excel (.xlsx/.xlsm/.xls/.csv) ou PowerPoint (.pptx)',
      en: 'Formats: PDF, TXT, Excel (.xlsx/.xlsm/.xls/.csv), or PowerPoint (.pptx)',
      fr: 'Formats : PDF, TXT, Excel (.xlsx/.xlsm/.xls/.csv) ou PowerPoint (.pptx)',
    }),
    snapshotState: 'pending',
  };
}

export function ImportSourceView() {
  const {
    user,
    locale,
    activeWorkspace,
    documents,
    navigate,
    upsertLocalDocument,
    openDocumentReader,
    openDocumentInStudio,
    setStudioTab,
    setTutorDockState,
    pushToast,
    openLegalDocument,
    t,
  } = useApp();
  const { billingStatus, openCheckoutModal, refreshBillingStatus } = useCommercial();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const defaultDisciplines = useMemo(() => getDefaultDisciplines(locale), [locale]);
  const defaultPipeline = useMemo(() => getDefaultPipeline(locale), [locale]);

  const disciplineOptions = useMemo(() => {
    const userDomains = user?.onboarding?.focusDomains ?? [];
    return Array.from(new Set([...userDomains, ...defaultDisciplines]));
  }, [user?.onboarding?.focusDomains, defaultDisciplines]);

  const [sourceMode, setSourceMode] = useState<ActiveSourceMode>('document');
  const [discipline, setDiscipline] = useState(
    () =>
      (user?.profileType === 'general_education'
        ? user?.onboarding?.focusDomains?.[0]
        : undefined) ?? defaultDisciplines[0],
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
  const [uploadProgress, setUploadProgress] = useState<
    (UploadProgressInfo & { filename: string }) | null
  >(null);
  const [lastProcessedDoc, setLastProcessedDoc] = useState<LibraryDocument | null>(null);
  const [batchResults, setBatchResults] = useState<LibraryDocument[]>([]);
  const [uploadErrors, setUploadErrors] = useState<Array<{ filename: string; detail: string }>>([]);
  const [reprocessingId, setReprocessingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedDiscipline = customDiscipline.trim() || discipline;

  const addFilesToQueue = (fileList: FileList | File[]) => {
    setUploadErrors([]);
    const incoming = Array.from(fileList).map((f) => classifyFile(f, locale));
    setQueuedFiles((prev) => [...prev, ...incoming]);

    // Eagerly snapshot file bytes in memory so OS/Excel/OneDrive file locks never cause ERR_UPLOAD_FILE_CHANGED
    for (const item of incoming) {
      if (!item.valid) continue;
      void item.file
        .arrayBuffer()
        .then((buf) => {
          setQueuedFiles((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, buffer: buf, snapshotState: 'ready' } : q,
            ),
          );
        })
        .catch(() => {
          setQueuedFiles((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    snapshotState: 'locked',
                    note: L({
                      pt: 'Ficheiro em uso ou só na nuvem — feche no Excel/PowerPoint se falhar',
                      en: 'File in use or cloud-only — close it in Excel/PowerPoint if upload fails',
                      fr: 'Fichier ouvert ou uniquement dans le cloud — fermez-le dans Excel/PowerPoint si besoin',
                    }),
                  }
                : q,
            ),
          );
        });
    }

    const invalidCount = incoming.filter((f) => !f.valid).length;
    if (invalidCount > 0) {
      pushToast({
        tone: 'warning',
        title: L({
          pt: 'Formato ou tamanho não suportado',
          en: 'Unsupported format or size',
          fr: 'Format ou taille non pris en charge',
        }),
        description: L({
          pt: `Suportamos PDF (.pdf), Texto (.txt), Excel (.xlsx/.xlsm/.xls/.csv) e PowerPoint (.pptx) até ${MAX_CLIENT_UPLOAD_MB} MB.`,
          en: `We support PDF (.pdf), Text (.txt), Excel (.xlsx/.xlsm/.xls/.csv), and PowerPoint (.pptx) up to ${MAX_CLIENT_UPLOAD_MB} MB.`,
          fr: `Formats pris en charge : PDF (.pdf), Texte (.txt), Excel (.xlsx/.xlsm/.xls/.csv) et PowerPoint (.pptx) jusqu’à ${MAX_CLIENT_UPLOAD_MB} Mo.`,
        }),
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
    if (
      billingStatus &&
      billingStatus.planCode === 'free' &&
      billingStatus.usage.documentsCount >= billingStatus.limits.maxDocuments
    ) {
      openCheckoutModal({
        planId: 'exam_pass_7d',
        reason: L({
          pt: `Atingiste o limite de ${billingStatus.limits.maxDocuments} documentos do Plano Grátis. Ativa o Passe Modo Exame — 7 Dias (5.000 Kz) ou um plano pré-pago de 30 dias para carregar mais sebentas.`,
          en: `You reached the ${billingStatus.limits.maxDocuments}-document Free plan limit. Activate the 7-Day Exam Mode Pass (5,000 Kz) or a 30-day prepaid plan to upload more documents.`,
          fr: `Vous avez atteint la limite de ${billingStatus.limits.maxDocuments} documents du plan Gratuit. Activez le Pass Mode Examen 7 jours (5 000 Kz) ou un plan prépayé de 30 jours.`,
        }),
      });
      return;
    }

    if (sourceMode === 'pasted') {
      if (noteTitle.trim().length < 2 || noteContent.trim().length < 10) {
        pushToast({
          tone: 'warning',
          title: L({
            pt: 'Preencha o título e o conteúdo',
            en: 'Fill in title and content',
            fr: 'Renseignez le titre et le contenu',
          }),
          description: L({
            pt: 'Indique um título (mín. 2 caracteres) e texto (mín. 10 caracteres).',
            en: 'Provide a title (min. 2 characters) and text (min. 10 characters).',
            fr: 'Indiquez un titre (min. 2 caractères) et un texte (min. 10 caractères).',
          }),
        });
        return;
      }
      setIsProcessing(true);
      setProcessingLabel(
        L({
          pt: `A guardar apontamento "${noteTitle.trim()}"...`,
          en: `Saving note "${noteTitle.trim()}"...`,
          fr: `Enregistrement de la note « ${noteTitle.trim()} »...`,
        }),
      );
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
        void refreshBillingStatus();
        pushToast({
          tone: 'success',
          title: L({
            pt: 'Apontamento guardado na biblioteca',
            en: 'Note saved to library',
            fr: 'Note enregistrée dans la bibliothèque',
          }),
          description: L({
            pt: `"${res.data.title}" (${formatNumber(res.data.wordCount, locale)} palavras) está pronto para consulta.`,
            en: `"${res.data.title}" (${formatNumber(res.data.wordCount, locale)} words) is ready to read.`,
            fr: `« ${res.data.title} » (${formatNumber(res.data.wordCount, locale)} mots) est prêt à être consulté.`,
          }),
        });
      } catch (err) {
        if (
          err instanceof KudulaApiError &&
          (err.problem.status === 402 ||
            err.problem.code === 'PLAN_LIMIT_DOCUMENTS_REACHED' ||
            err.problem.code === 'PLAN_LIMIT_PAGES_EXCEEDED')
        ) {
          openCheckoutModal({
            planId: 'exam_pass_7d',
            reason: err.problem.detail,
          });
        }
        pushToast({
          tone: 'error',
          title: L({
            pt: 'Falha ao guardar texto',
            en: 'Failed to save text',
            fr: 'Échec de l’enregistrement du texte',
          }),
          description:
            err instanceof KudulaApiError
              ? err.problem.detail
              : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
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
        title: L({
          pt: 'Nenhum ficheiro válido na fila',
          en: 'No valid file in queue',
          fr: 'Aucun fichier valide dans la file',
        }),
        description: L({
          pt: 'Seleccione pelo menos um ficheiro PDF, TXT, Excel ou PowerPoint válido para processar.',
          en: 'Select at least one valid PDF, TXT, Excel, or PowerPoint file to process.',
          fr: 'Sélectionnez au moins un fichier PDF, TXT, Excel ou PowerPoint valide à traiter.',
        }),
      });
      return;
    }

    setIsProcessing(true);
    setUploadErrors([]);
    const createdList: LibraryDocument[] = [];
    const failedUploads: Array<{ filename: string; detail: string }> = [];
    const succeededIds = new Set<string>();

    for (const item of validQueue) {
      setProcessingLabel(
        L({
          pt: `A enviar ${item.file.name}...`,
          en: `Uploading ${item.file.name}...`,
          fr: `Envoi de ${item.file.name}...`,
        }),
      );
      setUploadProgress({ filename: item.file.name, phase: 'reading', percent: 4 });
      try {
        const res = await kudulaApi.uploadDocumentFile({
          file: item.file,
          preloadedBuffer: item.buffer,
          workspaceId: activeWorkspace?.id,
          discipline: resolvedDiscipline,
          simulateError,
          onProgress: (info) => {
            setUploadProgress({ ...info, filename: item.file.name });
            if (info.phase === 'uploading' && info.totalChunks) {
              setProcessingLabel(
                L({
                  pt: `A enviar ${item.file.name} (${info.uploadedChunks ?? 0}/${info.totalChunks} blocos · ${info.percent}%)`,
                  en: `Uploading ${item.file.name} (${info.uploadedChunks ?? 0}/${info.totalChunks} chunks · ${info.percent}%)`,
                  fr: `Envoi de ${item.file.name} (${info.uploadedChunks ?? 0}/${info.totalChunks} blocs · ${info.percent}%)`,
                }),
              );
            } else if (info.phase === 'extracting') {
              setProcessingLabel(
                L({
                  pt: `A extrair texto e estrutura de ${item.file.name}...`,
                  en: `Extracting text and structure from ${item.file.name}...`,
                  fr: `Extraction du texte et de la structure de ${item.file.name}...`,
                }),
              );
            }
          },
        });
        upsertLocalDocument(res.data);
        setLastProcessedDoc(res.data);
        createdList.push(res.data);
        succeededIds.add(item.id);
      } catch (err) {
        const detail = getReadableApiError(
          err,
          L({
            pt: 'Não foi possível carregar este ficheiro.',
            en: 'Could not upload this file.',
            fr: 'Impossible de téléverser ce fichier.',
          }),
        );
        if (
          err instanceof KudulaApiError &&
          (err.problem.status === 402 ||
            err.problem.code === 'PLAN_LIMIT_DOCUMENTS_REACHED' ||
            err.problem.code === 'PLAN_LIMIT_PAGES_EXCEEDED')
        ) {
          openCheckoutModal({
            planId: 'exam_pass_7d',
            reason: detail,
          });
        }
        failedUploads.push({ filename: item.file.name, detail });
        pushToast({
          tone: 'error',
          title: L({
            pt: `Erro em "${item.file.name}"`,
            en: `Error in "${item.file.name}"`,
            fr: `Erreur sur « ${item.file.name} »`,
          }),
          description: detail,
        });
      }
    }

    setIsProcessing(false);
    setProcessingLabel(null);
    setUploadProgress(null);
    if (failedUploads.length > 0) {
      setUploadErrors(failedUploads);
    }
    setQueuedFiles((prev) => prev.filter((item) => !succeededIds.has(item.id)));
    if (createdList.length > 0) {
      void refreshBillingStatus();
      setBatchResults((prev) => [...createdList, ...prev]);
      const readyCount = createdList.filter((d) => d.status === 'ready').length;
      const failedCount = createdList.length - readyCount;
      pushToast({
        tone: failedCount > 0 ? 'warning' : 'success',
        title:
          failedCount > 0
            ? L({
                pt: `${readyCount} pronto(s), ${failedCount} com erro`,
                en: `${readyCount} ready, ${failedCount} failed`,
                fr: `${readyCount} prêt(s), ${failedCount} en erreur`,
              })
            : L({
                pt: `${readyCount} fonte(s) importada(s) com sucesso`,
                en: `${readyCount} source(s) imported successfully`,
                fr: `${readyCount} source(s) importée(s) avec succès`,
              }),
        description:
          failedCount > 0
            ? L({
                pt: 'Pode reprocessar imediatamente o ficheiro com erro no Passo 3 abaixo.',
                en: 'You can immediately reprocess the failed file in Step 3 below.',
                fr: 'Vous pouvez retraiter immédiatement le fichier en erreur à l’étape 3 ci-dessous.',
              })
            : L({
                pt: 'Os documentos foram extraídos e persistidos na sua Smart Library.',
                en: 'Documents were extracted and persisted in your Smart Library.',
                fr: 'Les documents ont été extraits et enregistrés dans votre Smart Library.',
              }),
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
            ? L({
                pt: 'Reprocessamento concluído com sucesso',
                en: 'Reprocessing completed successfully',
                fr: 'Retraitement réussi',
              })
            : L({
                pt: 'Erro persistiu no ficheiro',
                en: 'Error persisted on file',
                fr: 'L’erreur persiste sur le fichier',
              }),
        description:
          res.data.status === 'ready'
            ? L({
                pt: `"${res.data.title}" (${formatNumber(res.data.wordCount, locale)} palavras) está agora pronto na Biblioteca.`,
                en: `"${res.data.title}" (${formatNumber(res.data.wordCount, locale)} words) is now ready in your Library.`,
                fr: `« ${res.data.title} » (${formatNumber(res.data.wordCount, locale)} mots) est prêt dans la bibliothèque.`,
              })
            : res.data.errorMessage,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao reprocessar',
          en: 'Reprocessing failed',
          fr: 'Échec du retraitement',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setReprocessingId(null);
    }
  };

  const activePipeline: DocumentPipelineStage[] = isProcessing
    ? defaultPipeline.map((stage) => ({
        ...stage,
        status: stage.step === 1 ? 'completed' : stage.step === 2 ? 'active' : 'pending',
        detail:
          stage.step === 1
            ? L({ pt: 'Integridade validada', en: 'Integrity verified', fr: 'Intégrité vérifiée' })
            : stage.step === 2
              ? L({ pt: 'A extrair texto...', en: 'Extracting text...', fr: 'Extraction du texte...' })
              : L({ pt: 'Em fila', en: 'Queued', fr: 'En file' }),
      }))
    : (lastProcessedDoc?.pipeline ?? defaultPipeline).map((stage) => {
        const localized = defaultPipeline.find((d) => d.id === stage.id);
        return localized
          ? {
              ...stage,
              title: localized.title,
              description: localized.description,
            }
          : stage;
      });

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
            <span>
              {L({ pt: 'Voltar à Biblioteca', en: 'Back to Library', fr: 'Retour à la bibliothèque' })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowFormatHelp((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>
              {L({
                pt: 'Dúvidas sobre formatos suportados?',
                en: 'Questions about supported formats?',
                fr: 'Questions sur les formats pris en charge ?',
              })}
            </span>
          </button>
        </div>

        {showFormatHelp && (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-xs text-[var(--color-text-secondary)]">
            <strong className="text-[var(--color-text-primary)]">
              {L({
                pt: 'Especificações Smart Library:',
                en: 'Smart Library Specifications:',
                fr: 'Spécifications Smart Library :',
              })}
            </strong>{' '}
            {L({
              pt: `Estão activos ficheiros PDF (.pdf) (incluindo apresentações com camada de texto e leitura multimodal assistida para slides em imagem), Excel (.xlsx, .xls, .csv) com extracção folha a folha, PowerPoint (.pptx) com diapositivos e notas do orador, e Texto (.txt) em UTF-8 até ${MAX_CLIENT_UPLOAD_MB} MB, bem como apontamentos colados directamente.`,
              en: `Active formats include PDF (.pdf) (including text-layer slides and assisted multimodal reading for image slides), Excel (.xlsx, .xls, .csv) with sheet-by-sheet extraction, PowerPoint (.pptx) with slides and speaker notes, and UTF-8 Text (.txt) up to ${MAX_CLIENT_UPLOAD_MB} MB, plus directly pasted notes.`,
              fr: `Les formats actifs incluent PDF (.pdf) (y compris diapositives avec couche texte et lecture multimodale assistée), Excel (.xlsx, .xls, .csv) feuille par feuille, PowerPoint (.pptx) avec diapositives et notes du présentateur, et Texte UTF-8 (.txt) jusqu’à ${MAX_CLIENT_UPLOAD_MB} Mo, ainsi que les notes collées directement.`,
            })}
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-bg-container)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent-cyan-soft)]" />
              {L({
                pt: 'IMPORTAÇÃO INTELIGENTE · SMART LIBRARY',
                en: 'SMART IMPORT · SMART LIBRARY',
                fr: 'IMPORTATION INTELLIGENTE · SMART LIBRARY',
              })}
            </span>
            <h1 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {t('import.heroTitle')}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--color-text-secondary)]">
              {t('import.heroSub')}
            </p>
          </div>

          <div className="inline-flex items-center gap-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 shrink-0">
            <Layers className="h-4 w-4 text-[var(--color-action-primary)]" />
            <div>
              <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                {L({ pt: 'Workspace Activo', en: 'Active Workspace', fr: 'Espace actif' })}
              </p>
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {activeWorkspace?.name ??
                  L({ pt: 'Workspace Principal', en: 'Main Workspace', fr: 'Espace principal' })}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PASSO 1: 6-Card Source Type Selector */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              {t('import.step1')}
            </span>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              {t('import.step1Title')}
            </h2>
            <span className="text-xs text-[var(--color-text-muted)]">
              {t('import.step1Sub')}
            </span>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-action-primary)]">
            {sourceMode === 'document'
              ? L({
                  pt: 'Modo: PDF · TXT · Excel · PPTX',
                  en: 'Mode: PDF · TXT · Excel · PPTX',
                  fr: 'Mode : PDF · TXT · Excel · PPTX',
                })
              : L({
                  pt: 'Modo: Texto Colado',
                  en: 'Mode: Pasted Text',
                  fr: 'Mode : Texte collé',
                })}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Card 1: Document */}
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
              <p className="text-sm font-bold text-[var(--color-text-primary)]">
                {t('import.docCardTitle')}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                {t('import.docCardDesc')}
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
              <BookOpen className="h-3 w-3 shrink-0" />
              <span>{t('import.docCardFoot')}</span>
            </span>
          </button>

          {/* Card 2: Pasted Text */}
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
              <p className="text-sm font-bold text-[var(--color-text-primary)]">
                {L({ pt: 'Texto Colado', en: 'Pasted Text', fr: 'Texte collé' })}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Apontamentos rápidos, resumos ou excertos guardados como .txt.',
                  en: 'Quick notes, summaries, or excerpts saved directly as .txt.',
                  fr: 'Notes rapides, résumés ou extraits enregistrés en .txt.',
                })}
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
              <Sparkles className="h-3 w-3" />
              {L({ pt: 'Activo · Directo', en: 'Active · Direct', fr: 'Actif · Direct' })}
            </span>
          </button>

          {/* Cards 3..6: Upcoming Multimodal Formats */}
          {[
            {
              title: L({ pt: 'Imagem / Foto', en: 'Image / Photo', fr: 'Image / Photo' }),
              desc: L({
                pt: 'Apontamentos de caderno, quadro branco e esquemas via OCR.',
                en: 'Notebook pages, whiteboards, and diagrams via OCR.',
                fr: 'Notes manuscrites, tableaux blancs et schémas via OCR.',
              }),
              foot: L({ pt: 'OCR · Próxima fase', en: 'OCR · Next phase', fr: 'OCR · Prochaine phase' }),
              icon: <ImageIcon className="h-4 w-4" />,
            },
            {
              title: L({ pt: 'Vídeo / YouTube', en: 'Video / YouTube', fr: 'Vidéo / YouTube' }),
              desc: L({
                pt: 'Ligação de aula gravada ou MP4 com transcrição sincronizada.',
                en: 'Recorded lecture link or MP4 with synchronized transcript.',
                fr: 'Lien de cours enregistré ou MP4 avec transcription synchronisée.',
              }),
              foot: L({ pt: 'Timestamps · Próxima fase', en: 'Timestamps · Next phase', fr: 'Horodatages · Prochaine phase' }),
              icon: <Video className="h-4 w-4" />,
            },
            {
              title: L({ pt: 'Áudio ou Voz', en: 'Audio or Voice', fr: 'Audio ou Voix' }),
              desc: L({
                pt: 'Gravação de aula ou nota de voz em MP3/M4A transcrita.',
                en: 'Transcribed lecture recording or MP3/M4A voice note.',
                fr: 'Enregistrement de cours ou mémo vocal MP3/M4A transcrit.',
              }),
              foot: L({ pt: 'Transcrição · Próxima fase', en: 'Transcription · Next phase', fr: 'Transcription · Prochaine phase' }),
              icon: <Mic className="h-4 w-4" />,
            },
            {
              title: L({ pt: 'Web / Artigo', en: 'Web / Article', fr: 'Web / Article' }),
              desc: L({
                pt: 'Artigo científico ou página pública limpa em modo leitura.',
                en: 'Scientific article or public web page cleaned in reader mode.',
                fr: 'Article scientifique ou page web publique en mode lecture.',
              }),
              foot: L({ pt: 'Reader · Próxima fase', en: 'Reader · Next phase', fr: 'Lecteur · Prochaine phase' }),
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
                  {L({ pt: 'Em breve', en: 'Soon', fr: 'Bientôt' })}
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
            {L({ pt: 'Passo 2', en: 'Step 2', fr: 'Étape 2' })}
          </span>
          <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
            {sourceMode === 'document'
              ? L({
                  pt: 'Carrega os teus ficheiros PDF, TXT, Excel ou PowerPoint',
                  en: 'Upload your PDF, TXT, Excel, or PowerPoint files',
                  fr: 'Téléversez vos fichiers PDF, TXT, Excel ou PowerPoint',
                })
              : L({
                  pt: 'Escreve ou cola o teu apontamento de estudo',
                  en: 'Write or paste your study note',
                  fr: 'Rédigez ou collez votre note d’étude',
                })}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7-col Dropzone + Queue Card */}
          <div className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs flex flex-col justify-between gap-5">
            {/* Discipline Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  {L({ pt: 'Disciplina / Cadeira', en: 'Subject / Course', fr: 'Matière / Cours' })}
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
                  {L({
                    pt: 'Ou criar nova disciplina (opcional)',
                    en: 'Or create new subject (optional)',
                    fr: 'Ou créer une nouvelle matière (optionnel)',
                  })}
                </label>
                <input
                  type="text"
                  value={customDiscipline}
                  onChange={(e) => setCustomDiscipline(e.target.value)}
                  placeholder={L({
                    pt: 'ex: Microeconomia II',
                    en: 'e.g. Microeconomics II',
                    fr: 'ex. Microéconomie II',
                  })}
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
                    accept=".pdf,.txt,.md,.xlsx,.xlsm,.xls,.csv,.pptx,application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroenabled.12,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.presentationml.presentation"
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
                    {L({
                      pt: 'Arrasta os teus ficheiros para aqui',
                      en: 'Drag and drop your files here',
                      fr: 'Glissez et déposez vos fichiers ici',
                    })}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: `Suporta PDF (.pdf), Excel (.xlsx, .xlsm, .xls, .csv), PowerPoint (.pptx) e Texto (.txt) até ${MAX_CLIENT_UPLOAD_MB} MB por ficheiro.`,
                      en: `Supports PDF (.pdf), Excel (.xlsx, .xlsm, .xls, .csv), PowerPoint (.pptx), and Text (.txt) up to ${MAX_CLIENT_UPLOAD_MB} MB per file.`,
                      fr: `Prend en charge PDF (.pdf), Excel (.xlsx, .xlsm, .xls, .csv), PowerPoint (.pptx) et Texte (.txt) jusqu’à ${MAX_CLIENT_UPLOAD_MB} Mo par fichier.`,
                    })}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] shadow-2xs hover:bg-[var(--color-bg-container)] cursor-pointer"
                    >
                      <CloudUpload className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                      <span>
                        {L({
                          pt: 'Escolher ficheiros do computador',
                          en: 'Choose files from computer',
                          fr: 'Choisir des fichiers sur l’ordinateur',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceMode('pasted')}
                      className="text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-action-primary)] cursor-pointer"
                    >
                      {L({
                        pt: 'ou cola texto directamente',
                        en: 'or paste text directly',
                        fr: 'ou collez du texte directement',
                      })}
                    </button>
                  </div>
                  <p className="mt-4 text-[11px] leading-relaxed text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Carrega apenas materiais de estudo pessoais ou para os quais tenhas autorização de utilização. ',
                      en: 'Upload only personal study materials or files you are authorized to use. ',
                      fr: 'Importez uniquement des supports d’étude personnels ou pour lesquels vous disposez d’une autorisation. ',
                    })}
                    <a
                      href="/legal/copyright"
                      onClick={(e) => {
                        e.preventDefault();
                        openLegalDocument('copyright');
                      }}
                      className="font-medium text-[var(--color-text-secondary)] underline hover:text-[var(--color-action-primary)]"
                    >
                      {L({
                        pt: 'Política de Direitos de Autor',
                        en: 'Copyright Policy',
                        fr: 'Politique de Droits d’Auteur',
                      })}
                    </a>
                  </p>
                </div>

                {uploadProgress && (
                  <div className="rounded-xl border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-subtle)] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[var(--color-text-primary)]">
                        {uploadProgress.filename}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--color-action-primary)] tabular-nums">
                        {uploadProgress.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-bg-container)]">
                      <div
                        className="h-full rounded-full bg-[var(--color-action-primary)] transition-all duration-200"
                        style={{ width: `${Math.max(4, Math.min(100, uploadProgress.percent))}%` }}
                      />
                    </div>
                    <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {uploadProgress.phase === 'reading'
                        ? L({
                            pt: 'A preparar cópia segura em memória...',
                            en: 'Preparing secure in-memory snapshot...',
                            fr: 'Préparation de la copie sécurisée en mémoire...',
                          })
                        : uploadProgress.phase === 'uploading'
                          ? L({
                              pt: `Envio segmentado em curso (${uploadProgress.uploadedChunks ?? 0}/${uploadProgress.totalChunks ?? 1} blocos com recuperação automática)`,
                              en: `Chunked upload in progress (${uploadProgress.uploadedChunks ?? 0}/${uploadProgress.totalChunks ?? 1} chunks with automatic retry)`,
                              fr: `Envoi segmenté en cours (${uploadProgress.uploadedChunks ?? 0}/${uploadProgress.totalChunks ?? 1} blocs avec reprise automatique)`,
                            })
                          : L({
                              pt: 'A validar integridade, extrair texto e indexar na Smart Library...',
                              en: 'Validating integrity, extracting text, and indexing in Smart Library...',
                              fr: 'Validation d’intégrité, extraction du texte et indexation dans la Smart Library...',
                            })}
                    </p>
                  </div>
                )}

                {uploadErrors.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-status-error)]">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                          {L({
                            pt: 'Diagnóstico de falha na importação',
                            en: 'Import failure diagnostics',
                            fr: 'Diagnostic d’échec d’importation',
                          })}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUploadErrors([])}
                        aria-label={L({
                          pt: 'Fechar aviso de erro',
                          en: 'Dismiss error notice',
                          fr: 'Fermer l’avis d’erreur',
                        })}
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
                      {L({
                        pt: 'FICHEIROS CARREGADOS (FILA DE INGESTÃO)',
                        en: 'STAGED FILES (INGESTION QUEUE)',
                        fr: 'FICHIERS PRÉPARÉS (FILE D’INGESTION)',
                      })}
                    </span>
                    <span className="font-semibold text-[var(--color-action-primary)]">
                      {validQueue.length}{' '}
                      {validQueue.length === 1
                        ? L({ pt: 'Item Pronto', en: 'Item Ready', fr: 'Élément prêt' })
                        : L({ pt: 'Itens Prontos', en: 'Items Ready', fr: 'Éléments prêts' })}
                    </span>
                  </div>

                  {queuedFiles.length === 0 ? (
                    <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-4 py-3 text-xs text-[var(--color-text-muted)]">
                      {L({
                        pt: 'Nenhum ficheiro em fila. Seleccione um PDF, Excel, PowerPoint ou TXT acima para iniciar.',
                        en: 'No files queued. Select a PDF, Excel, PowerPoint, or TXT file above to start.',
                        fr: 'Aucun fichier en attente. Sélectionnez un PDF, Excel, PowerPoint ou TXT ci-dessus pour commencer.',
                      })}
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
                                {formatBytes(item.file.size, locale)} ·{' '}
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
                            aria-label={L({
                              pt: `Remover ${item.file.name}`,
                              en: `Remove ${item.file.name}`,
                              fr: `Retirer ${item.file.name}`,
                            })}
                            onClick={() => removeQueued(item.id)}
                            className="rounded-lg p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)] cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Optional Error-State Test Toggle */}
                  <label className="flex items-center gap-2 pt-1 text-[11px] text-[var(--color-text-muted)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={simulateError}
                      onChange={(e) => setSimulateError(e.target.checked)}
                      className="rounded accent-[var(--color-action-primary)]"
                    />
                    <span>
                      {L({
                        pt: 'Simular erro na Etapa 02 (para validar o estado de erro e o botão Reprocessar)',
                        en: 'Simulate Stage 02 error (to verify error handling and Reprocess action)',
                        fr: 'Simuler une erreur à l’étape 02 (pour tester la gestion d’erreur et le bouton Retraiter)',
                      })}
                    </span>
                  </label>
                </div>
              </>
            ) : (
              /* Pasted Text Mode */
              <div className="space-y-3">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                    {L({ pt: 'Título do apontamento', en: 'Note title', fr: 'Titre de la note' })}
                  </label>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder={L({
                      pt: 'ex: Resumo — Capítulo 3: Elasticidade e Procura',
                      en: 'e.g. Summary — Chapter 3: Elasticity and Demand',
                      fr: 'ex. Résumé — Chapitre 3 : Élasticité et demande',
                    })}
                    className="h-10 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                    {L({ pt: 'Conteúdo de texto', en: 'Text content', fr: 'Contenu texte' })}
                  </label>
                  <textarea
                    rows={7}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder={L({
                      pt: 'Cole aqui os seus apontamentos de aula, resumo ou excerto bibliográfico...',
                      en: 'Paste your lecture notes, summary, or bibliographic excerpt here...',
                      fr: 'Collez ici vos notes de cours, résumé ou extrait bibliographique...',
                    })}
                    className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 text-sm leading-relaxed text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none resize-y"
                  />
                </div>
              </div>
            )}

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-4">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                <Lock className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                {L({
                  pt: 'Isolamento privado por conta · Validação SHA-256',
                  en: 'Private account isolation · SHA-256 validation',
                  fr: 'Isolation privée par compte · Validation SHA-256',
                })}
              </span>

              <button
                type="button"
                disabled={isProcessing}
                onClick={handleProcessDocuments}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-dark)] px-5 text-xs font-semibold text-[var(--color-action-dark-text)] shadow-sm hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {isProcessing
                    ? processingLabel ||
                      L({ pt: 'A processar...', en: 'Processing...', fr: 'Traitement...' })
                    : sourceMode === 'document'
                      ? L({
                          pt: 'Processar fontes com a Kudula',
                          en: 'Process sources with Kudula',
                          fr: 'Traiter les sources avec Kudula',
                        })
                      : L({
                          pt: 'Guardar apontamento na Biblioteca',
                          en: 'Save note to Library',
                          fr: 'Enregistrer la note dans la bibliothèque',
                        })}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right 5-col Deep Navy Extraction Capabilities Card */}
          <div className="lg:col-span-5 rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white shadow-sm flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {L({
                    pt: 'CAPACIDADES DE EXTRACÇÃO',
                    en: 'EXTRACTION CAPABILITIES',
                    fr: 'CAPACITÉS D’EXTRACTION',
                  })}
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#39B8FD]">
                  STUDIO F3
                </span>
              </div>

              <h3 className="mt-3 text-xl font-bold text-white">
                {L({
                  pt: 'O que a Kudula extrai e prepara',
                  en: 'What Kudula extracts and prepares',
                  fr: 'Ce que Kudula extrait et prépare',
                })}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {L({
                  pt: 'Cada PDF, folha Excel, apresentação PowerPoint ou ficheiro TXT passa por validação estrutural, extracção textual real e armazenamento persistente na tua biblioteca privada.',
                  en: 'Every PDF, Excel workbook, PowerPoint deck, or TXT file goes through structural validation, real text extraction, and persistent storage in your private library.',
                  fr: 'Chaque PDF, classeur Excel, présentation PowerPoint ou fichier TXT passe par une validation structurelle, une extraction réelle et un stockage persistant dans votre bibliothèque privée.',
                })}
              </p>

              <ul className="mt-5 space-y-3.5">
                {[
                  {
                    title: L({
                      pt: 'Texto integral e paginação de documentos PDF',
                      en: 'Full text and pagination for PDF documents',
                      fr: 'Texte intégral et pagination des documents PDF',
                    }),
                    sub: L({
                      pt: 'Extracção directa da camada textual e leitura multimodal assistida de slides.',
                      en: 'Direct text-layer extraction plus assisted multimodal reading for image slides.',
                      fr: 'Extraction directe de la couche texte et lecture multimodale assistée des diapositives.',
                    }),
                  },
                  {
                    title: L({
                      pt: 'Folhas e tabelas de Excel (.xlsx, .xls, .csv)',
                      en: 'Excel sheets and tables (.xlsx, .xls, .csv)',
                      fr: 'Feuilles et tableaux Excel (.xlsx, .xls, .csv)',
                    }),
                    sub: L({
                      pt: 'Conversão estruturada folha a folha com cabeçalhos e linhas pesquisáveis pelo Tutor Kudu.',
                      en: 'Structured sheet-by-sheet conversion with headers and rows searchable by Tutor Kudu.',
                      fr: 'Conversion structurée feuille par feuille avec en-têtes et lignes consultables par Tuteur Kudu.',
                    }),
                  },
                  {
                    title: L({
                      pt: 'Diapositivos e notas de PowerPoint (.pptx)',
                      en: 'PowerPoint slides and speaker notes (.pptx)',
                      fr: 'Diapositives et notes PowerPoint (.pptx)',
                    }),
                    sub: L({
                      pt: 'Extracção ordenada por diapositivo, títulos e notas do orador prontas para resumo.',
                      en: 'Ordered extraction by slide, titles, and speaker notes ready for summarization.',
                      fr: 'Extraction ordonnée par diapositive, titres et notes du présentateur prêts à être résumés.',
                    }),
                  },
                  {
                    title: L({
                      pt: 'Assinatura de integridade SHA-256 & normalização TXT',
                      en: 'SHA-256 integrity signature & TXT normalization',
                      fr: 'Signature d’intégrité SHA-256 et normalisation TXT',
                    }),
                    sub: L({
                      pt: 'Validação de cabeçalhos binários e protecção contra ficheiros inválidos.',
                      en: 'Binary header validation and protection against corrupted or invalid files.',
                      fr: 'Validation des en-têtes binaires et protection contre les fichiers invalides.',
                    }),
                  },
                  {
                    title: L({
                      pt: 'Integração imediata com Tutor RAG, Resumo e Modo Ouvir',
                      en: 'Immediate integration with RAG Tutor, Summary, and Listen Mode',
                      fr: 'Intégration immédiate avec Tuteur RAG, Résumé et Mode Écoute',
                    }),
                    sub: L({
                      pt: 'Abre qualquer documento importado directamente no Learning Studio.',
                      en: 'Open any imported document directly inside Learning Studio.',
                      fr: 'Ouvrez tout document importé directement dans le Learning Studio.',
                    }),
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
              <span>
                {L({
                  pt: 'PDF, TXT, Excel e PowerPoint activos · Áudio/Vídeo na próxima fase',
                  en: 'PDF, TXT, Excel, and PowerPoint active · Audio/Video in next phase',
                  fr: 'PDF, TXT, Excel et PowerPoint actifs · Audio/Vidéo à la prochaine phase',
                })}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* PASSO 3: 6-Stage Processing Pipeline Visualizer */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              {L({ pt: 'Passo 3', en: 'Step 3', fr: 'Étape 3' })}
            </span>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Pipeline de Processamento',
                en: 'Processing Pipeline',
                fr: 'Pipeline de traitement',
              })}
            </h2>
            <span className="text-xs text-[var(--color-text-muted)]">
              {L({
                pt: '(as 6 etapas de cada fonte)',
                en: '(the 6 stages for each source)',
                fr: '(les 6 étapes pour chaque source)',
              })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {lastProcessedDoc && (
              <span className="font-mono text-[11px] text-[var(--color-text-secondary)]">
                {L({ pt: 'Último:', en: 'Latest:', fr: 'Dernier :' })}{' '}
                <strong className="text-[var(--color-text-primary)]">{lastProcessedDoc.title}</strong>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
              <RefreshCw className={`h-3 w-3 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>
                {L({
                  pt: `Etapas: ${completedStepsCount} / 6`,
                  en: `Stages: ${completedStepsCount} / 6`,
                  fr: `Étapes : ${completedStepsCount} / 6`,
                })}
              </span>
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
                    <span className="text-[var(--color-text-muted)]">
                      {L({ pt: `Etapa 0${stage.step}`, en: `Stage 0${stage.step}`, fr: `Étape 0${stage.step}` })}
                    </span>
                    {isDone && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-action-primary)]">
                        <CheckCircle2 className="h-3 w-3" />
                        100%
                      </span>
                    )}
                    {isActive && (
                      <span className="font-semibold text-[var(--color-action-primary)]">
                        {L({ pt: 'Em curso', en: 'Running', fr: 'En cours' })}
                      </span>
                    )}
                    {isFailed && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-status-error)]">
                        <AlertTriangle className="h-3 w-3" />
                        {L({ pt: 'Falhou', en: 'Failed', fr: 'Échec' })}
                      </span>
                    )}
                    {stage.status === 'pending' && (
                      <span className="text-[var(--color-text-muted)]">
                        {L({ pt: 'A aguardar', en: 'Pending', fr: 'En attente' })}
                      </span>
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
                    {stage.detail || L({ pt: 'Pendente', en: 'Pending', fr: 'En attente' })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Immediate Result Banner */}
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
                    <p
                      className={`${
                        doc.status === 'failed' ? 'break-words leading-relaxed' : 'truncate'
                      } text-[11px] text-[var(--color-text-secondary)]`}
                    >
                      {doc.status === 'failed'
                        ? doc.errorMessage
                        : `${formatNumber(doc.wordCount, locale)} ${L({
                            pt: 'palavras extraídas',
                            en: 'words extracted',
                            fr: 'mots extraits',
                          })} · ${
                            doc.pipeline?.[1]?.detail?.includes('segundo plano')
                              ? doc.pipeline[1].detail
                              : L({
                                  pt: 'Guardado permanentemente na Biblioteca',
                                  en: 'Permanently saved to Library',
                                  fr: 'Enregistré durablement dans la bibliothèque',
                                })
                          }`}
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
                      <span>
                        {L({ pt: 'Reprocessar agora', en: 'Reprocess now', fr: 'Retraiter maintenant' })}
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openDocumentReader(doc.id)}
                        className="rounded-lg bg-[var(--color-action-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-90 cursor-pointer"
                      >
                        {L({ pt: 'Abrir Leitor', en: 'Open Reader', fr: 'Ouvrir le lecteur' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('library')}
                        className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
                      >
                        {L({ pt: 'Ver na Biblioteca', en: 'View in Library', fr: 'Voir dans la bibliothèque' })}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* PASSO 4: Estuda de todas as formas */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              {t('import.step4')}
            </span>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              {t('import.step4Title')}
            </h2>
            <span className="text-xs text-[var(--color-text-muted)]">
              {t('import.step4Sub')}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {(() => {
            const latestReadyDoc =
              (lastProcessedDoc?.status === 'ready' ? lastProcessedDoc : null) ??
              batchResults.find((d) => d.status === 'ready') ??
              documents.find((d) => d.status === 'ready') ??
              null;

            const launchStudioDestination = (
              tab: 'reading' | 'overview' | 'summary' | 'listen',
              openTutor = false,
            ) => {
              if (latestReadyDoc) {
                openDocumentInStudio(latestReadyDoc.id, { tab, openTutor });
              } else {
                setStudioTab(tab);
                if (openTutor) setTutorDockState('expanded');
                navigate('studio');
              }
            };

            return [
              {
                title: t('import.dest.reading'),
                desc: L({
                  pt: 'Leitura directa do texto extraído com notas marginais e progresso guardado.',
                  en: 'Direct reading of extracted text with margin notes and saved progress.',
                  fr: 'Lecture directe du texte extrait avec notes marginales et progression enregistrée.',
                }),
                cta: t('import.dest.readingCta'),
                active: true,
                onClick: () =>
                  latestReadyDoc
                    ? openDocumentInStudio(latestReadyDoc.id, { tab: 'reading', openTutor: false })
                    : navigate('library'),
                icon: <BookOpen className="h-4 w-4" />,
              },
              {
                title: t('import.dest.studio'),
                desc: L({
                  pt: 'Organização de fontes, análise crítica, grafos e tarefas do workspace.',
                  en: 'Source organization, critical analysis, graphs, and workspace tasks.',
                  fr: 'Organisation des sources, analyse critique, graphes et tâches de l’espace.',
                }),
                cta: t('import.dest.studioCta'),
                active: true,
                onClick: () => launchStudioDestination('overview', false),
                icon: <Layers className="h-4 w-4" />,
              },
              {
                title: t('import.dest.tutorRag'),
                desc: L({
                  pt: 'Perguntas em tempo real com citação directa nas tuas fontes.',
                  en: 'Real-time questions with direct citations grounded in your sources.',
                  fr: 'Questions en temps réel avec citations directes ancrées dans vos sources.',
                }),
                cta: t('import.dest.tutorRagCta'),
                active: true,
                onClick: () => launchStudioDestination('reading', true),
                icon: <Sparkles className="h-4 w-4" />,
              },
              {
                title: t('import.dest.summary'),
                desc: L({
                  pt: 'Em 1 minuto, Essencial e Detalhado com rastreio por página.',
                  en: '1-Minute, Essential, and Detailed summaries with page tracking.',
                  fr: 'Résumés En 1 minute, Essentiel et Détaillé avec suivi par page.',
                }),
                cta: t('import.dest.summaryCta'),
                active: true,
                onClick: () => launchStudioDestination('summary', false),
                icon: <FileText className="h-4 w-4" />,
              },
              {
                title: t('import.dest.audio'),
                desc: L({
                  pt: 'Vozes naturais no teu idioma com teleprompter e pausas socráticas.',
                  en: 'Natural voices in your language with teleprompter and Socratic pauses.',
                  fr: 'Voix naturelles dans votre langue avec téléprompteur et pauses socratiques.',
                }),
                cta: t('import.dest.audioCta'),
                active: true,
                onClick: () => launchStudioDestination('listen', false),
                icon: <Headphones className="h-4 w-4" />,
              },
              {
                title: t('import.dest.quizzes'),
                desc: L({
                  pt: 'Validação conceptual calibrada com medição de certeza.',
                  en: 'Calibrated concept checks with confidence measurement.',
                  fr: 'Validation conceptuelle calibrée avec mesure de certitude.',
                }),
                cta: t('import.dest.phaseF5'),
                active: false,
                icon: <CheckCircle2 className="h-4 w-4" />,
              },
              {
                title: t('import.dest.fsrs'),
                desc: L({
                  pt: 'Repetição espaçada inteligente por disciplina.',
                  en: 'Smart spaced repetition organized by subject.',
                  fr: 'Répétition espacée intelligente par matière.',
                }),
                cta: t('import.dest.phaseF5'),
                active: false,
                icon: <StickyNote className="h-4 w-4" />,
              },
            ];
          })().map((dest) => (
            <div
              key={dest.title}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                dest.active
                  ? 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-action-primary)]/60'
                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/55 opacity-75'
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
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer text-left"
                >
                  <span>{dest.cta}</span>
                  <ArrowRight className="h-3 w-3 shrink-0" />
                </button>
              ) : (
                <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                  {dest.cta}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Bottom 2-Col Info Callouts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5 flex items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
                {L({
                  pt: 'Organização por Cadeira',
                  en: 'Subject Organization',
                  fr: 'Organisation par matière',
                })}
              </p>
              <h3 className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Junta PDFs e apontamentos no mesmo espaço',
                  en: 'Combine PDFs and notes in one space',
                  fr: 'Regroupez PDF et notes dans un même espace',
                })}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Agrupa o manual oficial em PDF com os teus apontamentos em texto (.txt) na mesma disciplina para pesquisar tudo num só lugar.',
                  en: 'Group your official PDF handbook together with your text notes (.txt) under the same subject to search everything in one place.',
                  fr: 'Regroupez votre manuel officiel PDF et vos notes texte (.txt) sous la même matière pour tout rechercher au même endroit.',
                })}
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
                {L({
                  pt: 'E se o ficheiro PDF estiver protegido ou corrompido?',
                  en: 'What if a PDF file is protected or corrupted?',
                  fr: 'Et si un fichier PDF est protégé ou corrompu ?',
                })}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'A Kudula regista exactamente em que etapa ocorreu o problema sem perder o ficheiro, permitindo reprocessar ou substituir sem bloquear a tua biblioteca.',
                  en: 'Kudula logs the exact stage where the issue occurred without losing your file, allowing you to reprocess or replace it without blocking your library.',
                  fr: 'Kudula indique précisément à quelle étape le problème s’est produit sans perdre le fichier, vous permettant de le retraiter ou le remplacer sans bloquer votre bibliothèque.',
                })}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
