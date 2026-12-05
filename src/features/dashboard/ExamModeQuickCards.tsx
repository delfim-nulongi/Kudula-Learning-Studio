import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  FileCheck2,
  FileText,
  GraduationCap,
  ListChecks,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { ExamModeKind } from '@/src/types/contracts';

interface ExamCardDefinition {
  mode: ExamModeKind;
  title: string;
  subtitle: string;
  tag: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  iconBgClass: string;
}

/**
 * Bloco 1 — Motor de Estudo Rápido (Modo Exame)
 * Compact 3-card quick-launch strip on the Dashboard with quick base-document selector
 * and dedicated Exam Paper cross-referencing flow (pasted text or 2nd PDF from library).
 */
export function ExamModeQuickCards() {
  const { documents, navigate, openExamModeInStudio, locale, pushToast } = useApp();
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);

  const readyDocs = useMemo(
    () => documents.filter((doc) => doc.status === 'ready'),
    [documents],
  );

  const [selectedMode, setSelectedMode] = useState<ExamModeKind | null>(null);
  const [baseDocId, setBaseDocId] = useState<string>('');
  const [examInputMethod, setExamInputMethod] = useState<'paste' | 'pdf'>('paste');
  const [examQuestionsText, setExamQuestionsText] = useState('');
  const [examDocId, setExamDocId] = useState('');

  // Pre-select the most recent ready document whenever the modal opens
  useEffect(() => {
    if (!selectedMode) return;
    if (!baseDocId || !readyDocs.some((d) => d.id === baseDocId)) {
      setBaseDocId(readyDocs[0]?.id ?? '');
    }
  }, [selectedMode, baseDocId, readyDocs]);

  // Ensure examDocId never collides with baseDocId
  const alternativeExamDocs = useMemo(
    () => readyDocs.filter((d) => d.id !== baseDocId),
    [readyDocs, baseDocId],
  );

  useEffect(() => {
    if (examDocId && examDocId === baseDocId) {
      setExamDocId(alternativeExamDocs[0]?.id ?? '');
    }
  }, [baseDocId, examDocId, alternativeExamDocs]);

  useEffect(() => {
    if (!selectedMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMode(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedMode]);

  const cards: ExamCardDefinition[] = [
    {
      mode: 'solve_exam',
      title: L({
        pt: 'Resolver Enunciado Anterior',
        en: 'Solve Past Exam Paper',
        fr: 'Résoudre une Épreuve Antérieure',
      }),
      subtitle: L({
        pt: 'Cruza a tua sebenta com perguntas de provas passadas e obtém respostas citadas.',
        en: 'Cross-reference your notes with past exam questions and get cited answers.',
        fr: 'Croisez votre cours avec des sujets passés et obtenez des réponses citées.',
      }),
      tag: L({ pt: 'Enunciado + Sebenta', en: 'Exam + Notes', fr: 'Sujet + Cours' }),
      icon: FileCheck2,
      accentClass: 'hover:border-[var(--color-action-primary)]',
      iconBgClass: 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]',
    },
    {
      mode: 'qa_20',
      title: L({
        pt: 'Gerar Questionário P&R',
        en: 'Generate 20 Q&A Guide',
        fr: 'Générer 20 Questions & Réponses',
      }),
      subtitle: L({
        pt: 'Cria 20 perguntas prováveis com respostas diretas a partir da matéria.',
        en: 'Creates 20 likely exam questions with concise direct answers from your material.',
        fr: 'Crée 20 questions probables avec réponses directes issues de la matière.',
      }),
      tag: L({ pt: '20 P&R Diretas', en: '20 Direct Q&A', fr: '20 Q&R Directes' }),
      icon: ListChecks,
      accentClass: 'hover:border-[var(--color-action-primary)]',
      iconBgClass: 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]',
    },
    {
      mode: 'revision_sheet',
      title: L({
        pt: 'Folha de Revisão de Véspera',
        en: 'Last-Minute Revision Sheet',
        fr: 'Fiche de Révision de Veille',
      }),
      subtitle: L({
        pt: 'Condensa o capítulo numa folha seca de conceitos e fórmulas essenciais.',
        en: 'Condenses the chapter into a dense 1-page sheet of core concepts and formulas.',
        fr: 'Condense le chapitre en une fiche dense de concepts et formules clés.',
      }),
      tag: L({ pt: 'Resumo Ultra-Denso', en: 'Ultra-Dense Sheet', fr: 'Fiche Ultra-Dense' }),
      icon: Zap,
      accentClass: 'hover:border-[var(--color-action-primary)]',
      iconBgClass: 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]',
    },
  ];

  const activeCard = cards.find((c) => c.mode === selectedMode) ?? null;

  const handleOpenCard = (mode: ExamModeKind) => {
    setSelectedMode(mode);
    setBaseDocId(readyDocs[0]?.id ?? '');
    setExamInputMethod('paste');
    setExamQuestionsText('');
    setExamDocId(readyDocs[1]?.id ?? '');
  };

  const handleLaunchExamMode = () => {
    if (!selectedMode) return;
    if (!baseDocId) {
      pushToast({
        tone: 'warning',
        title: L({
          pt: 'Escolhe uma sebenta base',
          en: 'Choose a base document',
          fr: 'Choisissez un document de base',
        }),
        description: L({
          pt: 'Carrega ou seleciona um documento PDF, TXT ou DOCX pronto na tua biblioteca.',
          en: 'Upload or select a ready PDF, TXT, or DOCX document from your library.',
          fr: 'Importez ou sélectionnez un document PDF, TXT ou DOCX prêt.',
        }),
      });
      return;
    }

    if (selectedMode === 'solve_exam') {
      const hasPasted = examInputMethod === 'paste' && examQuestionsText.trim().length >= 6;
      const hasPdf = examInputMethod === 'pdf' && Boolean(examDocId);
      if (!hasPasted && !hasPdf) {
        pushToast({
          tone: 'warning',
          title: L({
            pt: 'Indica o enunciado da prova',
            en: 'Provide the exam questions',
            fr: 'Indiquez le sujet de l’épreuve',
          }),
          description:
            examInputMethod === 'paste'
              ? L({
                  pt: 'Cola as perguntas do enunciado anterior na caixa de texto antes de continuar.',
                  en: 'Paste the past exam questions in the text box before continuing.',
                  fr: 'Collez les questions de l’épreuve avant de continuer.',
                })
              : L({
                  pt: 'Seleciona um segundo documento de enunciado já carregado na biblioteca.',
                  en: 'Select a second exam document already uploaded in your library.',
                  fr: 'Sélectionnez un second document d’épreuve dans votre bibliothèque.',
                }),
        });
        return;
      }
    }

    const payload = {
      mode: selectedMode,
      documentId: baseDocId,
      examDocumentId:
        selectedMode === 'solve_exam' && examInputMethod === 'pdf' ? examDocId : undefined,
      examQuestionsText:
        selectedMode === 'solve_exam' && examInputMethod === 'paste'
          ? examQuestionsText.trim()
          : undefined,
      autoRun: true,
    };

    setSelectedMode(null);
    openExamModeInStudio(payload);
  };

  return (
    <>
      <section
        aria-label={L({
          pt: 'Modo Exame — Preparação Rápida',
          en: 'Exam Mode — Fast Preparation',
          fr: 'Mode Examen — Préparation Rapide',
        })}
        className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-5 shadow-xs space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-navy)] text-[#39B8FD]">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-tight text-[var(--color-text-primary)]">
                {L({
                  pt: 'Modo Exame — Preparação Rápida',
                  en: 'Exam Mode — Quick Preparation',
                  fr: 'Mode Examen — Préparation Rapide',
                })}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Atalhos guiados com citações [C1] da tua sebenta e exportação em PDF Leve.',
                  en: 'Guided study shortcuts with [C1] source citations and lightweight PDF export.',
                  fr: 'Raccourcis guidés avec citations [C1] et export PDF léger hors-ligne.',
                })}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-bg-subtle)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
            <span>
              {readyDocs.length > 0
                ? L({
                    pt: `${formatNumber(readyDocs.length, locale)} ${readyDocs.length === 1 ? 'sebenta pronta' : 'sebentas prontas'}`,
                    en: `${formatNumber(readyDocs.length, locale)} ${readyDocs.length === 1 ? 'source ready' : 'sources ready'}`,
                    fr: `${formatNumber(readyDocs.length, locale)} ${readyDocs.length === 1 ? 'source prête' : 'sources prêtes'}`,
                  })
                : L({ pt: 'Carrega a 1.ª sebenta', en: 'Upload 1st source', fr: 'Importer 1re source' })}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.mode}
                type="button"
                onClick={() => handleOpenCard(card.mode)}
                className={`group flex flex-col justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-left transition-all hover:bg-[var(--color-bg-canvas)] hover:shadow-xs cursor-pointer ${card.accentClass}`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconBgClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-md bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                      {card.tag}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--color-text-primary)] group-hover:text-[var(--color-action-primary)] transition-colors">
                      {card.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                      {card.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--color-border-default)] pt-2.5 text-xs font-semibold text-[var(--color-action-primary)]">
                  <span>
                    {L({
                      pt: 'Preparar agora',
                      en: 'Start now',
                      fr: 'Préparer maintenant',
                    })}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Document Selector Modal */}
      {selectedMode && activeCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-mode-selector-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedMode(null);
          }}
        >
          <div className="my-auto w-full max-w-xl rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 bg-[var(--color-bg-navy)] px-5 py-4 text-white">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#39B8FD]">
                  <activeCard.icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#7DD3FC]">
                    {L({ pt: 'MODO EXAME · ATALHO RÁPIDO', en: 'EXAM MODE · QUICK LAUNCH', fr: 'MODE EXAMEN · ACCÈS RAPIDE' })}
                  </p>
                  <h3 id="exam-mode-selector-title" className="mt-0.5 text-base font-bold text-white">
                    {activeCard.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    {L({
                      pt: 'Escolhe o documento base ou carrega um novo',
                      en: 'Choose the base document or upload a new one',
                      fr: 'Choisissez le document de base ou importez-en un nouveau',
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMode(null)}
                aria-label={L({ pt: 'Fechar seletor', en: 'Close selector', fr: 'Fermer' })}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Step 1: Select Base Sebenta */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: '1. Sebenta ou documento base (PDF, TXT ou DOCX)',
                      en: '1. Base study document (PDF, TXT, or DOCX)',
                      fr: '1. Document de base (PDF, TXT ou DOCX)',
                    })}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMode(null);
                      navigate('import');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] transition-colors cursor-pointer"
                  >
                    <Upload className="h-3 w-3" />
                    <span>{L({ pt: 'Carregar novo', en: 'Upload new', fr: 'Importer nouveau' })}</span>
                  </button>
                </div>

                {readyDocs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-5 text-center space-y-3">
                    <FileText className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {L({
                          pt: 'Ainda não tens nenhuma sebenta carregada',
                          en: 'No ready documents in your library yet',
                          fr: 'Aucun document prêt dans votre bibliothèque',
                        })}
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Carrega um ficheiro PDF, TXT ou DOCX para activar o Modo Exame com citações [C1].',
                          en: 'Upload a PDF, TXT, or DOCX file to activate Exam Mode with [C1] citations.',
                          fr: 'Importez un PDF, TXT ou DOCX pour activer le Mode Examen.',
                        })}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setSelectedMode(null);
                        navigate('import');
                      }}
                    >
                      {L({ pt: 'Carregar sebenta agora', en: 'Upload document now', fr: 'Importer maintenant' })}
                    </Button>
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {readyDocs.map((doc) => {
                      const isSelected = doc.id === baseDocId;
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setBaseDocId(doc.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                              : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-border-strong)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText
                              className={`h-4 w-4 shrink-0 ${
                                isSelected
                                  ? 'text-[var(--color-action-primary)]'
                                  : 'text-[var(--color-text-muted)]'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                                {doc.title}
                              </p>
                              <p className="truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                                {doc.format.toUpperCase()} · {doc.discipline} · {formatNumber(doc.wordCount, locale)}{' '}
                                {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
                              </p>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-action-primary)] text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Step 2 (Only for Mode 1 — Resolver Enunciado Anterior): Paste questions OR pick 2nd PDF */}
              {selectedMode === 'solve_exam' && readyDocs.length > 0 && (
                <div className="space-y-2.5 border-t border-[var(--color-border-default)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--color-text-primary)]">
                      {L({
                        pt: '2. Perguntas do Enunciado Anterior',
                        en: '2. Past Exam Paper Questions',
                        fr: '2. Questions de l’Épreuve Antérieure',
                      })}
                    </label>
                    <div className="inline-flex rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setExamInputMethod('paste')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          examInputMethod === 'paste'
                            ? 'bg-[var(--color-bg-navy)] text-white'
                            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        <ClipboardPaste className="h-3 w-3" />
                        <span>{L({ pt: 'Colar texto', en: 'Paste text', fr: 'Coller texte' })}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExamInputMethod('pdf');
                          if (!examDocId && alternativeExamDocs[0]) {
                            setExamDocId(alternativeExamDocs[0].id);
                          }
                        }}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          examInputMethod === 'pdf'
                            ? 'bg-[var(--color-bg-navy)] text-white'
                            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        <FileText className="h-3 w-3" />
                        <span>{L({ pt: '2.º PDF da Biblioteca', en: '2nd Library PDF', fr: '2e PDF Bibliothèque' })}</span>
                      </button>
                    </div>
                  </div>

                  {examInputMethod === 'paste' ? (
                    <div className="space-y-1.5">
                      <textarea
                        rows={5}
                        value={examQuestionsText}
                        onChange={(e) => setExamQuestionsText(e.target.value)}
                        placeholder={L({
                          pt: 'Cola aqui as perguntas da prova ou frequência anterior (ex.:\n1. Define o conceito de...\n2. Distingue A de B segundo o capítulo 3...\n3. Calcula / explica...)',
                          en: 'Paste the past exam questions here...',
                          fr: 'Collez ici les questions de l’épreuve précédente...',
                        })}
                        className="w-full resize-y rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {L({
                          pt: 'O Tutor Kudu responde de forma direta com citações [C1] da sebenta e assinala se algum tópico não constar no documento.',
                          en: 'Tutor Kudu answers directly with [C1] citations from your notes and flags uncovered topics.',
                          fr: 'Le Tuteur Kudu répond directement avec citations [C1] et signale les sujets absents du cours.',
                        })}
                      </p>
                    </div>
                  ) : alternativeExamDocs.length === 0 ? (
                    <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-xs text-[var(--color-text-secondary)] space-y-2">
                      <p>
                        {L({
                          pt: 'Precisas de ter pelo menos 2 documentos na biblioteca para cruzar um PDF de enunciado com a sebenta base. Podes colar o texto das perguntas acima ou carregar o PDF do enunciado.',
                          en: 'You need at least 2 library documents to cross-reference an exam PDF with your base notes. You can paste the questions or upload the exam PDF.',
                          fr: 'Vous avez besoin d’au moins 2 documents pour croiser un PDF d’épreuve avec le cours.',
                        })}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMode(null);
                          navigate('import');
                        }}
                        className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{L({ pt: 'Carregar PDF do enunciado', en: 'Upload exam PDF', fr: 'Importer le PDF de l’épreuve' })}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <select
                        value={examDocId}
                        onChange={(e) => setExamDocId(e.target.value)}
                        className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2.5 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      >
                        <option value="">
                          {L({
                            pt: '— Seleciona o documento de enunciado —',
                            en: '— Select the exam document —',
                            fr: '— Sélectionnez le document d’épreuve —',
                          })}
                        </option>
                        {alternativeExamDocs.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.title} ({doc.format.toUpperCase()})
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {L({
                          pt: 'O Tutor Kudu extrai as questões deste ficheiro e resolve-as cruzando exclusivamente com a sebenta principal.',
                          en: 'Tutor Kudu extracts questions from this file and solves them using strictly your base notes.',
                          fr: 'Le Tuteur Kudu extrait les questions et les résout à partir du cours principal.',
                        })}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setSelectedMode(null)}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
              </button>
              <Button
                variant="primary"
                size="sm"
                disabled={readyDocs.length === 0 || !baseDocId}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                onClick={handleLaunchExamMode}
              >
                {L({
                  pt: 'Abrir no Reading Workspace',
                  en: 'Open in Reading Workspace',
                  fr: 'Ouvrir dans le Reading Workspace',
                })}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
