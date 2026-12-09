import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  Check,
  CheckSquare,
  Plus,
  Scale,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import { KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  ExecutiveSeniority,
  OnboardingKuiSnapshot,
  OnboardingTeamDraftMember,
  StudyWindowPreset,
  TutorPosture,
} from '@/src/types/contracts';
import { KuiOnboardingStep } from '@/src/features/kui/KuiOnboardingStep';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell, type OnboardingStepDescriptor } from '../components/OnboardingShell';

export function ExecutiveOnboarding() {
  const {
    locale,
    user,
    documents,
    updateOnboarding,
    onboardingInitialStep,
    navigate,
    pushToast,
  } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const initial = user?.onboardingData ?? user?.onboarding;
  const execInit = initial?.executiveContext;
  const isReconfiguring = Boolean(
    user?.onboardingCompleted || user?.onboarding?.status === 'completed',
  );

  const executiveSteps = useMemo<OnboardingStepDescriptor[]>(
    () => [
      {
        step: 1,
        title: L({ pt: 'Repositórios & Competências', en: 'Sources & Competencies', fr: 'Sources & Compétences' }),
        subtitle: L({ pt: 'Fontes, senioridade e tutor', en: 'Sources, seniority & tutor', fr: 'Sources, séniorité et tuteur' }),
      },
      {
        step: 2,
        title: L({ pt: 'Foco Regulatório & Risco', en: 'Regulatory Focus & Risk', fr: 'Conformité & Risques' }),
        subtitle: L({ pt: 'Normas, rigor e cenários', en: 'Standards, rigor & scenarios', fr: 'Normes, rigueur et scénarios' }),
      },
      {
        step: 3,
        title: L({ pt: 'Equipa & Sandbox', en: 'Team & Sandbox', fr: 'Équipe & Sandbox' }),
        subtitle: L({ pt: 'Rascunho de equipa e mentoria', en: 'Team draft & mentoring', fr: "Brouillon d'équipe et mentorat" }),
      },
      {
        step: 4,
        title: L({ pt: 'Prontidão — Dia 1', en: 'Day-1 Readiness', fr: 'Préparation — Jour 1' }),
        subtitle: L({ pt: 'Missões iniciais e arranque', en: 'Initial missions & launch', fr: 'Missions initiales et démarrage' }),
      },
      {
        step: 5,
        title: L({ pt: 'Perfil de Aprendizagem', en: 'Learning Profile', fr: "Profil d'Apprentissage" }),
        subtitle: L({ pt: 'Estilo executivo (~15s)', en: 'Executive style (~15s)', fr: 'Style exécutif (~15s)' }),
      },
    ],
    [locale],
  );

  const seniorityTiers = useMemo<Array<{ id: ExecutiveSeniority; label: string; desc: string }>>(
    () => [
      {
        id: 'analyst',
        label: L({ pt: 'Analista / Especialista', en: 'Analyst / Specialist', fr: 'Analyste / Spécialiste' }),
        desc: L({
          pt: 'Execução técnica e relatórios',
          en: 'Technical execution & reporting',
          fr: 'Exécution technique et rapports',
        }),
      },
      {
        id: 'manager',
        label: L({ pt: 'Gestor / Coordenador', en: 'Manager / Lead', fr: 'Manager / Coordinateur' }),
        desc: L({
          pt: 'Revisão, equipa e decisão táctica',
          en: 'Review, team & tactical decisions',
          fr: 'Révision, équipe et décisions tactiques',
        }),
      },
      {
        id: 'executive',
        label: L({ pt: 'Direcção / Executivo', en: 'Director / Executive', fr: 'Direction / Exécutif' }),
        desc: L({
          pt: 'Síntese estratégica e risco',
          en: 'Strategic synthesis & risk oversight',
          fr: 'Synthèse stratégique et gestion des risques',
        }),
      },
    ],
    [locale],
  );

  const competencyTrackOptions = useMemo(
    () =>
      L({
        pt: [
          'Análise de Risco & Compliance',
          'Gestão Estratégica',
          'Finanças Corporativas & Tesouraria',
          'Engenharia & Arquitectura de Sistemas',
          'Auditoria Interna & Controlo',
          'Liderança & Negociação',
        ],
        en: [
          'Risk Analysis & Compliance',
          'Strategic Management',
          'Corporate Finance & Treasury',
          'Systems Engineering & Architecture',
          'Internal Audit & Controls',
          'Leadership & Negotiation',
        ],
        fr: [
          'Analyse des Risques & Conformité',
          'Gestion Stratégique',
          'Finance d’Entreprise & Trésorerie',
          'Ingénierie & Architecture Systèmes',
          'Audit Interne & Contrôle',
          'Leadership & Négociation',
        ],
      }),
    [locale],
  );

  const normativeFrameworks = useMemo(
    () =>
      L({
        pt: [
          'Lei n.º 22/11 (APD Angola — Protecção de Dados)',
          'Avisos BNA & Basileia III (Risco Bancário)',
          'Normas IFRS / Relato Financeiro',
          'ISO/IEC 27001 (Segurança da Informação)',
          'Código de Governação Corporativa',
          'Políticas Internas & SOPs da Organização',
        ],
        en: [
          'Law No. 22/11 (APD Angola — Data Protection)',
          'BNA Notices & Basel III (Banking Risk)',
          'IFRS / Financial Reporting Standards',
          'ISO/IEC 27001 (Information Security)',
          'Corporate Governance Code',
          'Internal Policies & Organization SOPs',
        ],
        fr: [
          'Loi n° 22/11 (APD Angola — Protection des Données)',
          'Avis BNA & Bâle III (Risque Bancaire)',
          'Normes IFRS / Reporting Financier',
          "ISO/IEC 27001 (Sécurité de l'Information)",
          'Code de Gouvernance d’Entreprise',
          'Politiques Internes & Procédures (SOP)',
        ],
      }),
    [locale],
  );

  const stressScenarioOptions = useMemo(
    () =>
      L({
        pt: [
          'Auditoria de Conformidade Documental',
          'Choque Cambial & Gestão de Liquidez',
          'Due Diligence Contratual e Regulatória',
          'Resposta a Incidente Operacional',
        ],
        en: [
          'Documentary Compliance Audit',
          'FX Shock & Liquidity Management',
          'Contractual & Regulatory Due Diligence',
          'Operational Incident Response',
        ],
        fr: [
          'Audit de Conformité Documentaire',
          'Choc de Change & Gestion de Liquidité',
          'Due Diligence Contractuelle & Réglementaire',
          'Réponse à un Incident Opérationnel',
        ],
      }),
    [locale],
  );

  const reviewWindows = useMemo<
    Array<{ id: StudyWindowPreset; label: string; start: string; end: string }>
  >(
    () => [
      {
        id: 'morning',
        label: L({
          pt: 'Briefing Matinal (07:30–08:30)',
          en: 'Morning Briefing (07:30–08:30)',
          fr: 'Briefing Matinal (07h30–08h30)',
        }),
        start: '07:30',
        end: '08:30',
      },
      {
        id: 'afternoon',
        label: L({
          pt: 'Janela de Almoço (13:00–14:00)',
          en: 'Midday Window (13:00–14:00)',
          fr: 'Pause Midi (13h00–14h00)',
        }),
        start: '13:00',
        end: '14:00',
      },
      {
        id: 'evening',
        label: L({
          pt: 'Fecho Executivo (19:00–20:00)',
          en: 'Evening Debrief (19:00–20:00)',
          fr: 'Bilan Exécutif (19h00–20h00)',
        }),
        start: '19:00',
        end: '20:00',
      },
    ],
    [locale],
  );

  const dayOneMissions = useMemo(
    () => [
      {
        id: 'calibrate_profile',
        title: L({
          pt: 'Confirmar perfil, trilho de competências e postura do Tutor Kudu',
          en: 'Confirm profile, competency track, and Tutor Kudu posture',
          fr: 'Confirmer le profil, les compétences et la posture du Tuteur Kudu',
        }),
        detail: L({
          pt: 'Preferências guardadas e sincronizadas com as Configurações.',
          en: 'Preferences saved and synced with Settings.',
          fr: 'Préférences enregistrées et synchronisées avec les Paramètres.',
        }),
      },
      {
        id: 'upload_first_source',
        title: L({
          pt: 'Importar o primeiro manual, norma ou relatório (PDF / TXT)',
          en: 'Import your first manual, standard, or report (PDF / TXT)',
          fr: 'Importer votre premier manuel, norme ou rapport (PDF / TXT)',
        }),
        detail: L({
          pt: 'Disponível de imediato no leitor privado da Smart Library.',
          en: 'Available immediately in your private Smart Library reader.',
          fr: 'Disponible immédiatement dans votre lecteur privé Smart Library.',
        }),
      },
      {
        id: 'review_tutor_settings',
        title: L({
          pt: 'Rever a janela horária e exportação de dados nas Configurações',
          en: 'Review study schedule and data export in Settings',
          fr: 'Vérifier le créneau horaire et l’exportation dans les Paramètres',
        }),
        detail: L({
          pt: 'Acesso rápido à portabilidade JSON e ao tema Claro/Escuro.',
          en: 'Quick access to JSON portability and Light/Dark theme.',
          fr: 'Accès rapide à la portabilité JSON et au thème Clair/Sombre.',
        }),
      },
    ],
    [locale],
  );

  const [step, setStep] = useState<number>(() =>
    Math.min(
      5,
      Math.max(
        1,
        onboardingInitialStep ??
          (isReconfiguring ? 1 : (user?.onboardingStep ?? initial?.currentStep ?? 1)),
      ),
    ),
  );
  const [seniority, setSeniority] = useState<ExecutiveSeniority>(
    execInit?.seniority ?? 'manager',
  );
  const [competencyTracks, setCompetencyTracks] = useState<string[]>(
    execInit?.competencyTracks?.length
      ? execInit.competencyTracks
      : [competencyTrackOptions[0], competencyTrackOptions[1]],
  );
  const [tutorPosture, setTutorPosture] = useState<TutorPosture>(
    initial?.tutorPosture ?? 'balanced',
  );
  const [windowPreset, setWindowPreset] = useState<StudyWindowPreset>(
    initial?.studyWindowPreset ?? 'morning',
  );

  const [regulatoryFrameworks, setRegulatoryFrameworks] = useState<string[]>(
    execInit?.regulatoryFrameworks?.length
      ? execInit.regulatoryFrameworks
      : [normativeFrameworks[0], normativeFrameworks[2]],
  );
  const [customFramework, setCustomFramework] = useState('');
  const [tutorRigorThreshold, setTutorRigorThreshold] = useState<number>(
    execInit?.tutorRigorThreshold ?? 88,
  );
  const [stressScenarios, setStressScenarios] = useState<string[]>(
    execInit?.stressScenarios?.length ? execInit.stressScenarios : [stressScenarioOptions[0]],
  );

  const [teamDraftMembers, setTeamDraftMembers] = useState<OnboardingTeamDraftMember[]>(
    execInit?.teamDraftMembers ?? [],
  );
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('');
  const [sandboxMentoring, setSandboxMentoring] = useState<boolean>(
    execInit?.sandboxMentoring ?? true,
  );
  const [socraticChallenges, setSocraticChallenges] = useState<boolean>(
    execInit?.socraticChallenges ?? true,
  );

  const [dayOneChecklist, setDayOneChecklist] = useState<Record<string, boolean>>({
    calibrate_profile: true,
    upload_first_source: documents.length > 0,
    review_tutor_settings: false,
    ...(initial?.dayOneChecklist ?? {}),
  });
  const [saving, setSaving] = useState(false);

  const selectedWindow = reviewWindows.find((w) => w.id === windowPreset) ?? reviewWindows[0];

  const toggleItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
    max = 8,
  ) => {
    if (list.includes(value)) {
      if (list.length > 1) setter(list.filter((item) => item !== value));
    } else if (list.length < max) {
      setter([...list, value]);
    }
  };

  const handleAddFramework = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customFramework.trim();
    if (!cleaned) return;
    if (!regulatoryFrameworks.includes(cleaned) && regulatoryFrameworks.length < 10) {
      setRegulatoryFrameworks((prev) => [...prev, cleaned]);
    }
    setCustomFramework('');
  };

  const handleAddTeamDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const n = memberName.trim();
    const r =
      memberRole.trim() || L({ pt: 'Analista / Colega', en: 'Analyst / Peer', fr: 'Analyste / Collègue' });
    if (!n || teamDraftMembers.length >= 10) return;
    setTeamDraftMembers((prev) => [...prev, { name: n, role: r }]);
    setMemberName('');
    setMemberRole('');
  };

  const removeTeamDraft = (idx: number) => {
    setTeamDraftMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const buildPayload = (
    nextStep: number,
    nextStatus: 'in_progress' | 'deferred' | 'completed',
    kuiPreferences?: OnboardingKuiSnapshot,
  ) => ({
    status: nextStatus,
    currentStep: nextStep,
    onboardingStep: nextStep,
    onboardingCompleted: nextStatus === 'completed',
    profileType: user?.profileType ?? 'professional',
    focusDomains: competencyTracks,
    tutorPosture,
    studyWindowPreset: windowPreset,
    focusWindowStart: selectedWindow.start,
    focusWindowEnd: selectedWindow.end,
    executiveContext: {
      seniority,
      competencyTracks,
      regulatoryFrameworks,
      tutorRigorThreshold,
      stressScenarios,
      teamDraftMembers,
      sandboxMentoring,
      socraticChallenges,
    },
    dayOneChecklist: {
      ...dayOneChecklist,
      upload_first_source: dayOneChecklist.upload_first_source || documents.length > 0,
    },
    ...(kuiPreferences ? { kuiPreferences } : {}),
  });

  const persistAndMove = async (targetStep: number) => {
    setSaving(true);
    try {
      await updateOnboarding(
        buildPayload(targetStep, isReconfiguring ? 'completed' : 'in_progress'),
      );
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível guardar o passo',
          en: 'Could not save this step',
          fr: "Impossible d'enregistrer cette étape",
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDefer = async () => {
    if (isReconfiguring) {
      navigate('home');
      return;
    }
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(step, 'deferred'));
      navigate('home');
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Calibração guardada para mais tarde',
          en: 'Calibration saved for later',
          fr: 'Calibration enregistrée pour plus tard',
        }),
        description: L({
          pt: `Podes retomar no Passo ${step} através do Dashboard ou das Configurações.`,
          en: `You can resume at Step ${step} from the Dashboard or Settings.`,
          fr: `Vous pouvez reprendre à l'Étape ${step} depuis le Tableau de Bord ou les Paramètres.`,
        }),
      });
    } catch {
      navigate('home');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (kuiPreferences?: OnboardingKuiSnapshot) => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(5, 'completed', kuiPreferences));
      navigate('home');
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Workspace Profissional calibrado',
          en: 'Professional Workspace calibrated',
          fr: 'Espace Professionnel calibré',
        }),
        description: L({
          pt: 'As tuas fontes, foco normativo e preferências executivas estão activos.',
          en: 'Your sources, regulatory focus, and executive preferences are now active.',
          fr: 'Vos sources, votre suivi réglementaire et vos préférences exécutives sont actifs.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao concluir calibração',
          en: 'Error finishing calibration',
          fr: 'Erreur lors de la finalisation',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setSaving(false);
    }
  };

  const stepHeaders: Record<number, { title: string; subtitle: string }> = {
    1: {
      title: L({
        pt: 'Repositórios Documentais e Trilho de Competências',
        en: 'Document Repositories & Competency Track',
        fr: 'Référentiels Documentaires et Parcours de Compétences',
      }),
      subtitle: L({
        pt: 'Carrega manuais, políticas ou relatórios (PDF/TXT) para a tua biblioteca privada e define o teu perfil de senioridade e acompanhamento do Tutor Kudu.',
        en: 'Upload manuals, policies, or reports (PDF/TXT) to your private library and configure your seniority and Tutor Kudu guidance.',
        fr: 'Importez manuels, politiques ou rapports (PDF/TXT) dans votre bibliothèque privée et définissez votre séniorité et votre Tuteur Kudu.',
      }),
    },
    2: {
      title: L({
        pt: 'Foco Regulatório, Rigor Documental e Cenários',
        en: 'Regulatory Focus, Documentary Rigor & Scenarios',
        fr: 'Conformité Réglementaire, Rigueur Documentaire et Scénarios',
      }),
      subtitle: L({
        pt: 'Indica os quadros normativos que acompanhas no dia-a-dia e o grau de exigência documental pretendido para as sínteses e verificações.',
        en: 'Select the regulatory frameworks you track daily and the evidence threshold expected for syntheses and checks.',
        fr: 'Indiquez les cadres réglementaires suivis au quotidien et le niveau de rigueur documentaire exigé.',
      }),
    },
    3: {
      title: L({
        pt: 'Contexto de Equipa e Preparação de Sandbox',
        en: 'Team Context & Sandbox Setup',
        fr: "Contexte d'Équipe et Préparation Sandbox",
      }),
      subtitle: L({
        pt: 'Regista as áreas ou colegas com quem colaboras e calibra as preferências de mentoria para o teu workspace.',
        en: 'Record the roles or peers you collaborate with and calibrate mentoring preferences for your workspace.',
        fr: 'Enregistrez les rôles ou collègues avec lesquels vous collaborez et calibrez vos préférences de mentorat.',
      }),
    },
    4: {
      title: L({
        pt: 'Prontidão Operacional — Arranque do Dia 1',
        en: 'Operational Readiness — Day-1 Launch',
        fr: 'Préparation Opérationnelle — Jour 1',
      }),
      subtitle: L({
        pt: 'Confirma a tua lista de arranque antes de afinar o teu perfil de aprendizagem no último passo rápido.',
        en: 'Confirm your day-one checklist before fine-tuning your learning profile in the final quick step.',
        fr: "Confirmez votre liste de démarrage avant d'ajuster votre profil d'apprentissage à la dernière étape.",
      }),
    },
    5: { title: '', subtitle: '' },
  };

  return (
    <OnboardingShell
      modeLabel={L({
        pt: 'Onboarding Profissional · Executivo & Academias',
        en: 'Professional Onboarding · Executive & Academies',
        fr: 'Intégration Professionnelle · Exécutif & Académies',
      })}
      userLine={`${user?.name ?? L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' })} · ${user?.institution ?? L({ pt: 'Formação Profissional', en: 'Professional Training', fr: 'Formation Professionnelle' })}`}
      title={stepHeaders[step].title}
      subtitle={stepHeaders[step].subtitle}
      steps={executiveSteps}
      activeStep={step}
      onSelectStep={(s) => void persistAndMove(s)}
      onDefer={() => void handleDefer()}
      saving={saving}
      isReconfiguring={isReconfiguring}
      footerLeft={
        step === 5 ? undefined : step === 1 ? (
          <button
            type="button"
            onClick={() => void handleDefer()}
            disabled={saving}
            className="h-10 rounded-xl px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            {isReconfiguring
              ? L({ pt: 'Voltar ao Workspace', en: 'Back to Workspace', fr: "Retour à l'espace" })
              : L({ pt: 'Configurar Mais Tarde', en: 'Set Up Later', fr: 'Configurer Plus Tard' })}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void persistAndMove(step - 1)}
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {L({
                pt: `Voltar ao Passo ${step - 1}`,
                en: `Back to Step ${step - 1}`,
                fr: `Retour à l'Étape ${step - 1}`,
              })}
            </span>
          </button>
        )
      }
      footerRight={
        step === 5 ? undefined : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <span>
              {L({
                pt: `Avançar para ${executiveSteps[step]?.title ?? `Passo ${step + 1}`}`,
                en: `Continue to ${executiveSteps[step]?.title ?? `Step ${step + 1}`}`,
                fr: `Continuer vers ${executiveSteps[step]?.title ?? `Étape ${step + 1}`}`,
              })}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )
      }
    >
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6">
            <OnboardingFileUploader
              defaultDiscipline={
                competencyTracks[0] ?? L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' })
              }
              heading={L({
                pt: 'Ingestão de Manuais, SOPs e Relatórios',
                en: 'Ingest Manuals, SOPs & Reports',
                fr: 'Importation de Manuels, Procédures et Rapports',
              })}
              description={L({
                pt: 'Carrega ficheiros PDF ou texto (.txt) de estudo executivo ou regulatório. Ficam privados na tua conta e imediatamente legíveis.',
                en: 'Upload executive or regulatory PDF or text (.txt) files. They remain private to your account and immediately readable.',
                fr: 'Importez des fichiers PDF ou texte (.txt) réglementaires ou métiers. Ils restent privés et immédiatement lisibles.',
              })}
              onUploaded={() =>
                setDayOneChecklist((prev) => ({ ...prev, upload_first_source: true }))
              }
            />
          </section>

          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Nível de Senioridade & Trilho',
                    en: 'Seniority Level & Track',
                    fr: 'Niveau de Séniorité & Parcours',
                  })}
                </h2>
              </div>

              <div
                className="grid grid-cols-1 gap-2"
                role="radiogroup"
                aria-label={L({ pt: 'Senioridade', en: 'Seniority', fr: 'Séniorité' })}
              >
                {seniorityTiers.map((tier) => {
                  const active = seniority === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSeniority(tier.id)}
                      className={`rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-canvas)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">{tier.label}</p>
                      <p className="text-[11px] text-[var(--color-text-secondary)]">{tier.desc}</p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--color-border-default)]">
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: `Competências prioritárias (${competencyTracks.length})`,
                    en: `Priority competencies (${competencyTracks.length})`,
                    fr: `Compétences prioritaires (${competencyTracks.length})`,
                  })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {competencyTrackOptions.map((track) => {
                    const active = competencyTracks.includes(track);
                    return (
                      <button
                        key={track}
                        type="button"
                        onClick={() => toggleItem(competencyTracks, setCompetencyTracks, track)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-text-primary)]'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 text-[var(--color-action-primary)]" />}
                        <span>{track}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Postura do Tutor Kudu & Janela Executiva de Revisão',
                  en: 'Tutor Kudu Posture & Executive Review Window',
                  fr: 'Posture du Tuteur Kudu & Créneau de Révision',
                })}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: 'proactive' as const,
                  title: L({ pt: 'Socrático Crítico', en: 'Critical Socratic', fr: 'Socratique Critique' }),
                  sub: L({
                    pt: 'Questiona premissas (Nível 3)',
                    en: 'Challenges assumptions (Level 3)',
                    fr: 'Questionne les hypothèses (Niv. 3)',
                  }),
                },
                {
                  id: 'balanced' as const,
                  title: L({ pt: 'Consultivo Equilibrado', en: 'Balanced Advisory', fr: 'Consultatif Équilibré' }),
                  sub: L({
                    pt: 'Síntese + verificação (Nível 2)',
                    en: 'Synthesis + checks (Level 2)',
                    fr: 'Synthèse + vérification (Niv. 2)',
                  }),
                },
                {
                  id: 'passive' as const,
                  title: L({ pt: 'Briefing Directo', en: 'Direct Briefing', fr: 'Briefing Direct' }),
                  sub: L({
                    pt: 'Objectivo e conciso (Nível 1)',
                    en: 'Concise & direct (Level 1)',
                    fr: 'Objectif et concis (Niv. 1)',
                  }),
                },
              ].map((opt) => {
                const active = tutorPosture === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTutorPosture(opt.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">{opt.title}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">{opt.sub}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
              {reviewWindows.map((w) => {
                const active = windowPreset === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWindowPreset(w.id)}
                    className={`h-10 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Credenciais & Acreditação',
                    en: 'Credentials & Accreditation',
                    fr: 'Crédits & Accréditation',
                  })}
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">Open Badges</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {L({
                pt: 'A emissão de credenciais verificáveis (Open Badges 3.0) e portfólios homologados para academias e empresas utiliza o histórico real que construíres na plataforma.',
                en: 'Verifiable credentials (Open Badges 3.0) and certified portfolios for academies and enterprises build directly from your verified learning history.',
                fr: 'Les certifications vérifiables (Open Badges 3.0) et portfolios homologués s’appuient directement sur votre historique réel sur la plateforme.',
              })}
            </p>
          </section>
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Quadros Normativos e Referenciais Prioritários',
                    en: 'Priority Regulatory & Reference Frameworks',
                    fr: 'Cadres Réglementaires et Référentiels Prioritaires',
                  })}
                </h2>
              </div>
              <span className="font-mono text-xs text-[var(--color-action-primary)] tabular-nums">
                {regulatoryFrameworks.length}{' '}
                {L({ pt: 'seleccionados', en: 'selected', fr: 'sélectionnés' })}
              </span>
            </div>

            <div className="space-y-2">
              {Array.from(new Set([...normativeFrameworks, ...regulatoryFrameworks])).map((fw) => {
                const active = regulatoryFrameworks.includes(fw);
                return (
                  <button
                    key={fw}
                    type="button"
                    onClick={() =>
                      toggleItem(regulatoryFrameworks, setRegulatoryFrameworks, fw, 10)
                    }
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-text-primary)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-canvas)]'
                    }`}
                  >
                    <span>{fw}</span>
                    {active && <Check className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleAddFramework} className="flex gap-2 pt-2">
              <input
                type="text"
                value={customFramework}
                onChange={(e) => setCustomFramework(e.target.value)}
                maxLength={90}
                placeholder={L({
                  pt: 'Adicionar norma ou regulamento interno...',
                  en: 'Add an internal standard or regulation...',
                  fr: 'Ajouter une norme ou un règlement interne...',
                })}
                className="h-10 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{L({ pt: 'Adicionar', en: 'Add', fr: 'Ajouter' })}</span>
              </button>
            </form>
          </section>

          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Rigor de Evidência Documental',
                      en: 'Documentary Evidence Rigor',
                      fr: 'Rigueur de Preuve Documentaire',
                    })}
                  </h2>
                </div>
                <span className="font-mono text-base font-bold text-[var(--color-action-primary)] tabular-nums">
                  {tutorRigorThreshold}%
                </span>
              </div>

              <input
                type="range"
                min={60}
                max={99}
                value={tutorRigorThreshold}
                onChange={(e) => setTutorRigorThreshold(Number(e.target.value))}
                aria-label={L({
                  pt: 'Limiar de rigor documental',
                  en: 'Documentary rigor threshold',
                  fr: 'Seuil de rigueur documentaire',
                })}
                className="w-full accent-[var(--color-action-primary)] cursor-pointer"
              />
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Define o nível de exigência de ancoragem nas tuas fontes antes de o Tutor Kudu aceitar conclusões sem citação verificada.',
                  en: 'Sets the required source-grounding threshold before Tutor Kudu accepts conclusions without verified citations.',
                  fr: 'Définit le niveau d’ancrage exigé dans vos sources avant que le Tuteur Kudu n’accepte une conclusion sans citation vérifiée.',
                })}
              </p>
            </section>

            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Cenários Práticos de Interesse',
                    en: 'Practical Scenarios of Interest',
                    fr: "Scénarios Pratiques d'Intérêt",
                  })}
                </h2>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {L({ pt: 'Simulação', en: 'Simulation', fr: 'Simulation' })}
                </span>
              </div>
              <div className="space-y-2">
                {stressScenarioOptions.map((scenario) => {
                  const active = stressScenarios.includes(scenario);
                  return (
                    <button
                      key={scenario}
                      type="button"
                      onClick={() => toggleItem(stressScenarios, setStressScenarios, scenario)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-text-primary)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                      }`}
                    >
                      <span>{scenario}</span>
                      {active && <Check className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Contexto de Equipa (Rascunho Organizacional)',
                    en: 'Team Context (Organizational Draft)',
                    fr: "Contexte d'Équipe (Brouillon Organisationnel)",
                  })}
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {L({ pt: 'Planeamento', en: 'Planning', fr: 'Planification' })}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 flex items-start gap-3">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                <strong className="text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Preparação para o Perfil Corporativo / Institucional:',
                    en: 'Ready for Corporate / Institutional Profile:',
                    fr: 'Préparation au Profil Corporate / Institutionnel :',
                  })}
                </strong>{' '}
                {L({
                  pt: 'o teu workspace actual é estritamente individual e privado. Podes registar aqui os papéis da tua equipa como rascunho de planeamento para futura colaboração.',
                  en: 'your current workspace is strictly individual and private. You can list your team roles here as a planning draft for future collaboration.',
                  fr: 'votre espace actuel est strictement individuel et privé. Vous pouvez lister ici les rôles de votre équipe pour une future collaboration.',
                })}
              </p>
            </div>

            <form onSubmit={handleAddTeamDraft} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                maxLength={60}
                placeholder={L({
                  pt: 'Nome ou função (ex.: Analista de Risco)',
                  en: 'Name or role (e.g. Risk Analyst)',
                  fr: 'Nom ou fonction (ex. : Analyste Risques)',
                })}
                className="sm:col-span-5 h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <input
                type="text"
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value)}
                maxLength={60}
                placeholder={L({
                  pt: 'Área / Departamento (ex.: Compliance)',
                  en: 'Area / Department (e.g. Compliance)',
                  fr: 'Département (ex. : Conformité)',
                })}
                className="sm:col-span-5 h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-[var(--color-bg-navy)] px-3 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{L({ pt: 'Juntar', en: 'Add', fr: 'Ajouter' })}</span>
              </button>
            </form>

            {teamDraftMembers.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                {L({
                  pt: 'Nenhum membro em rascunho. Podes avançar mesmo que trabalhes de forma individual.',
                  en: 'No draft members yet. You can continue even if you work individually.',
                  fr: 'Aucun membre en brouillon. Vous pouvez continuer même si vous travaillez seul.',
                })}
              </p>
            ) : (
              <div className="space-y-2">
                {teamDraftMembers.map((member, idx) => (
                  <div
                    key={`${member.name}-${idx}`}
                    className="flex items-center justify-between rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {member.name}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-secondary)]">
                        {member.role} ·{' '}
                        {L({
                          pt: 'Rascunho local (sem envio de convite)',
                          en: 'Local draft (no invite sent)',
                          fr: 'Brouillon local (aucune invitation envoyée)',
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTeamDraft(idx)}
                      aria-label={L({
                        pt: `Remover ${member.name}`,
                        en: `Remove ${member.name}`,
                        fr: `Supprimer ${member.name}`,
                      })}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-status-error-bg)] hover:text-[var(--color-status-error)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Preferências de Mentoria & Desafios Práticos',
                en: 'Mentoring & Practical Challenge Preferences',
                fr: 'Préférences de Mentorat & Défis Pratiques',
              })}
            </h2>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Mentoria guiada sobre documentos internos',
                    en: 'Guided mentoring on internal documents',
                    fr: 'Mentorat guidé sur vos documents internes',
                  })}
                </p>
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Activa explicações orientadas a decisão com o Tutor Kudu.',
                    en: 'Enables decision-oriented explanations with Tutor Kudu.',
                    fr: 'Active des explications orientées décision avec le Tuteur Kudu.',
                  })}
                </p>
              </div>
              <input
                type="checkbox"
                checked={sandboxMentoring}
                onChange={(e) => setSandboxMentoring(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-action-primary)]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Desafios socráticos de validação de risco',
                    en: 'Socratic risk-validation challenges',
                    fr: 'Défis socratiques de validation des risques',
                  })}
                </p>
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Simula contra-argumentos e perguntas de auditoria antes de fechar uma análise.',
                    en: 'Simulates counter-arguments and audit questions before closing an analysis.',
                    fr: "Simule des contre-arguments et questions d'audit avant de clôturer une analyse.",
                  })}
                </p>
              </div>
              <input
                type="checkbox"
                checked={socraticChallenges}
                onChange={(e) => setSocraticChallenges(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-action-primary)]"
              />
            </label>
          </section>
        </div>
      )}

      {step === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <p className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                {L({
                  pt: '01. Contexto Configurado',
                  en: '01. Configured Context',
                  fr: '01. Contexte Configuré',
                })}
              </p>
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({ pt: 'Perfil & Rigor', en: 'Profile & Rigor', fr: 'Profil & Rigueur' })}
                  </p>
                  <p className="mt-0.5 font-bold text-[var(--color-text-primary)]">
                    {seniorityTiers.find((t) => t.id === seniority)?.label} ·{' '}
                    {L({ pt: 'Rigor', en: 'Rigor', fr: 'Rigueur' })} {tutorRigorThreshold}%
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({ pt: 'Biblioteca Privada', en: 'Private Library', fr: 'Bibliothèque Privée' })}
                  </p>
                  <p className="mt-0.5 font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                    {documents.length}{' '}
                    {L({
                      pt: 'documento(s) PDF/TXT prontos',
                      en: 'PDF/TXT document(s) ready',
                      fr: 'document(s) PDF/TXT prêts',
                    })}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Quadros Normativos',
                      en: 'Regulatory Frameworks',
                      fr: 'Cadres Réglementaires',
                    })}
                  </p>
                  <p className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {regulatoryFrameworks.slice(0, 3).join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[var(--color-text-muted)] border-t border-[var(--color-border-default)] pt-3">
              {L({
                pt: 'Feeds externos de mercado e repositórios corporativos partilhados integram-se sem perder a tua biblioteca.',
                en: 'External market feeds and shared corporate repositories integrate seamlessly with your library.',
                fr: 'Les flux externes et référentiels partagés s’intègrent sans perdre votre bibliothèque.',
              })}
            </p>
          </section>

          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                {L({
                  pt: '02. Missões do Dia 1',
                  en: '02. Day-1 Missions',
                  fr: '02. Missions du Jour 1',
                })}
              </p>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                {
                  dayOneMissions.filter((m) =>
                    m.id === 'upload_first_source'
                      ? dayOneChecklist[m.id] || documents.length > 0
                      : Boolean(dayOneChecklist[m.id]),
                  ).length
                }
                /{dayOneMissions.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {dayOneMissions.map((mission) => {
                const checked =
                  mission.id === 'upload_first_source'
                    ? Boolean(dayOneChecklist[mission.id]) || documents.length > 0
                    : Boolean(dayOneChecklist[mission.id]);
                return (
                  <button
                    key={mission.id}
                    type="button"
                    onClick={() =>
                      setDayOneChecklist((prev) => ({
                        ...prev,
                        [mission.id]: !checked,
                      }))
                    }
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      checked
                        ? 'border-[var(--color-status-success)]/40 bg-[var(--color-bg-subtle)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-success)]" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {mission.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                        {mission.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7DD3FC]">
                <Sparkles className="h-4 w-4" />
                <span>
                  {L({
                    pt: '03. Prontidão Executiva',
                    en: '03. Executive Readiness',
                    fr: '03. Préparation Exécutive',
                  })}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white">
                {L({
                  pt: 'O teu espaço profissional está calibrado',
                  en: 'Your professional workspace is calibrated',
                  fr: 'Votre espace professionnel est calibré',
                })}
              </h2>
              <p className="text-xs leading-relaxed text-slate-300">
                {L({
                  pt: `A tua janela de revisão (${selectedWindow.start}–${selectedWindow.end}), postura do Tutor Kudu e documentos carregados estão sincronizados com a tua conta e prontos a consultar no Cockpit.`,
                  en: `Your review window (${selectedWindow.start}–${selectedWindow.end}), Tutor Kudu posture, and uploaded documents are synced and ready in your Cockpit.`,
                  fr: `Votre créneau de révision (${selectedWindow.start}–${selectedWindow.end}), la posture du Tuteur Kudu et vos documents sont synchronisés dans votre Cockpit.`,
                })}
              </p>
            </div>

            <div className="rounded-xl bg-white/[0.06] p-3.5 text-xs text-slate-200 space-y-1">
              <p className="font-semibold text-white">
                {L({
                  pt: 'Próxima evolução do teu perfil',
                  en: 'Next evolution of your profile',
                  fr: 'Prochaine évolution de votre profil',
                })}
              </p>
              <p className="text-[11px] leading-relaxed text-slate-300">
                {L({
                  pt: `Os teus dados de foco regulatório e rascunho de equipa (${teamDraftMembers.length} registo(s)) ficam preparados para migração directa caso actives uma conta Corporativa/Institucional.`,
                  en: `Your regulatory focus and team draft (${teamDraftMembers.length} entry/entries) are ready for seamless migration if you enable a Corporate account.`,
                  fr: `Votre suivi réglementaire et brouillon d'équipe (${teamDraftMembers.length} entrée(s)) sont prêts pour une migration vers un compte Corporate.`,
                })}
              </p>
            </div>
          </section>
        </div>
      )}

      {step === 5 && (
        <KuiOnboardingStep
          profileType="professional"
          saving={saving}
          onBack={() => void persistAndMove(4)}
          onFinish={handleComplete}
          finishLabel={L({
            pt: 'Concluir Onboarding & Entrar no Cockpit',
            en: 'Finish Onboarding & Enter Cockpit',
            fr: 'Terminer et Entrer dans le Cockpit',
          })}
        />
      )}
    </OnboardingShell>
  );
}
