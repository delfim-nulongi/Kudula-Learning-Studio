import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { ErrorState, LoadingSkeleton } from '@/src/components/ui/States';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { formatDateTime, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  CareerHorizon,
  CareerHubOverview,
  CareerRoadmapScreenSpec,
  CompetencyCategory,
} from '@/src/types/contracts';

type CareerSectionTab = 'foundation' | 'competencies' | 'roadmap';
type WaveFilter = 'all' | CareerRoadmapScreenSpec['wave'];

export function CareerHubView() {
  const { user, locale, navigate, openDocumentInStudio, pushToast } = useApp();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const horizonOptions: Array<{ value: CareerHorizon; label: string; hint: string }> = [
    {
      value: 'exploring',
      label: L({ pt: 'A explorar caminhos', en: 'Exploring paths', fr: 'Explorer des pistes' }),
      hint: L({
        pt: 'Descoberta de áreas e afinidades',
        en: 'Discovering fields and affinities',
        fr: "Découverte de domaines et d'affinités",
      }),
    },
    {
      value: '12_months',
      label: L({ pt: 'Próximos 12 meses', en: 'Next 12 months', fr: '12 prochains mois' }),
      hint: L({
        pt: 'Consolidação prática e foco próximo',
        en: 'Practical consolidation and near-term focus',
        fr: 'Consolidation pratique et cap proche',
      }),
    },
    {
      value: '3_years',
      label: L({ pt: 'Horizonte 3 anos', en: '3-year horizon', fr: 'Horizon 3 ans' }),
      hint: L({
        pt: 'Construção progressiva de especialização',
        en: 'Progressive mastery and specialization',
        fr: 'Construction progressive de spécialisation',
      }),
    },
    {
      value: 'career_transition',
      label: L({ pt: 'Transição de área', en: 'Career transition', fr: 'Reconversion' }),
      hint: L({
        pt: 'Mudança estruturada de função ou domínio',
        en: 'Structured shift in role or domain',
        fr: 'Changement structuré de rôle ou de domaine',
      }),
    },
  ];

  const categoryLabels: Record<CompetencyCategory, string> = {
    domain: L({ pt: 'Domínio / Área', en: 'Domain / Field', fr: 'Domaine / Champ' }),
    technical: L({ pt: 'Técnica', en: 'Technical', fr: 'Technique' }),
    analytical: L({ pt: 'Analítica', en: 'Analytical', fr: 'Analytique' }),
    communication: L({ pt: 'Comunicação', en: 'Communication', fr: 'Communication' }),
    leadership: L({ pt: 'Liderança & Gestão', en: 'Leadership & Management', fr: 'Leadership & Gestion' }),
  };

  const phasePrepTimeline = [
    {
      phase: 'F1',
      status: L({ pt: 'Activo agora', en: 'Active now', fr: 'Actif maintenant' }),
      active: true,
      title: L({
        pt: 'Contexto, Interesses e Objectivos (Opcional)',
        en: 'Context, Interests & Goals (Optional)',
        fr: 'Contexte, intérêts et objectifs (Optionnel)',
      }),
      detail: L({
        pt: 'Recolha leve e opcional de contexto académico/profissional, interesses e metas sem sobrecarregar o MVP.',
        en: 'Lightweight optional capture of academic/professional context, interests, and goals without bloating the MVP.',
        fr: 'Collecte légère et optionnelle du contexte académique/professionnel, des intérêts et des objectifs sans alourdir le MVP.',
      }),
    },
    {
      phase: 'F2',
      status: L({ pt: 'Activo agora', en: 'Active now', fr: 'Actif maintenant' }),
      active: true,
      title: L({
        pt: 'Smart Library + Learning Studio como Fonte de Evidência',
        en: 'Smart Library + Learning Studio as Evidence Source',
        fr: 'Smart Library + Learning Studio comme source de preuves',
      }),
      detail: L({
        pt: 'Documentos lidos, artefactos guardados, citações RAG verificadas e lições concluídas já ficam ligados à conta.',
        en: 'Read documents, saved artifacts, verified RAG citations, and completed lessons are already linked to your account.',
        fr: 'Documents lus, artefacts enregistrés, citations RAG vérifiées et leçons terminées sont déjà liés à votre compte.',
      }),
    },
    {
      phase: 'F4',
      status: L({
        pt: 'Planeado · MVP Pedagógico',
        en: 'Planned · Pedagogical MVP',
        fr: 'Planifié · MVP Pédagogique',
      }),
      active: false,
      title: L({
        pt: 'Course Builder & Actividades Associadas a Competências',
        en: 'Course Builder & Competency-Linked Activities',
        fr: 'Course Builder & Activités liées aux compétences',
      }),
      detail: L({
        pt: 'Cada curso e exercício criado no Learning Studio passará a mapear directamente competências do modelo MICK.',
        en: 'Every course and exercise created in Learning Studio will directly map to MICK competency models.',
        fr: 'Chaque cours et exercice créé dans le Learning Studio sera relié directement au modèle de compétences MICK.',
      }),
    },
    {
      phase: 'F5',
      status: L({
        pt: 'Planeado · Learning Intelligence 2.0',
        en: 'Planned · Learning Intelligence 2.0',
        fr: 'Planifié · Learning Intelligence 2.0',
      }),
      active: false,
      title: L({
        pt: 'Smart Revision, Quizzes e IKC (Evidência de Domínio)',
        en: 'Smart Revision, Quizzes & IKC (Mastery Evidence)',
        fr: 'Révision intelligente, Quiz et IKC (Preuve de maîtrise)',
      }),
      detail: L({
        pt: 'A evolução real em flashcards, quizzes e Índice de Conhecimento Kudula (IKC) alimentará o perfil de competências.',
        en: 'Real progress in flashcards, quizzes, and the Kudula Knowledge Index (IKC) will feed your competency profile.',
        fr: "L'évolution réelle dans les fiches, quiz et l'Indice de Connaissance Kudula (IKC) alimentera le profil de compétences.",
      }),
    },
    {
      phase: 'F6',
      status: L({
        pt: 'Planeado · Institutional & Community 3.0',
        en: 'Planned · Institutional & Community 3.0',
        fr: 'Planifié · Institutionnel & Communauté 3.0',
      }),
      active: false,
      title: L({
        pt: 'Ecossistema Institucional e Necessidades de Parceiros',
        en: 'Institutional Ecosystem & Partner Needs',
        fr: 'Écosystème institutionnel et besoins des partenaires',
      }),
      detail: L({
        pt: 'Exploração de requisitos de universidades e empresas sem desviar o foco do estudante/profissional individual.',
        en: 'Exploring university and employer requirements without losing focus on individual learners and professionals.',
        fr: "Exploration des exigences des universités et entreprises sans perdre l'accent sur l'apprenant individuel.",
      }),
    },
    {
      phase: 'F7',
      status: L({
        pt: 'Lançamento Career & Sovereign 4.0+',
        en: 'Career & Sovereign 4.0+ Launch',
        fr: 'Lancement Career & Sovereign 4.0+',
      }),
      active: false,
      title: L({
        pt: 'Career Hub Completo (MICK, Rotas, Credenciais & Entrevistas)',
        en: 'Full Career Hub (MICK, Pathways, Credentials & Interviews)',
        fr: 'Career Hub complet (MICK, Parcours, Crédentiels & Entretiens)',
      }),
      detail: L({
        pt: 'Arranque por orientação profissional e percursos (Onda 1); credenciais verificáveis e candidaturas apenas com parceiros reais.',
        en: 'Starts with career guidance and pathways (Wave 1); verifiable credentials and applications roll out only with real partners.',
        fr: "Démarre par l'orientation et les parcours (Vague 1) ; crédentiels vérifiables et candidatures uniquement avec de vrais partenaires.",
      }),
    },
  ];

  const [overview, setOverview] = useState<CareerHubOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<CareerSectionTab>('foundation');
  const [waveFilter, setWaveFilter] = useState<WaveFilter>('all');

  const [currentRoleOrStage, setCurrentRoleOrStage] = useState('');
  const [targetRoleOrDirection, setTargetRoleOrDirection] = useState('');
  const [horizon, setHorizon] = useState<CareerHorizon>('exploring');
  const [careerInterests, setCareerInterests] = useState<string[]>([]);
  const [newInterest, setNewInterest] = useState('');
  const [futureSelfNote, setFutureSelfNote] = useState('');

  const [newCompName, setNewCompName] = useState('');
  const [newCompCategory, setNewCompCategory] = useState<CompetencyCategory>('domain');
  const [newCompDiscipline, setNewCompDiscipline] = useState('');

  const hydrateFromOverview = useCallback((data: CareerHubOverview) => {
    setOverview(data);
    setCurrentRoleOrStage(data.profile.currentRoleOrStage);
    setTargetRoleOrDirection(data.profile.targetRoleOrDirection);
    setHorizon(data.profile.horizon);
    setCareerInterests(data.profile.careerInterests);
    setFutureSelfNote(data.profile.futureSelfNote);
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await kudulaApi.getCareerOverview();
      hydrateFromOverview(res.data);
    } catch (err) {
      setLoadError(
        getReadableApiError(
          err,
          pickLocale(locale, {
            pt: 'Não foi possível carregar a base arquitectural do Career Hub.',
            en: 'Could not load the Career Hub architectural foundation.',
            fr: 'Impossible de charger la base architecturale du Career Hub.',
          }),
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [hydrateFromOverview, locale]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveFoundation = async () => {
    setSaving(true);
    try {
      const res = await kudulaApi.updateCareerProfile({
        currentRoleOrStage,
        targetRoleOrDirection,
        horizon,
        careerInterests,
        futureSelfNote,
      });
      hydrateFromOverview(res.data);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Base de carreira guardada',
          en: 'Career foundation saved',
          fr: 'Base de carrière enregistrée',
        }),
        description: L({
          pt: 'Os teus objectivos e interesses foram persistidos na conta e ficam prontos para as fases F4–F7.',
          en: 'Your goals and interests were saved to your account and are ready for Phases F4–F7.',
          fr: 'Vos objectifs et intérêts ont été enregistrés sur votre compte et sont prêts pour les phases F4–F7.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar base de carreira',
          en: 'Error saving career foundation',
          fr: "Erreur lors de l'enregistrement",
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddInterest = () => {
    const cleaned = newInterest.trim();
    if (!cleaned) return;
    if (careerInterests.some((i) => i.toLowerCase() === cleaned.toLowerCase())) {
      setNewInterest('');
      return;
    }
    if (careerInterests.length >= 12) {
      pushToast({
        tone: 'warning',
        title: L({
          pt: 'Limite de interesses atingido',
          en: 'Interest limit reached',
          fr: "Limite d'intérêts atteinte",
        }),
        description: L({
          pt: 'Podes registar até 12 áreas de interesse prioritárias.',
          en: 'You can save up to 12 priority areas of interest.',
          fr: "Vous pouvez enregistrer jusqu'à 12 domaines d'intérêt prioritaires.",
        }),
      });
      return;
    }
    setCareerInterests((prev) => [...prev, cleaned]);
    setNewInterest('');
  };

  const handleRemoveInterest = (label: string) => {
    setCareerInterests((prev) => prev.filter((item) => item !== label));
  };

  const handleAddCompetency = async () => {
    const cleanedName = newCompName.trim();
    if (cleanedName.length < 2 || !overview) return;

    const existingList = overview.profile.priorityCompetencies;
    if (existingList.length >= 12) {
      pushToast({
        tone: 'warning',
        title: L({
          pt: 'Limite de competências-semente atingido',
          en: 'Competency seed limit reached',
          fr: 'Limite de compétences atteinte',
        }),
        description: L({
          pt: 'Podes mapear até 12 competências prioritárias nesta base.',
          en: 'You can map up to 12 priority competencies in this foundation.',
          fr: "Vous pouvez cartographier jusqu'à 12 compétences prioritaires.",
        }),
      });
      return;
    }

    const linkedDisciplines = newCompDiscipline
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const res = await kudulaApi.updateCareerProfile({
        priorityCompetencies: [
          ...existingList.map((c) => ({
            id: c.id,
            name: c.name,
            category: c.category,
            linkedDisciplines: c.linkedDisciplines,
            notes: c.notes,
          })),
          {
            name: cleanedName,
            category: newCompCategory,
            linkedDisciplines: linkedDisciplines.length > 0 ? linkedDisciplines : [cleanedName],
          },
        ],
      });
      hydrateFromOverview(res.data);
      setNewCompName('');
      setNewCompDiscipline('');
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Competência adicionada à semente MICK',
          en: 'Competency added to MICK seed',
          fr: 'Compétence ajoutée au socle MICK',
        }),
        description: L({
          pt: `"${cleanedName}" já está ligada ao teu mapa de evidências reais.`,
          en: `"${cleanedName}" is now linked to your real evidence map.`,
          fr: `« ${cleanedName} » est désormais liée à votre carte de preuves réelles.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao adicionar competência',
          en: 'Error adding competency',
          fr: "Erreur lors de l'ajout de la compétence",
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveCompetency = async (compId: string) => {
    if (!overview) return;
    setSaving(true);
    try {
      const remaining = overview.profile.priorityCompetencies
        .filter((c) => c.id !== compId)
        .map((c) => ({
          id: c.id,
          name: c.name,
          category: c.category,
          linkedDisciplines: c.linkedDisciplines,
          notes: c.notes,
        }));
      const res = await kudulaApi.updateCareerProfile({ priorityCompetencies: remaining });
      hydrateFromOverview(res.data);
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Competência removida',
          en: 'Competency removed',
          fr: 'Compétence retirée',
        }),
        description: L({
          pt: 'O teu mapa inicial de competências foi actualizado.',
          en: 'Your initial competency map was updated.',
          fr: 'Votre carte initiale de compétences a été mise à jour.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao remover competência',
          en: 'Error removing competency',
          fr: 'Erreur lors de la suppression',
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredScreens = useMemo(() => {
    if (!overview) return [];
    if (waveFilter === 'all') return overview.f7Screens;
    return overview.f7Screens.filter((s) => s.wave === waveFilter);
  }, [overview, waveFilter]);

  if (loading) {
    return (
      <div className="space-y-4 py-6">
        <LoadingSkeleton rows={4} />
        <LoadingSkeleton rows={3} />
      </div>
    );
  }

  if (loadError || !overview) {
    return (
      <div className="py-12">
        <ErrorState
          title={L({
            pt: 'Falha ao abrir o Career Hub',
            en: 'Failed to open Career Hub',
            fr: "Échec d'ouverture du Career Hub",
          })}
          description={
            loadError ||
            L({
              pt: 'Erro inesperado ao carregar dados.',
              en: 'Unexpected error loading data.',
              fr: 'Erreur inattendue lors du chargement des données.',
            })
          }
          onRetry={() => void loadOverview()}
        />
      </div>
    );
  }

  const isMinorSafe = overview.minorSafeFraming;
  const totalEvidence =
    overview.evidenceSummary.readyDocuments +
    overview.evidenceSummary.savedArtifacts +
    overview.evidenceSummary.completedLessons;

  const profileTypeLabel =
    user?.profileType === 'general_education'
      ? L({ pt: 'Ensino Geral', en: 'General Education', fr: 'Enseignement général' })
      : user?.profileType === 'autodidact'
        ? L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' })
        : user?.profileType === 'professional'
          ? L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' })
          : L({ pt: 'Universitário', en: 'University', fr: 'Universitaire' });

  return (
    <div className="space-y-6 pb-8">
      {/* Header Banner — Honest Roadmap Positioning + Strategic Mission */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-bg-navy)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                <Compass className="h-3 w-3 text-[var(--color-accent-cyan-soft)]" />
                {L({
                  pt: 'FASE F7 · BASE ARQUITECTURAL PREPARADA',
                  en: 'PHASE F7 · ARCHITECTURAL FOUNDATION READY',
                  fr: 'PHASE F7 · BASE ARCHITECTURALE PRÊTE',
                })}
              </span>
              {isMinorSafe && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-status-success)]/30 bg-[var(--color-status-success-bg)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--color-status-success)]">
                  <ShieldCheck className="h-3 w-3" />
                  {L({
                    pt: 'Modo Seguro · Orientação Vocacional',
                    en: 'Safe Mode · Academic & Vocational Guidance',
                    fr: 'Mode sécurisé · Orientation académique',
                  })}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {isMinorSafe
                ? L({
                    pt: 'Orientação Vocacional & Futuro Académico',
                    en: 'Academic & Vocational Guidance',
                    fr: 'Orientation scolaire & avenir académique',
                  })
                : L({
                    pt: 'Career Hub — Arquitectura de Competências e Percursos',
                    en: 'Career Hub — Competency & Pathway Architecture',
                    fr: 'Career Hub — Architecture des compétences et parcours',
                  })}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {isMinorSafe
                ? L({
                    pt: 'A experiência completa do Career Hub será lançada na Fase F7. Desde já, podes registar opcionalmente os teus interesses e ver como os documentos e estudos que fazes no Learning Studio constroem a base do teu percurso académico futuro.',
                    en: 'The full Career Hub experience launches in Phase F7. Starting now, you can optionally record your interests and see how your documents and Learning Studio sessions build your future academic pathway.',
                    fr: "L'expérience complète du Career Hub sera lancée en Phase F7. Dès aujourd'hui, vous pouvez enregistrer vos intérêts et voir comment vos études dans le Learning Studio construisent votre parcours académique.",
                  })
                : L({
                    pt: 'O Career Hub entra em pleno na Fase F7 (Career & Sovereign 4.0+), após consolidarmos aprendizagem activa (F4), evidências/IKC (F5) e ecossistema institucional (F6). Esta base já recolhe opcionalmente o teu contexto, mapeia competências-semente e agrega evidências reais do Learning Studio — sem recriar dados mais tarde.',
                    en: 'Career Hub launches in full in Phase F7 (Career & Sovereign 4.0+), after active learning (F4), mastery evidence/IKC (F5), and institutional partnerships (F6). This foundation already collects your optional context, maps seed competencies, and aggregates real Learning Studio evidence.',
                    fr: "Le Career Hub s'ouvrira pleinement en Phase F7 (Career & Sovereign 4.0+), après l'apprentissage actif (F4), les preuves/IKC (F5) et l'écosystème institutionnel (F6). Cette base recueille déjà votre contexte, cartographie vos compétences clés et agrège vos preuves réelles du Learning Studio.",
                  })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => navigate('import')}
            >
              {L({ pt: 'Importar Fontes', en: 'Import Sources', fr: 'Importer des sources' })}
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Layers className="h-3.5 w-3.5" />}
              onClick={() => navigate('studio')}
            >
              {L({
                pt: 'Estudar no Learning Studio',
                en: 'Study in Learning Studio',
                fr: 'Étudier dans le Learning Studio',
              })}
            </Button>
          </div>
        </div>

        {/* Real Evidence Snapshot Strip */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 border-t border-[var(--color-border-default)]">
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({ pt: 'Fontes Prontas (F1)', en: 'Ready Sources (F1)', fr: 'Sources prêtes (F1)' })}
            </p>
            <p className="mt-1 text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
              {overview.evidenceSummary.readyDocuments}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {L({
                pt: `${overview.evidenceSummary.mappedDisciplines.length} área(s) activas`,
                en: `${overview.evidenceSummary.mappedDisciplines.length} active domain(s)`,
                fr: `${overview.evidenceSummary.mappedDisciplines.length} domaine(s) actif(s)`,
              })}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'Evidências Studio (F2)',
                en: 'Studio Evidence (F2)',
                fr: 'Preuves Studio (F2)',
              })}
            </p>
            <p className="mt-1 text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
              {overview.evidenceSummary.savedArtifacts + overview.evidenceSummary.completedLessons}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {L({
                pt: `${overview.evidenceSummary.savedArtifacts} artefacto(s) · ${overview.evidenceSummary.completedLessons} lição(ões)`,
                en: `${overview.evidenceSummary.savedArtifacts} artifact(s) · ${overview.evidenceSummary.completedLessons} lesson(s)`,
                fr: `${overview.evidenceSummary.savedArtifacts} artefact(s) · ${overview.evidenceSummary.completedLessons} leçon(s)`,
              })}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'Competências-Semente',
                en: 'Seed Competencies',
                fr: 'Compétences clés',
              })}
            </p>
            <p className="mt-1 text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
              {overview.profile.priorityCompetencies.length}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {L({
                pt: 'Contrato MICK preparado',
                en: 'MICK contract ready',
                fr: 'Contrat MICK prêt',
              })}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({ pt: 'Índice IKC & Badges', en: 'IKC Index & Badges', fr: 'Indice IKC & Badges' })}
            </p>
            <p className="mt-1 text-sm font-bold text-[var(--color-action-primary)]">
              F5 (IKC) · F7 (Badges)
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {L({
                pt: 'Sem pontuações simuladas',
                en: 'No simulated scores',
                fr: 'Aucun score simulé',
              })}
            </p>
          </div>
        </div>
      </section>

      {/* Strategic Value Chain */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Ligação Estratégica da Kudula: do Estudo às Oportunidades',
                en: 'Kudula Strategic Chain: From Study to Opportunities',
                fr: "Chaîne stratégique Kudula : de l'étude aux opportunités",
              })}
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'O Career Hub não é um módulo isolado: transforma o conhecimento e as evidências construídas no Learning Studio em orientação e provas reais de competência.',
                en: 'Career Hub is not an isolated module: it turns knowledge and real evidence built in Learning Studio into guidance and verified competency proof.',
                fr: "Le Career Hub n'est pas un module isolé : il transforme les connaissances et preuves créées dans le Learning Studio en orientation et preuves réelles de compétence.",
              })}
            </p>
          </div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            {L({
              pt: 'Fluxo progressivo F1 → F7',
              en: 'Progressive flow F1 → F7',
              fr: 'Flux progressif F1 → F7',
            })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-2.5">
          {overview.chainStages.map((stage) => {
            const isActive = stage.status === 'active';
            const isBuilding = stage.status === 'building';
            return (
              <div
                key={stage.id}
                className={`relative rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                  isActive
                    ? 'border-[var(--color-action-primary)]/40 bg-[var(--color-bg-container)]/40'
                    : isBuilding
                      ? 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]'
                      : 'border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                        isActive
                          ? 'bg-[var(--color-action-primary)] text-white'
                          : isBuilding
                            ? 'bg-[var(--color-bg-navy)] text-white'
                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)] border border-[var(--color-border-default)]'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <span
                      className={`font-mono text-[9px] font-semibold uppercase tracking-wider ${
                        isActive
                          ? 'text-[var(--color-action-primary)]'
                          : isBuilding
                            ? 'text-[var(--color-text-primary)]'
                            : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {stage.phaseRange}
                    </span>
                  </div>

                  <p className="text-xs font-bold text-[var(--color-text-primary)]">{stage.title}</p>
                  <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    {stage.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-[var(--color-border-default)]/70">
                  <p className="font-mono text-[10px] font-semibold text-[var(--color-text-primary)] truncate">
                    {stage.realMetricLabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border-default)] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('foundation')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'foundation'
              ? 'bg-[var(--color-bg-navy)] text-white'
              : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Target className="h-3.5 w-3.5" />
          <span>
            {L({
              pt: '1. Perfil & Metas (Activo F1/F2)',
              en: '1. Profile & Goals (Active F1/F2)',
              fr: '1. Profil & Objectifs (Actif F1/F2)',
            })}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('competencies')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'competencies'
              ? 'bg-[var(--color-bg-navy)] text-white'
              : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          <span>
            {L({
              pt: `2. Competências & Evidências (${overview.profile.priorityCompetencies.length} · ${totalEvidence})`,
              en: `2. Competencies & Evidence (${overview.profile.priorityCompetencies.length} · ${totalEvidence})`,
              fr: `2. Compétences & Preuves (${overview.profile.priorityCompetencies.length} · ${totalEvidence})`,
            })}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('roadmap')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'roadmap'
              ? 'bg-[var(--color-bg-navy)] text-white'
              : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" />
          <span>
            {L({
              pt: '3. Arquitectura F7 (13 Ecrãs SCR-127..141)',
              en: '3. F7 Architecture (13 Screens SCR-127..141)',
              fr: '3. Architecture F7 (13 écrans SCR-127..141)',
            })}
          </span>
        </button>
      </div>

      {/* TAB 1: Optional F1/F2 Context, Interests & Future Self Seed */}
      {activeTab === 'foundation' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  {isMinorSafe
                    ? L({
                        pt: 'Contexto Escolar & Interesses Vocacionais (Opcional)',
                        en: 'School Context & Academic Interests (Optional)',
                        fr: 'Contexte scolaire & intérêts académiques (Optionnel)',
                      })
                    : L({
                        pt: 'Contexto Académico / Profissional & Direcção (Opcional)',
                        en: 'Academic / Professional Context & Direction (Optional)',
                        fr: 'Contexte académique / professionnel & cap (Optionnel)',
                      })}
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Estes dados opcionais ficam guardados na tua conta e alimentam automaticamente os futuros módulos de orientação (F4–F7) sem teres de preencher tudo de novo.',
                    en: 'These optional details are saved to your account and automatically feed future guidance modules (F4–F7) without re-entering anything.',
                    fr: 'Ces données optionnelles sont enregistrées sur votre compte et alimentent automatiquement les futurs modules d’orientation (F4–F7).',
                  })}
                </p>
              </div>
              <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                {L({ pt: 'Perfil:', en: 'Profile:', fr: 'Profil :' })} {profileTypeLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {isMinorSafe
                    ? L({
                        pt: 'Ano escolar / Área actual',
                        en: 'Current grade / track',
                        fr: 'Classe / Filière actuelle',
                      })
                    : L({
                        pt: 'Contexto académico ou função actual',
                        en: 'Current academic context or role',
                        fr: 'Contexte académique ou poste actuel',
                      })}
                </span>
                <input
                  type="text"
                  value={currentRoleOrStage}
                  onChange={(e) => setCurrentRoleOrStage(e.target.value)}
                  maxLength={160}
                  placeholder={
                    isMinorSafe
                      ? L({
                          pt: 'Ex.: 11.ª Classe · Ciências Físicas e Biológicas',
                          en: 'e.g., Grade 11 · Physical & Biological Sciences',
                          fr: 'Ex. : Première · Sciences physiques et biologiques',
                        })
                      : L({
                          pt: 'Ex.: Estudante de Engenharia Informática / Analista Financeiro',
                          en: 'e.g., Computer Engineering Student / Financial Analyst',
                          fr: 'Ex. : Étudiant en génie informatique / Analyste financier',
                        })
                  }
                  className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {isMinorSafe
                    ? L({
                        pt: 'Curso ou área futura que gostarias de explorar',
                        en: 'Future degree or field you would like to explore',
                        fr: "Filière ou domaine futur que vous aimeriez explorer",
                      })
                    : L({
                        pt: 'Direcção profissional ou papel-alvo',
                        en: 'Target career direction or role',
                        fr: 'Direction professionnelle ou rôle cible',
                      })}
                </span>
                <input
                  type="text"
                  value={targetRoleOrDirection}
                  onChange={(e) => setTargetRoleOrDirection(e.target.value)}
                  maxLength={160}
                  placeholder={
                    isMinorSafe
                      ? L({
                          pt: 'Ex.: Medicina, Engenharia Civil, Economia ou Ainda a explorar',
                          en: 'e.g., Medicine, Civil Engineering, Economics, or Still exploring',
                          fr: 'Ex. : Médecine, Génie civil, Économie ou En exploration',
                        })
                      : L({
                          pt: 'Ex.: Engenheiro de Dados, Gestor de Risco, Docente Universitário',
                          en: 'e.g., Data Engineer, Risk Manager, University Lecturer',
                          fr: 'Ex. : Ingénieur données, Gestionnaire de risques, Enseignant-chercheur',
                        })
                  }
                  className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </label>
            </div>

            {/* Horizon selector */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Horizonte de evolução',
                  en: 'Growth horizon',
                  fr: "Horizon d'évolution",
                })}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {horizonOptions.map((opt) => {
                  const selected = horizon === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setHorizon(opt.value)}
                      className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]/60'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interests tags */}
            <div className="space-y-2.5">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Áreas de interesse (sincronizadas com o teu onboarding)',
                  en: 'Areas of interest (synced with your onboarding)',
                  fr: "Domaines d'intérêt (synchronisés avec votre intégration)",
                })}
              </span>
              <div className="flex flex-wrap gap-2">
                {careerInterests.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)]"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveInterest(item)}
                      aria-label={L({
                        pt: `Remover interesse ${item}`,
                        en: `Remove interest ${item}`,
                        fr: `Retirer l'intérêt ${item}`,
                      })}
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-status-error)] cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {careerInterests.length === 0 && (
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Nenhum interesse registado ainda. Adiciona áreas abaixo se desejares.',
                      en: 'No interests added yet. Add areas below if you wish.',
                      fr: "Aucun intérêt enregistré pour l'instant. Ajoutez des domaines ci-dessous si vous le souhaitez.",
                    })}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddInterest();
                    }
                  }}
                  maxLength={80}
                  placeholder={L({
                    pt: 'Adicionar área de interesse (ex.: Inteligência Artificial, Finanças, Saúde Pública)...',
                    en: 'Add area of interest (e.g., Artificial Intelligence, Finance, Public Health)...',
                    fr: "Ajouter un domaine d'intérêt (ex. : Intelligence Artificielle, Finance, Santé publique)...",
                  })}
                  className="flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddInterest}
                >
                  {L({ pt: 'Adicionar', en: 'Add', fr: 'Ajouter' })}
                </Button>
              </div>
            </div>

            {/* Future Self Note Seed */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Nota «Future Self» — Objectivo de médio/longo prazo (opcional)',
                    en: '“Future Self” Note — Medium/long-term goal (optional)',
                    fr: 'Note « Future Self » — Objectif à moyen/long terme (optionnel)',
                  })}
                </span>
                <span className="font-mono text-[10px] text-[var(--color-action-primary)]">
                  {L({
                    pt: 'Semente para SCR-129 & SCR-130 (F7)',
                    en: 'Seed for SCR-129 & SCR-130 (F7)',
                    fr: 'Socle pour SCR-129 & SCR-130 (F7)',
                  })}
                </span>
              </div>
              <textarea
                rows={4}
                value={futureSelfNote}
                onChange={(e) => setFutureSelfNote(e.target.value)}
                maxLength={1000}
                placeholder={
                  isMinorSafe
                    ? L({
                        pt: 'Escreve o que gostarias de dominar ou alcançar nos próximos anos de estudo...',
                        en: 'Write what you would like to master or achieve in your upcoming years of study...',
                        fr: "Décrivez ce que vous aimeriez maîtriser ou accomplir durant vos prochaines années d'études...",
                      })
                    : L({
                        pt: 'Descreve que competências queres consolidar e que tipo de problemas profissionais queres resolver nos próximos 1 a 3 anos...',
                        en: 'Describe which competencies you want to strengthen and what professional problems you aim to solve over the next 1 to 3 years...',
                        fr: 'Décrivez quelles compétences vous souhaitez consolider et quels défis professionnels résoudre dans les 1 à 3 prochaines années...',
                      })
                }
                className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none resize-y"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border-default)]">
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {L({ pt: 'Última actualização:', en: 'Last updated:', fr: 'Dernière mise à jour :' })}{' '}
                {formatDateTime(overview.profile.updatedAt, locale)}
              </span>
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                leftIcon={<Save className="h-3.5 w-3.5" />}
                onClick={() => void handleSaveFoundation()}
              >
                {L({
                  pt: 'Guardar Base de Carreira',
                  en: 'Save Career Foundation',
                  fr: 'Enregistrer la base de carrière',
                })}
              </Button>
            </div>
          </div>

          {/* Right Column: Progressive Preparation Strategy */}
          <aside className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Preparação Progressiva sem Desviar do MVP',
                  en: 'Progressive Readiness Without MVP Bloat',
                  fr: 'Préparation progressive sans alourdir le MVP',
                })}
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {L({
                pt: 'Em vez de lançar recomendações genéricas sem base real, cada fase da Kudula alimenta os contratos deste Career Hub de forma incremental:',
                en: 'Instead of generic recommendations without real grounding, each Kudula phase incrementally enriches these Career Hub contracts:',
                fr: 'Plutôt que des recommandations génériques sans fondement réel, chaque phase de Kudula enrichit progressivement ce Career Hub :',
              })}
            </p>

            <ol className="space-y-3">
              {phasePrepTimeline.map((step) => (
                <li
                  key={step.phase}
                  className={`rounded-xl border p-3 ${
                    step.active
                      ? 'border-[var(--color-action-primary)]/35 bg-[var(--color-bg-container)]/40'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[var(--color-text-primary)]">
                      {L({
                        pt: `Fase ${step.phase}`,
                        en: `Phase ${step.phase}`,
                        fr: `Phase ${step.phase}`,
                      })}
                    </span>
                    <span
                      className={`font-mono text-[9px] font-semibold uppercase tracking-wider ${
                        step.active
                          ? 'text-[var(--color-action-primary)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {step.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[var(--color-text-primary)]">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    {step.detail}
                  </p>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      )}

      {/* TAB 2: Competency Seed (MICK Contract) + Live Learning Evidence */}
      {activeTab === 'competencies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Competency Seeds */}
          <div className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Competências-Semente (Contrato MICK · F4/F5/F7)',
                    en: 'Seed Competencies (MICK Contract · F4/F5/F7)',
                    fr: 'Compétences clés (Contrat MICK · F4/F5/F7)',
                  })}
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Cada competência cruza automaticamente com as fontes e artefactos reais do teu Learning Studio. A validação formal e pontuação IKC entram nas fases F4 e F5.',
                    en: 'Each competency automatically cross-references real sources and artifacts from your Learning Studio. Formal validation and IKC scoring arrive in Phases F4 and F5.',
                    fr: 'Chaque compétence se relie automatiquement aux sources et artefacts réels de votre Learning Studio. La validation formelle et le score IKC arrivent en F4 et F5.',
                  })}
                </p>
              </div>
              <span className="rounded-md bg-[var(--color-bg-subtle)] border border-[var(--color-border-default)] px-2 py-1 font-mono text-[10px] font-semibold text-[var(--color-text-muted)]">
                {L({
                  pt: `${overview.competencyReadiness.length} / 12 mapeadas`,
                  en: `${overview.competencyReadiness.length} / 12 mapped`,
                  fr: `${overview.competencyReadiness.length} / 12 cartographiées`,
                })}
              </span>
            </div>

            {/* Add competency form */}
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Adicionar nova competência ao teu mapa',
                  en: 'Add a new competency to your map',
                  fr: 'Ajouter une nouvelle compétence à votre carte',
                })}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  maxLength={100}
                  placeholder={L({
                    pt: 'Nome da competência (ex.: Análise Financeira)',
                    en: 'Competency name (e.g., Financial Analysis)',
                    fr: 'Nom de la compétence (ex. : Analyse financière)',
                  })}
                  className="sm:col-span-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <select
                  value={newCompCategory}
                  onChange={(e) => setNewCompCategory(e.target.value as CompetencyCategory)}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {(Object.keys(categoryLabels) as CompetencyCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {categoryLabels[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newCompDiscipline}
                  onChange={(e) => setNewCompDiscipline(e.target.value)}
                  maxLength={120}
                  placeholder={L({
                    pt: 'Disciplinas/fontes relacionadas separadas por vírgula (opcional)',
                    en: 'Related subjects/sources separated by commas (optional)',
                    fr: 'Disciplines/sources liées séparées par virgule (optionnel)',
                  })}
                  className="flex-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  disabled={newCompName.trim().length < 2}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => void handleAddCompetency()}
                >
                  {L({
                    pt: 'Mapear Competência',
                    en: 'Map Competency',
                    fr: 'Cartographier',
                  })}
                </Button>
              </div>
            </div>

            {/* Competency cards */}
            <div className="space-y-2.5">
              {overview.competencyReadiness.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] p-6 text-center">
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Ainda não tens competências mapeadas.',
                      en: 'You have not mapped any competencies yet.',
                      fr: "Vous n'avez encore cartographié aucune compétence.",
                    })}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Adiciona acima 2 ou 3 competências-alvo para ligar ao teu estudo actual.',
                      en: 'Add 2 or 3 target competencies above to link with your current studies.',
                      fr: 'Ajoutez ci-dessus 2 ou 3 compétences cibles à relier à vos études actuelles.',
                    })}
                  </p>
                </div>
              ) : (
                overview.competencyReadiness.map((item) => (
                  <div
                    key={item.competency.id}
                    className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[var(--color-text-primary)]">
                            {item.competency.name}
                          </p>
                          <span className="rounded-md bg-[var(--color-bg-subtle)] border border-[var(--color-border-default)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                            {categoryLabels[item.competency.category]}
                          </span>
                          <span className="rounded-md bg-[var(--color-bg-container)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                            {item.realEvidenceCount}{' '}
                            {item.realEvidenceCount === 1
                              ? L({ pt: 'evidência real', en: 'real evidence', fr: 'preuve réelle' })
                              : L({ pt: 'evidências reais', en: 'real evidences', fr: 'preuves réelles' })}
                          </span>
                        </div>
                        {item.competency.linkedDisciplines.length > 0 && (
                          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                            {L({
                              pt: 'Disciplinas ligadas:',
                              en: 'Linked subjects:',
                              fr: 'Disciplines liées :',
                            })}{' '}
                            {item.competency.linkedDisciplines.join(' · ')}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleRemoveCompetency(item.competency.id)}
                        aria-label={L({
                          pt: `Remover competência ${item.competency.name}`,
                          en: `Remove competency ${item.competency.name}`,
                          fr: `Supprimer la compétence ${item.competency.name}`,
                        })}
                        className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-status-error-bg)] hover:text-[var(--color-status-error)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {item.matchedSourceTitles.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {item.matchedSourceTitles.map((src) => (
                          <span
                            key={src}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)]"
                          >
                            <CheckCircle2 className="h-3 w-3 text-[var(--color-status-success)] shrink-0" />
                            <span className="truncate max-w-[220px]">{src}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {L({
                          pt: 'Ainda sem documentos ou artefactos associados — importa fontes ou cria um artefacto no Learning Studio nesta área.',
                          en: 'No linked documents or artifacts yet — import sources or create an artifact in Learning Studio in this field.',
                          fr: 'Aucun document ou artefact associé — importez des sources ou créez un artefact dans le Learning Studio dans ce domaine.',
                        })}
                      </p>
                    )}

                    <p className="font-mono text-[10px] text-[var(--color-text-muted)] pt-1 border-t border-[var(--color-border-default)]/60">
                      {L({
                        pt: 'Próxima evolução:',
                        en: 'Next unlock:',
                        fr: 'Prochaine étape :',
                      })}{' '}
                      {item.nextPhaseUnlock}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Live Evidence Stream from F1/F2 */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Evidências Reais Recolhidas (F1–F2)',
                    en: 'Real Evidence Collected (F1–F2)',
                    fr: 'Preuves réelles recueillies (F1–F2)',
                  })}
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Registos reais da tua biblioteca e do Learning Studio que servirão de base às evidências verificadas na F5.',
                    en: 'Real records from your library and Learning Studio that will form the basis of verified evidence in F5.',
                    fr: 'Enregistrements réels de votre bibliothèque et du Learning Studio servant de socle aux preuves vérifiées en F5.',
                  })}
                </p>
              </div>
            </div>

            {overview.evidenceSignals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-6 text-center space-y-3">
                <GraduationCap className="mx-auto h-7 w-7 text-[var(--color-action-primary)]" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Ainda sem evidências de estudo registadas',
                      en: 'No study evidence recorded yet',
                      fr: "Aucune preuve d'étude enregistrée",
                    })}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Importa um PDF/TXT na Smart Library ou guarda o primeiro artefacto/lição no Learning Studio para começar a construir a tua base de evidências.',
                      en: 'Import a PDF/TXT into Smart Library or save your first artifact/lesson in Learning Studio to begin building your evidence base.',
                      fr: 'Importez un PDF/TXT dans la Smart Library ou sauvegardez votre premier artefact/leçon dans le Learning Studio pour constituer vos preuves.',
                    })}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <Button variant="secondary" size="sm" onClick={() => navigate('import')}>
                    {L({ pt: 'Importar Fonte', en: 'Import Source', fr: 'Importer une source' })}
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => navigate('studio')}>
                    {L({
                      pt: 'Abrir Learning Studio',
                      en: 'Open Learning Studio',
                      fr: 'Ouvrir le Learning Studio',
                    })}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {overview.evidenceSignals.map((sig) => (
                  <div
                    key={sig.id}
                    className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
                        {sig.kind === 'document' ? (
                          <FileText className="h-3.5 w-3.5" />
                        ) : sig.kind === 'studio_artifact' ? (
                          <Sparkles className="h-3.5 w-3.5" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                          {sig.title}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {sig.kind === 'document'
                            ? L({
                                pt: 'Fonte Smart Library',
                                en: 'Smart Library Source',
                                fr: 'Source Smart Library',
                              })
                            : sig.kind === 'studio_artifact'
                              ? L({
                                  pt: 'Artefacto Studio',
                                  en: 'Studio Artifact',
                                  fr: 'Artefact Studio',
                                })
                              : L({
                                  pt: 'Lição Concluída',
                                  en: 'Completed Lesson',
                                  fr: 'Leçon terminée',
                                })}{' '}
                          · {sig.discipline} · {sig.sourcePhase}
                        </p>
                        {sig.matchedCompetencies.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {sig.matchedCompetencies.map((mc) => (
                              <span
                                key={mc}
                                className="rounded bg-[var(--color-bg-container)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]"
                              >
                                {mc}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {sig.kind === 'document' ? (
                      <button
                        type="button"
                        onClick={() => openDocumentInStudio(sig.sourceRefId)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
                      >
                        <span>Studio</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate('studio')}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <span>{L({ pt: 'Ver', en: 'View', fr: 'Voir' })}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Canonical 13-Screen F7 Roadmap Blueprint */}
      {activeTab === 'roadmap' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Mapa Arquitectural da Fase F7 — Career & Sovereign 4.0+ (13 Ecrãs)',
                    en: 'Phase F7 Architectural Map — Career & Sovereign 4.0+ (13 Screens)',
                    fr: 'Carte architecturale Phase F7 — Career & Sovereign 4.0+ (13 écrans)',
                  })}
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Seguindo a recomendação estratégica, o lançamento da F7 começa por orientação profissional, MICK e percursos (Onda 1); candidaturas reais, badges verificáveis e entrevistas (Ondas 2 e 3) entram apenas quando existirem evidências validadas (F5) e parceiros reais (F6).',
                    en: 'Following our strategic rollout, F7 launches first with career guidance, MICK, and pathways (Wave 1); real applications, verifiable badges, and interviews (Waves 2 & 3) launch only once validated evidence (F5) and real partners (F6) are in place.',
                    fr: "Selon la feuille de route stratégique, F7 démarre par l'orientation, MICK et les parcours (Vague 1) ; candidatures réelles, badges vérifiables et entretiens (Vagues 2 et 3) arrivent uniquement avec des preuves validées (F5) et de vrais partenaires (F6).",
                  })}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    id: 'all' as const,
                    label: L({ pt: 'Todos (13)', en: 'All (13)', fr: 'Tous (13)' }),
                  },
                  {
                    id: 'wave_1_orientation' as const,
                    label: L({
                      pt: 'Onda 1 · Orientação (5)',
                      en: 'Wave 1 · Guidance (5)',
                      fr: 'Vague 1 · Orientation (5)',
                    }),
                  },
                  {
                    id: 'wave_2_credentials' as const,
                    label: L({
                      pt: 'Onda 2 · Credenciais (3)',
                      en: 'Wave 2 · Credentials (3)',
                      fr: 'Vague 2 · Crédentiels (3)',
                    }),
                  },
                  {
                    id: 'wave_3_interviews' as const,
                    label: L({
                      pt: 'Onda 3 · Entrevistas (5)',
                      en: 'Wave 3 · Interviews (5)',
                      fr: 'Vague 3 · Entretiens (5)',
                    }),
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWaveFilter(opt.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      waveFilter === opt.id
                        ? 'bg-[var(--color-action-primary)] text-white'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredScreens.map((screen) => {
                const seeded = screen.status === 'architecture_seeded';
                return (
                  <div
                    key={screen.code}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      seeded
                        ? 'border-[var(--color-action-primary)]/40 bg-[var(--color-bg-container)]/35'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-[var(--color-bg-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {screen.code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            seeded
                              ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success)]'
                              : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          {seeded ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>
                                {L({
                                  pt: 'Contrato Preparado',
                                  en: 'Contract Ready',
                                  fr: 'Contrat prêt',
                                })}
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" />
                              <span>
                                {L({ pt: 'Planeado F7', en: 'Planned F7', fr: 'Planifié F7' })}
                              </span>
                            </>
                          )}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                        {screen.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {screen.summary}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--color-border-default)]/70">
                      <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                        {screen.waveLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--color-text-secondary)]">
                        <Clock className="h-3 w-3" />
                        {L({ pt: 'Dep.:', en: 'Deps:', fr: 'Dép. :' })}{' '}
                        {screen.prerequisitePhases.join(', ')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
