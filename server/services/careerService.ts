/**
 * Kudula Career Hub Architectural Foundation Service (Prepared F1/F2 -> Full Launch F7)
 *
 * Implements the strategic product bridge:
 * Learning Studio -> Aprendizagem -> Evidências -> Competências -> Career Hub -> Oportunidades profissionais
 *
 * Strictly uses REAL persisted user data (profile, onboarding context, Smart Library documents,
 * Learning Studio sessions, saved artifacts, verified citations, completed program lessons).
 * Never fabricates IKC scores, readiness percentages, or synthetic credentials before F5/F7.
 */
import crypto from 'node:crypto';
import type {
  CareerChainStage,
  CareerCompetencyReadiness,
  CareerCompetencySeed,
  CareerEvidenceSignal,
  CareerFoundationProfile,
  CareerHubOverview,
  CareerProfileUpdatePayload,
  CareerRoadmapScreenSpec,
  CompetencyCategory,
  UserProfile,
} from '../../src/types/contracts.ts';
import { foundationStore } from '../repositories/store.ts';

const CANONICAL_F7_SCREENS: CareerRoadmapScreenSpec[] = [
  // Onda 1 (F7 Inicial): Orientação, MICK, Competências e Percursos Profissionais
  {
    code: 'SCR-127',
    title: 'Career Hub — MICK e Rotas Profissionais',
    wave: 'wave_1_orientation',
    waveLabel: 'Onda 1 · Orientação & Rotas',
    targetPhase: 'F7',
    status: 'architecture_seeded',
    summary:
      'Mapa Integrado de Competências Kudula (MICK) e percursos profissionais alimentados pelas evidências reais de estudo.',
    prerequisitePhases: ['F1', 'F4', 'F5'],
  },
  {
    code: 'SCR-128',
    title: 'Diálogo Socrático — Rota Profissional',
    wave: 'wave_1_orientation',
    waveLabel: 'Onda 1 · Orientação & Rotas',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Exploração orientada com o Tutor Kudu para cruzar interesses, lacunas de competência e metas de carreira.',
    prerequisitePhases: ['F2', 'F5'],
  },
  {
    code: 'SCR-129',
    title: 'Future Self — Projecção e Metas',
    wave: 'wave_1_orientation',
    waveLabel: 'Onda 1 · Orientação & Rotas',
    targetPhase: 'F7',
    status: 'architecture_seeded',
    summary:
      'Projecção de objectivos de médio/longo prazo a partir da nota de direcção já guardada na base F1/F2.',
    prerequisitePhases: ['F1', 'F5'],
  },
  {
    code: 'SCR-130',
    title: 'Carta ao Futuro e Relatório Comparativo',
    wave: 'wave_1_orientation',
    waveLabel: 'Onda 1 · Orientação & Rotas',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Comparação longitudinal entre metas iniciais, evidências acumuladas e evolução cognitiva ao longo do tempo.',
    prerequisitePhases: ['F5', 'F7'],
  },
  {
    code: 'SCR-141',
    title: 'Career Hub — Actualização de Cargo',
    wave: 'wave_1_orientation',
    waveLabel: 'Onda 1 · Orientação & Rotas',
    targetPhase: 'F7',
    status: 'architecture_seeded',
    summary:
      'Recalibração de funções, transição de carreira e novo mapa de competências prioritárias.',
    prerequisitePhases: ['F1', 'F7'],
  },
  // Onda 2 (F7 Posterior): Credenciais & Dossier (com parceiros e evidências validadas)
  {
    code: 'SCR-131',
    title: 'Emissão de Badge Profissional',
    wave: 'wave_2_credentials',
    waveLabel: 'Onda 2 · Credenciais & Dossier',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Emissão verificável de credenciais ancoradas em provas reais de domínio e avaliação institucional.',
    prerequisitePhases: ['F5', 'F6'],
  },
  {
    code: 'SCR-132',
    title: 'Dossier de Candidatura',
    wave: 'wave_2_credentials',
    waveLabel: 'Onda 2 · Credenciais & Dossier',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Portfólio estruturado de evidências, artefactos do Learning Studio e competências validadas.',
    prerequisitePhases: ['F4', 'F5', 'F6'],
  },
  {
    code: 'SCR-133',
    title: 'Transmissão de Dossier',
    wave: 'wave_2_credentials',
    waveLabel: 'Onda 2 · Credenciais & Dossier',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Partilha consentida e auditável do dossier com instituições ou empresas parceiras sob controlo do titular.',
    prerequisitePhases: ['F6', 'F7'],
  },
  // Onda 3 (F7 Avançado): Simulação & Avaliação Executiva
  {
    code: 'SCR-134',
    title: 'Convite para Entrevista',
    wave: 'wave_3_interviews',
    waveLabel: 'Onda 3 · Simulação & Entrevistas',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Recepção e preparação estruturada para entrevistas com empresas e instituições parceiras.',
    prerequisitePhases: ['F6', 'F7'],
  },
  {
    code: 'SCR-135',
    title: 'Simulação de Entrevista',
    wave: 'wave_3_interviews',
    waveLabel: 'Onda 3 · Simulação & Entrevistas',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Treino interactivo de entrevista técnica e comportamental calibrado ao perfil de competências.',
    prerequisitePhases: ['F5', 'F7'],
  },
  {
    code: 'SCR-136',
    title: 'Clarificação Socrática',
    wave: 'wave_3_interviews',
    waveLabel: 'Onda 3 · Simulação & Entrevistas',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Aprofundamento de respostas durante a simulação para desenvolver argumentação fundamentada.',
    prerequisitePhases: ['F7'],
  },
  {
    code: 'SCR-137',
    title: 'Retoma da Gravação Oral',
    wave: 'wave_3_interviews',
    waveLabel: 'Onda 3 · Simulação & Entrevistas',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Revisão assistida da expressão oral e clareza técnica em exercícios de simulação.',
    prerequisitePhases: ['F7'],
  },
  {
    code: 'SCR-138',
    title: 'Avaliação Executiva',
    wave: 'wave_3_interviews',
    waveLabel: 'Onda 3 · Simulação & Entrevistas',
    targetPhase: 'F7',
    status: 'planned_f7',
    summary:
      'Síntese estruturada de desempenho, pontos fortes e plano de melhoria ligado ao Learning Studio.',
    prerequisitePhases: ['F5', 'F7'],
  },
];

