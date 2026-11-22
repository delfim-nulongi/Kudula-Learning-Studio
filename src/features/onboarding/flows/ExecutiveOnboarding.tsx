import React, { useState } from 'react';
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
import { useApp } from '@/src/stores/appContext';
import type {
  ExecutiveSeniority,
  OnboardingTeamDraftMember,
  StudyWindowPreset,
  TutorPosture,
} from '@/src/types/contracts';
import { OnboardingFileUploader } from '../components/OnboardingFileUploader';
import { OnboardingShell, type OnboardingStepDescriptor } from '../components/OnboardingShell';

const EXECUTIVE_STEPS: OnboardingStepDescriptor[] = [
  { step: 1, title: 'Repositórios & Competências', subtitle: 'Fontes, senioridade e tutor' },
  { step: 2, title: 'Foco Regulatório & Risco', subtitle: 'Normas, rigor e cenários' },
  { step: 3, title: 'Equipa & Sandbox', subtitle: 'Rascunho de equipa e mentoria' },
  { step: 4, title: 'Prontidão — Dia 1', subtitle: 'Missões iniciais e arranque' },
];

const SENIORITY_TIERS: Array<{ id: ExecutiveSeniority; label: string; desc: string }> = [
  { id: 'analyst', label: 'Analista / Especialista', desc: 'Execução técnica e relatórios' },
  { id: 'manager', label: 'Gestor / Coordenador', desc: 'Revisão, equipa e decisão táctica' },
  { id: 'executive', label: 'Direcção / Executivo', desc: 'Síntese estratégica e risco' },
];

const COMPETENCY_TRACKS = [
  'Análise de Risco & Compliance',
  'Gestão Estratégica',
  'Finanças Corporativas & Tesouraria',
  'Engenharia & Arquitectura de Sistemas',
  'Auditoria Interna & Controlo',
  'Liderança & Negociação',
];

const NORMATIVE_FRAMEWORKS = [
  'Lei n.º 22/11 (APD Angola — Protecção de Dados)',
  'Avisos BNA & Basileia III (Risco Bancário)',
  'Normas IFRS / Relato Financeiro',
  'ISO/IEC 27001 (Segurança da Informação)',
  'Código de Governação Corporativa',
  'Políticas Internas & SOPs da Organização',
];

const STRESS_SCENARIOS = [
  'Auditoria de Conformidade Documental',
  'Choque Cambial & Gestão de Liquidez',
  'Due Diligence Contratual e Regulatória',
  'Resposta a Incidente Operacional',
];

const REVIEW_WINDOWS: Array<{
  id: StudyWindowPreset;
  label: string;
  start: string;
  end: string;
}> = [
  { id: 'morning', label: 'Briefing Matinal (07:30–08:30)', start: '07:30', end: '08:30' },
  { id: 'afternoon', label: 'Janela de Almoço (13:00–14:00)', start: '13:00', end: '14:00' },
  { id: 'evening', label: 'Fecho Executivo (19:00–20:00)', start: '19:00', end: '20:00' },
];

const DAY_ONE_MISSIONS = [
  {
    id: 'calibrate_profile',
    title: 'Confirmar perfil, trilho de competências e postura do Tutor Kudu',
    detail: 'Preferências guardadas e sincronizadas com as Configurações.',
  },
  {
    id: 'upload_first_source',
    title: 'Importar o primeiro manual, norma ou relatório (PDF / TXT)',
    detail: 'Disponível de imediato no leitor privado da Smart Library.',
  },
  {
    id: 'review_tutor_settings',
    title: 'Rever a janela horária e exportação de dados nas Configurações',
    detail: 'Acesso rápido à portabilidade JSON e ao tema Claro/Escuro.',
  },
];