function inferCompetencyCategory(label: string): CompetencyCategory {
  const normalized = label.toLowerCase();
  if (/lider|gest|estratég|equip|govern|decis/.test(normalized)) return 'leadership';
  if (/comunic|portugu|língua|escrit|oratór|inglês|apresent/.test(normalized)) return 'communication';
  if (/anális|dados|estatíst|matem|risco|finanç|econom|pesquis|investiga/.test(normalized)) {
    return 'analytical';
  }
  if (/engenh|informát|program|ia|llm|software|sistema|cripto|tecnolog/.test(normalized)) {
    return 'technical';
  }
  return 'domain';
}

function buildSeedCompetenciesFromUser(user: UserProfile): CareerCompetencySeed[] {
  const now = new Date().toISOString();
  const candidates: Array<{ name: string; disciplines: string[] }> = [];

  if (user.profileType === 'professional') {
    for (const track of user.onboarding.executiveContext.competencyTracks) {
      if (track.trim()) {
        candidates.push({ name: track.trim(), disciplines: [track.trim()] });
      }
    }
  } else if (user.profileType === 'general_education') {
    for (const domain of user.onboarding.focusDomains.slice(0, 4)) {
      if (domain.trim()) {
        candidates.push({ name: `Base de ${domain.trim()}`, disciplines: [domain.trim()] });
      }
    }
  } else {
    for (const domain of user.onboarding.focusDomains.slice(0, 4)) {
      if (domain.trim()) {
        candidates.push({ name: domain.trim(), disciplines: [domain.trim()] });
      }
    }
  }

  const unique = new Map<string, CareerCompetencySeed>();
  for (const item of candidates) {
    const key = item.name.toLowerCase();
    if (!unique.has(key)) {
      unique.set(key, {
        id: `comp_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
        name: item.name,
        category: inferCompetencyCategory(item.name),
        linkedDisciplines: item.disciplines,
        originPhase: 'F1',
        createdAt: now,
      });
    }
  }

  return Array.from(unique.values());
}

function buildDefaultCareerProfile(user: UserProfile): CareerFoundationProfile {
  const now = new Date().toISOString();
  let currentRoleOrStage = user.courseOrFocus?.trim() || '';
  if (!currentRoleOrStage) {
    if (user.profileType === 'general_education') {
      currentRoleOrStage = `${user.onboarding.schoolContext.gradeLevel} · ${user.onboarding.schoolContext.studyTrack}`;
    } else if (user.profileType === 'university') {
      currentRoleOrStage =
        user.onboarding.universityCourse?.trim() ||
        `Estudante Universitário (${user.onboarding.universitySemester || 'Em curso'})`;
    } else if (user.profileType === 'professional') {
      const seniorityLabel =
        user.onboarding.executiveContext.seniority === 'executive'
          ? 'Liderança / Direcção'
          : user.onboarding.executiveContext.seniority === 'manager'
            ? 'Gestão / Coordenação'
            : 'Especialista / Analista';
      currentRoleOrStage = `${seniorityLabel} · ${user.institution || 'Contexto Profissional'}`;
    } else {
      currentRoleOrStage = 'Aprendizagem Autónoma / Investigação Independente';
    }
  }

  const rawInterests =
    user.profileType === 'general_education'
      ? [
          ...user.onboarding.schoolContext.vocationalInterests.filter(
            (i) => i.trim() && !i.toLowerCase().includes('ainda estou a descobrir'),
          ),
          ...user.onboarding.focusDomains,
        ]
      : user.profileType === 'professional'
        ? [
            ...user.onboarding.executiveContext.competencyTracks,
            ...user.onboarding.focusDomains,
          ]
        : [...user.onboarding.focusDomains];

  const careerInterests = Array.from(new Set(rawInterests.map((v) => v.trim()).filter(Boolean))).slice(
    0,
    8,
  );

  return {
    ownerId: user.id,
    currentRoleOrStage,
    targetRoleOrDirection: '',
    horizon: user.profileType === 'general_education' ? 'exploring' : '12_months',
    careerInterests,
    priorityCompetencies: buildSeedCompetenciesFromUser(user),
    futureSelfNote: user.onboarding.goal30Days?.trim() || '',
    updatedAt: now,
  };
}

export function getOrCreateCareerProfile(user: UserProfile): CareerFoundationProfile {
  const existing = foundationStore.careerProfileRepo.findByOwner(user.id);
  if (existing) {
    return existing;
  }
  const initial = buildDefaultCareerProfile(user);
  return foundationStore.careerProfileRepo.save(initial);
}

export function updateCareerProfileForUser(
  user: UserProfile,
  patch: CareerProfileUpdatePayload,
): CareerFoundationProfile {
  const existing = getOrCreateCareerProfile(user);
  const now = new Date().toISOString();

  const updatedCompetencies: CareerCompetencySeed[] =
    patch.priorityCompetencies !== undefined
      ? patch.priorityCompetencies.map((item) => {
          const prev = item.id
            ? existing.priorityCompetencies.find((c) => c.id === item.id)
            : undefined;
          return {
            id: prev?.id ?? `comp_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
            name: item.name.trim(),
            category: item.category,
            linkedDisciplines: Array.from(
              new Set(item.linkedDisciplines.map((d) => d.trim()).filter(Boolean)),
            ).slice(0, 6),
            originPhase: prev?.originPhase ?? 'F1',
            notes: item.notes?.trim() || undefined,
            createdAt: prev?.createdAt ?? now,
          };
        })
      : existing.priorityCompetencies;

  const updated: CareerFoundationProfile = {
    ownerId: user.id,
    currentRoleOrStage:
      patch.currentRoleOrStage !== undefined
        ? patch.currentRoleOrStage.trim()
        : existing.currentRoleOrStage,
    targetRoleOrDirection:
      patch.targetRoleOrDirection !== undefined
        ? patch.targetRoleOrDirection.trim()
        : existing.targetRoleOrDirection,
    horizon: patch.horizon ?? existing.horizon,
    careerInterests:
      patch.careerInterests !== undefined
        ? Array.from(new Set(patch.careerInterests.map((i) => i.trim()).filter(Boolean))).slice(0, 12)
        : existing.careerInterests,
    priorityCompetencies: updatedCompetencies,
    futureSelfNote:
      patch.futureSelfNote !== undefined ? patch.futureSelfNote.trim() : existing.futureSelfNote,
    updatedAt: now,
  };

  return foundationStore.careerProfileRepo.save(updated);
}

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function matchCompetencies(
  textCandidates: string[],
  competencies: CareerCompetencySeed[],
): string[] {
  const haystack = normalizeToken(textCandidates.filter(Boolean).join(' '));
  if (!haystack) return [];

  const matched: string[] = [];
  for (const comp of competencies) {
    const terms = [comp.name, ...comp.linkedDisciplines]
      .map(normalizeToken)
      .flatMap((t) => t.split(/[^a-z0-9]+/))
      .filter((w) => w.length >= 4);

    if (terms.some((term) => haystack.includes(term))) {
      matched.push(comp.name);
    }
  }
  return matched;
}

export function getCareerHubOverviewForUser(user: UserProfile): CareerHubOverview {
  const profile = getOrCreateCareerProfile(user);
  const documents = foundationStore.documentRepo.listByOwner(user.id);
  const readyDocs = documents.filter((d) => d.status === 'ready');
  const sessions = foundationStore.studioSessionRepo.listByOwner(user.id);

  const evidenceSignals: CareerEvidenceSignal[] = [];

  for (const doc of readyDocs) {
    evidenceSignals.push({
      id: `ev_doc_${doc.id}`,
      kind: 'document',
      title: doc.title,
      discipline: doc.discipline || 'Geral',
      sourcePhase: 'F1',
      sourceRefId: doc.id,
      timestamp: doc.updatedAt,
      matchedCompetencies: matchCompetencies(
        [doc.title, doc.discipline, doc.excerpt],
        profile.priorityCompetencies,
      ),
    });
  }

  let savedArtifacts = 0;
  let verifiedCitations = 0;
  let completedLessons = 0;
  let marginNotes = 0;

  for (const session of sessions) {
    savedArtifacts += session.artifacts.length;
    verifiedCitations += session.citations.length;
    marginNotes += session.notes.length;

    for (const artifact of session.artifacts) {
      evidenceSignals.push({
        id: `ev_art_${artifact.id}`,
        kind: 'studio_artifact',
        title: artifact.title,
        discipline: session.title || 'Learning Studio',
        sourcePhase: 'F2',
        sourceRefId: artifact.id,
        timestamp: artifact.updatedAt,
        matchedCompetencies: matchCompetencies(
          [artifact.title, artifact.content, session.title],
          profile.priorityCompetencies,
        ),
      });
    }

    for (const mod of session.programModules) {
      for (const lesson of mod.lessons) {
        if (lesson.status === 'completed') {
          completedLessons += 1;
          evidenceSignals.push({
            id: `ev_les_${lesson.id}`,
            kind: 'program_lesson',
            title: `${mod.title} — ${lesson.title}`,
            discipline: session.title || 'Programa Teórico',
            sourcePhase: 'F2',
            sourceRefId: lesson.id,
            timestamp: session.updatedAt,
            matchedCompetencies: matchCompetencies(
              [mod.title, lesson.title, lesson.summary, ...lesson.objectives],
              profile.priorityCompetencies,
            ),
          });
        }
      }
    }
  }

  evidenceSignals.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const mappedDisciplines = Array.from(
    new Set([
      ...readyDocs.map((d) => d.discipline).filter(Boolean),
      ...user.onboarding.focusDomains.filter(Boolean),
    ]),
  );

  const competencyReadiness: CareerCompetencyReadiness[] = profile.priorityCompetencies.map(
    (competency) => {
      const matchedSignals = evidenceSignals.filter((s) =>
        s.matchedCompetencies.includes(competency.name),
      );
      return {
        competency,
        realEvidenceCount: matchedSignals.length,
        matchedSourceTitles: matchedSignals.slice(0, 3).map((s) => s.title),
        nextPhaseUnlock:
          'Associação formal em cursos/actividades (F4) e medição de domínio/IKC (F5)',
      };
    },
  );

  const totalRealEvidence = readyDocs.length + savedArtifacts + completedLessons;
  const minorSafeFraming =
    user.profileType === 'general_education' || Boolean(user.safetyProfile?.minorSafeMode);

  const chainStages: CareerChainStage[] = [
    {
      id: 'studio',
      step: 1,
      phaseRange: 'F1–F2 · Activo',
      title: 'Learning Studio',
      status: 'active',
      realMetricLabel: `${readyDocs.length} fonte(s) · ${sessions.length} sessão(ões)`,
      description:
        'Leitura activa, Smart Library e diálogo fundamentado com o Tutor Kudu sobre fontes reais.',
    },
    {
      id: 'learning',
      step: 2,
      phaseRange: 'F2–F4 · Em evolução',
      title: 'Aprendizagem',
      status: 'building',
      realMetricLabel: `${completedLessons} lição(ões) concluída(s) · ${savedArtifacts} artefacto(s)`,
      description:
        'Programas teóricos hoje (F2) expandidos para Course Builder e actividades práticas na Fase F4.',
    },
    {
      id: 'evidence',
      step: 3,
      phaseRange: 'F2 → F5 · Em construção',
      title: 'Evidências',
      status: 'building',
      realMetricLabel: `${totalRealEvidence} registo(s) · ${verifiedCitations} citação(ões) RAG`,
      description:
        'Artefactos e leituras já recolhidos agora; Smart Revision, flashcards, quizzes e IKC entram na F5.',
    },
    {
      id: 'competencies',
      step: 4,
      phaseRange: 'F4–F5 · Contrato preparado',
      title: 'Competências (MICK)',
      status: 'building',
      realMetricLabel: `${profile.priorityCompetencies.length} competência(s) mapeada(s)`,
      description:
        'Estrutura de competências já persistida na conta para ligar cursos (F4) e evidências verificadas (F5).',
    },
    {
      id: 'career_hub',
      step: 5,
      phaseRange: 'F7 · Planeado',
      title: minorSafeFraming ? 'Orientação Vocacional' : 'Career Hub',
      status: 'planned',
      realMetricLabel: '13 ecrãs mapeados (SCR-127..141)',
      description: minorSafeFraming
        ? 'Orientação vocacional, metas académicas e descoberta de áreas futuras com protecção de menores.'
        : 'MICK, rotas profissionais, Diálogo Socrático de carreira e projecção Future Self.',
    },
    {
      id: 'opportunities',
      step: 6,
      phaseRange: 'F6–F7 · Futuro com parceiros',
      title: minorSafeFraming ? 'Percursos Académicos' : 'Oportunidades Profissionais',
      status: 'planned',
      realMetricLabel: 'Após F6 (Instituições & Parceiros)',
      description: minorSafeFraming
        ? 'Ligação futura a cursos superiores, bolsas e programas educativos validados.'
        : 'Badges verificáveis, dossiers de candidatura e entrevistas apenas com parceiros reais na F7.',
    },
  ];

  return {
    profile,
    minorSafeFraming,
    evidenceSummary: {
      readyDocuments: readyDocs.length,
      studioSessions: sessions.length,
      savedArtifacts,
      verifiedCitations,
      completedLessons,
      marginNotes,
      mappedDisciplines,
    },
    evidenceSignals: evidenceSignals.slice(0, 12),
    competencyReadiness,
    chainStages,
    f7Screens: CANONICAL_F7_SCREENS,
  };
}