export function ExecutiveOnboarding() {
  const { user, documents, updateOnboarding, navigate, pushToast } = useApp();
  const initial = user?.onboarding;
  const execInit = initial?.executiveContext;

  const [step, setStep] = useState<number>(() =>
    Math.min(4, Math.max(1, initial?.currentStep ?? 1)),
  );
  const [seniority, setSeniority] = useState<ExecutiveSeniority>(
    execInit?.seniority ?? 'manager',
  );
  const [competencyTracks, setCompetencyTracks] = useState<string[]>(
    execInit?.competencyTracks?.length
      ? execInit.competencyTracks
      : ['Análise de Risco & Compliance', 'Gestão Estratégica'],
  );
  const [tutorPosture, setTutorPosture] = useState<TutorPosture>(
    initial?.tutorPosture ?? 'balanced',
  );
  const [windowPreset, setWindowPreset] = useState<StudyWindowPreset>(
    initial?.studyWindowPreset ?? 'morning',
  );

  // Step 2: Regulatory & Risk
  const [regulatoryFrameworks, setRegulatoryFrameworks] = useState<string[]>(
    execInit?.regulatoryFrameworks?.length
      ? execInit.regulatoryFrameworks
      : ['Lei n.º 22/11 (APD Angola — Protecção de Dados)', 'Normas IFRS / Relato Financeiro'],
  );
  const [customFramework, setCustomFramework] = useState('');
  const [tutorRigorThreshold, setTutorRigorThreshold] = useState<number>(
    execInit?.tutorRigorThreshold ?? 88,
  );
  const [stressScenarios, setStressScenarios] = useState<string[]>(
    execInit?.stressScenarios?.length
      ? execInit.stressScenarios
      : ['Auditoria de Conformidade Documental'],
  );

  // Step 3: Team & Sandbox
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

  // Step 4: Day 1 Checklist
  const [dayOneChecklist, setDayOneChecklist] = useState<Record<string, boolean>>({
    calibrate_profile: true,
    upload_first_source: documents.length > 0,
    review_tutor_settings: false,
    ...(initial?.dayOneChecklist ?? {}),
  });

  const [saving, setSaving] = useState(false);

  const selectedWindow =
    REVIEW_WINDOWS.find((w) => w.id === windowPreset) ?? REVIEW_WINDOWS[0];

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
    const r = memberRole.trim() || 'Analista / Colega';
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
  ) => ({
    status: nextStatus,
    currentStep: nextStep,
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
  });

  const persistAndMove = async (targetStep: number) => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(targetStep, 'in_progress'));
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Não foi possível guardar o passo',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDefer = async () => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(step, 'deferred'));
      navigate('home');
      pushToast({
        tone: 'info',
        title: 'Calibração guardada para mais tarde',
        description: `Podes retomar no Passo ${step} através do Dashboard ou das Configurações.`,
      });
    } catch {
      navigate('home');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    setSaving(true);
    try {
      await updateOnboarding(buildPayload(4, 'completed'));
      navigate('home');
      pushToast({
        tone: 'success',
        title: 'Workspace Profissional calibrado',
        description: 'As tuas fontes, foco normativo e preferências executivas estão activos.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao concluir calibração',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  };

  const stepHeaders: Record<number, { title: string; subtitle: string }> = {
    1: {
      title: 'Repositórios Documentais e Trilho de Competências',
      subtitle:
        'Carrega manuais, políticas ou relatórios (PDF/TXT) para a tua biblioteca privada e define o teu perfil de senioridade e acompanhamento do Tutor Kudu.',
    },
    2: {
      title: 'Foco Regulatório, Rigor Documental e Cenários',
      subtitle:
        'Indica os quadros normativos que acompanhas no dia-a-dia e o grau de exigência documental pretendido para as sínteses e verificações.',
    },
    3: {
      title: 'Contexto de Equipa e Preparação de Sandbox',
      subtitle:
        'Regista as áreas ou colegas com quem colaboras e calibra as preferências de mentoria. A gestão multi-utilizador completa entra com o perfil Corporativo (Fase F2/F3).',
    },
    4: {
      title: 'Prontidão Operacional — Arranque do Dia 1',
      subtitle:
        'Confirma a tua lista de arranque e entra no Cockpit Principal com o teu workspace profissional configurado.',
    },
  };

  return (
    <OnboardingShell
      modeLabel="Onboarding Profissional · Executivo & Academias"
      userLine={`${user?.name ?? 'Profissional'} · ${user?.institution ?? 'Formação Profissional'}`}
      title={stepHeaders[step].title}
      subtitle={stepHeaders[step].subtitle}
      steps={EXECUTIVE_STEPS}
      activeStep={step}
      onSelectStep={(s) => void persistAndMove(s)}
      onDefer={() => void handleDefer()}
      saving={saving}
      footerLeft={
        step === 1 ? (
          <button
            type="button"
            onClick={() => void handleDefer()}
            disabled={saving}
            className="h-10 rounded-xl px-4 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            Configurar Mais Tarde
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void persistAndMove(step - 1)}
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar ao Passo {step - 1}</span>
          </button>
        )
      }
      footerRight={
        step < 4 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistAndMove(step + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-bg-navy)] px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <span>
              {step === 1
                ? 'Avançar para Foco Regulatório (Passo 2)'
                : step === 2
                  ? 'Avançar para Equipa & Sandbox (Passo 3)'
                  : 'Avançar para Prontidão Dia 1 (Passo 4)'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleComplete()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span>Concluir Onboarding &amp; Entrar no Cockpit</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )
      }
    >
      {/* STEP 1: REPOSITÓRIOS & COMPETÊNCIAS (4-Card Bento) */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Card 1: Real PDF/TXT Uploader */}
          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6">
            <OnboardingFileUploader
              defaultDiscipline={competencyTracks[0] ?? 'Profissional'}
              heading="Ingestão de Manuais, SOPs e Relatórios"
              description="Carrega ficheiros PDF ou texto (.txt) de estudo executivo ou regulatório. Ficam privados na tua conta e imediatamente legíveis."
              onUploaded={() =>
                setDayOneChecklist((prev) => ({ ...prev, upload_first_source: true }))
              }
            />
          </section>

          {/* Card 2: Seniority & Competency Tracks */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Nível de Senioridade &amp; Trilho
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Senioridade">
                {SENIORITY_TIERS.map((tier) => {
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
                  Competências prioritárias ({competencyTracks.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {COMPETENCY_TRACKS.map((track) => {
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

          {/* Card 3: Tutor Posture & Review Window */}
          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                Postura do Tutor Kudu &amp; Janela Executiva de Revisão
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'proactive' as const, title: 'Socrático Crítico', sub: 'Questiona premissas (Nível 3)' },
                { id: 'balanced' as const, title: 'Consultivo Equilibrado', sub: 'Síntese + verificação (Nível 2)' },
                { id: 'passive' as const, title: 'Briefing Directo', sub: 'Objectivo e conciso (Nível 1)' },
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
              {REVIEW_WINDOWS.map((w) => {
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

          {/* Card 4: Accreditation Roadmap Preview */}
          <section className="lg:col-span-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Credenciais &amp; Acreditação
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">Fase F3</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              A emissão de credenciais verificáveis (Open Badges 3.0) e portfólios homologados para academias e empresas entra na Fase F3, utilizando o histórico real que construíres na plataforma.
            </p>
          </section>
        </div>
      )}

      {/* STEP 2: FOCO REGULATÓRIO & RISCO */}
      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Normative Frameworks */}
          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Quadros Normativos e Referenciais Prioritários
                </h2>
              </div>
              <span className="font-mono text-xs text-[var(--color-action-primary)] tabular-nums">
                {regulatoryFrameworks.length} seleccionados
              </span>
            </div>

            <div className="space-y-2">
              {Array.from(new Set([...NORMATIVE_FRAMEWORKS, ...regulatoryFrameworks])).map((fw) => {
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
                placeholder="Adicionar norma ou regulamento interno..."
                className="h-10 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar</span>
              </button>
            </form>
          </section>

          {/* Right 5 cols: Rigor Threshold + Stress Scenarios */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                    Rigor de Evidência Documental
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
                aria-label="Limiar de rigor documental"
                className="w-full accent-[var(--color-action-primary)] cursor-pointer"
              />
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Define o nível de exigência de ancoragem nas tuas fontes antes de o Tutor Kudu aceitar conclusões sem citação verificada (aplicado na camada de IA na Fase F2).
              </p>
            </section>

            <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Cenários Práticos de Interesse
                </h2>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Simulação F3
                </span>
              </div>
              <div className="space-y-2">
                {STRESS_SCENARIOS.map((scenario) => {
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

      {/* STEP 3: EQUIPA & SANDBOX */}
      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Team Context Draft + Corporate Profile Evolution Note */}
          <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--color-action-primary)]" />
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Contexto de Equipa (Rascunho Organizacional)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                Multi-utilizador na Fase F2/F3
              </span>
            </div>

            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 flex items-start gap-3">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                <strong className="text-[var(--color-text-primary)]">
                  Preparação para o Perfil Corporativo / Institucional:
                </strong>{' '}
                nesta versão F1 o teu workspace é estritamente individual e privado. Podes registar aqui os papéis da tua equipa como rascunho de planeamento; convites reais, bibliotecas partilhadas e controlo de permissões (RBAC) serão activados com o módulo Corporativo.
              </p>
            </div>

            <form onSubmit={handleAddTeamDraft} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                maxLength={60}
                placeholder="Nome ou função (ex.: Analista de Risco)"
                className="sm:col-span-5 h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <input
                type="text"
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value)}
                maxLength={60}
                placeholder="Área / Departamento (ex.: Compliance)"
                className="sm:col-span-5 h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-[var(--color-bg-navy)] px-3 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Juntar</span>
              </button>
            </form>

            {teamDraftMembers.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                Nenhum membro em rascunho. Podes avançar mesmo que trabalhes de forma individual.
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
                        {member.role} · Rascunho local (sem envio de convite em F1)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTeamDraft(idx)}
                      aria-label={`Remover ${member.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-status-error-bg)] hover:text-[var(--color-status-error)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right 5 cols: Mentoring & Sandbox Preferences */}
          <section className="lg:col-span-5 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              Preferências de Mentoria &amp; Desafios Práticos
            </h2>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] p-4 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-[var(--color-text-primary)]">
                  Mentoria guiada sobre documentos internos
                </p>
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  Activa explicações orientadas a decisão quando o Tutor Kudu estiver disponível em F2.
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
                  Desafios socráticos de validação de risco
                </p>
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  Simula contra-argumentos e perguntas de auditoria antes de fechar uma análise (Fase F2/F3).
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

      {/* STEP 4: PRONTIDÃO — DIA 1 (3-Column Executive Desk Summary) */}
      {step === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* Col 1: Configured Context Summary */}
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <p className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                01. Contexto Configurado
              </p>
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
                  <p className="text-[11px] text-[var(--color-text-muted)]">Perfil &amp; Rigor</p>
                  <p className="mt-0.5 font-bold text-[var(--color-text-primary)]">
                    {seniority === 'executive'
                      ? 'Direcção / Executivo'
                      : seniority === 'manager'
                        ? 'Gestor / Coordenador'
                        : 'Analista / Especialista'}{' '}
                    · Rigor {tutorRigorThreshold}%
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
                  <p className="text-[11px] text-[var(--color-text-muted)]">Biblioteca Privada</p>
                  <p className="mt-0.5 font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                    {documents.length} documento(s) PDF/TXT prontos
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
                  <p className="text-[11px] text-[var(--color-text-muted)]">Quadros Normativos</p>
                  <p className="mt-0.5 font-medium text-[var(--color-text-primary)]">
                    {regulatoryFrameworks.slice(0, 3).join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[var(--color-text-muted)] border-t border-[var(--color-border-default)] pt-3">
              Feeds externos de mercado e repositórios corporativos partilhados entram nas fases F2/F3.
            </p>
          </section>

          {/* Col 2: Interactive Day-1 Missions Checklist */}
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs font-semibold text-[var(--color-action-primary)]">
                02. Missões do Dia 1
              </p>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                {
                  DAY_ONE_MISSIONS.filter((m) =>
                    m.id === 'upload_first_source'
                      ? dayOneChecklist[m.id] || documents.length > 0
                      : Boolean(dayOneChecklist[m.id]),
                  ).length
                }
                /{DAY_ONE_MISSIONS.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {DAY_ONE_MISSIONS.map((mission) => {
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

          {/* Col 3: Deep Navy Executive Readiness Card */}
          <section className="rounded-2xl bg-[var(--color-bg-navy)] p-6 text-white flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7DD3FC]">
                <Sparkles className="h-4 w-4" />
                <span>03. Prontidão Executiva</span>
              </div>
              <h2 className="text-lg font-bold text-white">
                O teu espaço profissional está calibrado
              </h2>
              <p className="text-xs leading-relaxed text-slate-300">
                A tua janela de revisão ({selectedWindow.start}–{selectedWindow.end}), postura do Tutor Kudu e documentos carregados estão sincronizados com a tua conta e prontos a consultar no Cockpit.
              </p>
            </div>

            <div className="rounded-xl bg-white/[0.06] p-3.5 text-xs text-slate-200 space-y-1">
              <p className="font-semibold text-white">Próxima evolução do teu perfil</p>
              <p className="text-[11px] leading-relaxed text-slate-300">
                Os teus dados de foco regulatório e rascunho de equipa ({teamDraftMembers.length} registo(s)) ficam preparados para migração directa caso actives uma conta Corporativa/Institucional nas fases seguintes.
              </p>
            </div>
          </section>
        </div>
      )}
    </OnboardingShell>
  );
}
