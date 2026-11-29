/**
 * Kudula Career Hub Architectural Foundation Service (Prepared F1/F2 -> Full Launch F7)
 *
 * Implements the strategic product bridge:
 * Learning Studio -> Learning -> Evidence -> Competencies -> Career Hub -> Professional Opportunities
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

type LangBucket = 'pt' | 'en' | 'fr';

function resolveLangBucket(locale?: string | null): LangBucket {
  const lower = (locale ?? 'pt-AO').toLowerCase();
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('fr')) return 'fr';
  return 'pt';
}

function getCanonicalF7Screens(lang: LangBucket): CareerRoadmapScreenSpec[] {
  const pick = (pt: string, en: string, fr: string) =>
    lang === 'en' ? en : lang === 'fr' ? fr : pt;

  const wave1 = pick('Onda 1 · Orientação & Rotas', 'Wave 1 · Guidance & Pathways', 'Vague 1 · Orientation & Parcours');
  const wave2 = pick('Onda 2 · Credenciais & Dossier', 'Wave 2 · Credentials & Dossier', 'Vague 2 · Identifiants & Dossier');
  const wave3 = pick('Onda 3 · Simulação & Entrevistas', 'Wave 3 · Simulation & Interviews', 'Vague 3 · Simulation & Entretiens');

  return [
    {
      code: 'SCR-127',
      title: pick('Career Hub — MICK e Rotas Profissionais', 'Career Hub — MICK & Career Pathways', 'Career Hub — MICK et parcours professionnels'),
      wave: 'wave_1_orientation',
      waveLabel: wave1,
      targetPhase: 'F7',
      status: 'architecture_seeded',
      summary: pick(
        'Mapa Integrado de Competências Kudula (MICK) e percursos profissionais alimentados pelas evidências reais de estudo.',
        'Kudula Integrated Competency Map (MICK) and career pathways powered by real study evidence.',
        'Carte intégrée des compétences Kudula (MICK) et parcours professionnels alimentés par vos preuves d’étude réelles.',
      ),
      prerequisitePhases: ['F1', 'F4', 'F5'],
    },
    {
      code: 'SCR-128',
      title: pick('Diálogo Socrático — Rota Profissional', 'Socratic Dialogue — Career Pathway', 'Dialogue socratique — Parcours professionnel'),
      wave: 'wave_1_orientation',
      waveLabel: wave1,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Exploração orientada com o Tutor Kudu para cruzar interesses, lacunas de competência e metas de carreira.',
        'Guided exploration with Tutor Kudu connecting interests, competency gaps, and career goals.',
        'Exploration guidée avec Tuteur Kudu pour croiser intérêts, écarts de compétences et objectifs de carrière.',
      ),
      prerequisitePhases: ['F2', 'F5'],
    },
    {
      code: 'SCR-129',
      title: pick('Future Self — Projecção e Metas', 'Future Self — Projection & Goals', 'Future Self — Projection et objectifs'),
      wave: 'wave_1_orientation',
      waveLabel: wave1,
      targetPhase: 'F7',
      status: 'architecture_seeded',
      summary: pick(
        'Projecção de objectivos de médio/longo prazo a partir da nota de direcção já guardada na base F1/F2.',
        'Medium and long-term goal projection built from the direction note already persisted in F1/F2.',
        'Projection des objectifs à moyen/long terme à partir de votre note d’orientation déjà sauvegardée.',
      ),
      prerequisitePhases: ['F1', 'F5'],
    },
    {
      code: 'SCR-130',
      title: pick('Carta ao Futuro e Relatório Comparativo', 'Letter to Future Self & Comparative Report', 'Lettre au futur et rapport comparatif'),
      wave: 'wave_1_orientation',
      waveLabel: wave1,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Comparação longitudinal entre metas iniciais, evidências acumuladas e evolução cognitiva ao longo do tempo.',
        'Longitudinal comparison between initial goals, accumulated evidence, and cognitive growth over time.',
        'Comparaison longitudinale entre objectifs initiaux, preuves accumulées et progression cognitive.',
      ),
      prerequisitePhases: ['F5', 'F7'],
    },
    {
      code: 'SCR-141',
      title: pick('Career Hub — Actualização de Cargo', 'Career Hub — Role Update', 'Career Hub — Mise à jour de poste'),
      wave: 'wave_1_orientation',
      waveLabel: wave1,
      targetPhase: 'F7',
      status: 'architecture_seeded',
      summary: pick(
        'Recalibração de funções, transição de carreira e novo mapa de competências prioritárias.',
        'Role recalibration, career transition support, and updated priority competency mapping.',
        'Recalibrage de poste, transition de carrière et nouvelle carte de compétences prioritaires.',
      ),
      prerequisitePhases: ['F1', 'F7'],
    },
    {
      code: 'SCR-131',
      title: pick('Emissão de Badge Profissional', 'Professional Badge Issuance', 'Émission de badge professionnel'),
      wave: 'wave_2_credentials',
      waveLabel: wave2,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Emissão verificável de credenciais ancoradas em provas reais de domínio e avaliação institucional.',
        'Verifiable credential issuance anchored in real mastery evidence and institutional assessment.',
        'Émission vérifiable d’identifiants ancrés dans des preuves réelles de maîtrise et d’évaluation institutionnelle.',
      ),
      prerequisitePhases: ['F5', 'F6'],
    },
    {
      code: 'SCR-132',
      title: pick('Dossier de Candidatura', 'Application Dossier', 'Dossier de candidature'),
      wave: 'wave_2_credentials',
      waveLabel: wave2,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Portfólio estruturado de evidências, artefactos do Learning Studio e competências validadas.',
        'Structured portfolio of evidence, Learning Studio artifacts, and validated competencies.',
        'Portfolio structuré de preuves, d’artefacts du Learning Studio et de compétences validées.',
      ),
      prerequisitePhases: ['F4', 'F5', 'F6'],
    },
    {
      code: 'SCR-133',
      title: pick('Transmissão de Dossier', 'Dossier Sharing & Consent', 'Transmission du dossier'),
      wave: 'wave_2_credentials',
      waveLabel: wave2,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Partilha consentida e auditável do dossier com instituições ou empresas parceiras sob controlo do titular.',
        'Consent-based, auditable dossier sharing with partner institutions or companies under your control.',
        'Partage consenti et auditable du dossier avec des institutions ou entreprises partenaires sous votre contrôle.',
      ),
      prerequisitePhases: ['F6', 'F7'],
    },
    {
      code: 'SCR-134',
      title: pick('Convite para Entrevista', 'Interview Invitation', 'Invitation à un entretien'),
      wave: 'wave_3_interviews',
      waveLabel: wave3,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Recepção e preparação estruturada para entrevistas com empresas e instituições parceiras.',
        'Receiving and preparing structurally for interviews with partner organizations.',
        'Réception et préparation structurée aux entretiens avec des entreprises et institutions partenaires.',
      ),
      prerequisitePhases: ['F6', 'F7'],
    },
    {
      code: 'SCR-135',
      title: pick('Simulação de Entrevista', 'Interview Simulation', 'Simulation d’entretien'),
      wave: 'wave_3_interviews',
      waveLabel: wave3,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Treino interactivo de entrevista técnica e comportamental calibrado ao perfil de competências.',
        'Interactive technical and behavioral interview practice calibrated to your competency profile.',
        'Entraînement interactif aux entretiens techniques et comportementaux calibré sur votre profil.',
      ),
      prerequisitePhases: ['F5', 'F7'],
    },
    {
      code: 'SCR-136',
      title: pick('Clarificação Socrática', 'Socratic Clarification', 'Clarification socratique'),
      wave: 'wave_3_interviews',
      waveLabel: wave3,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Aprofundamento de respostas durante a simulação para desenvolver argumentação fundamentada.',
        'Deepening responses during simulations to sharpen evidence-backed argumentation.',
        'Approfondissement des réponses en simulation pour renforcer une argumentation étayée.',
      ),
      prerequisitePhases: ['F7'],
    },
    {
      code: 'SCR-137',
      title: pick('Retoma da Gravação Oral', 'Oral Recording Review', 'Reprise de l’enregistrement oral'),
      wave: 'wave_3_interviews',
      waveLabel: wave3,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Revisão assistida da expressão oral e clareza técnica em exercícios de simulação.',
        'Assisted review of spoken delivery and technical clarity in simulation exercises.',
        'Révision assistée de l’expression orale et de la clarté technique lors des simulations.',
      ),
      prerequisitePhases: ['F7'],
    },
    {
      code: 'SCR-138',
      title: pick('Avaliação Executiva', 'Executive Evaluation', 'Évaluation exécutive'),
      wave: 'wave_3_interviews',
      waveLabel: wave3,
      targetPhase: 'F7',
      status: 'planned_f7',
      summary: pick(
        'Síntese estruturada de desempenho, pontos fortes e plano de melhoria ligado ao Learning Studio.',
        'Structured performance synthesis, strengths, and an improvement plan linked to Learning Studio.',
        'Synthèse structurée des performances, points forts et plan d’amélioration relié au Learning Studio.',
      ),
      prerequisitePhases: ['F5', 'F7'],
    },
  ];
}

function inferCompetencyCategory(label: string): CompetencyCategory {
  const normalized = label.toLowerCase();
  if (/lider|lead|gest|manag|estratég|strateg|equip|team|govern|decis/.test(normalized)) return 'leadership';
  if (/comunic|communic|portugu|língua|lang|escrit|writ|oratór|inglês|english|apresent|present/.test(normalized)) {
    return 'communication';
  }
  if (/anális|analys|dados|data|estatíst|stat|matem|math|risco|risk|finanç|financ|econom|pesquis|research|investiga/.test(normalized)) {
    return 'analytical';
  }
  if (/engenh|engin|informát|comput|program|ia|ai|llm|software|sistema|system|cripto|tecnolog|tech/.test(normalized)) {
    return 'technical';
  }
  return 'domain';
}

function buildSeedCompetenciesFromUser(user: UserProfile, lang: LangBucket): CareerCompetencySeed[] {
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
        const prefix = lang === 'en' ? 'Foundations of' : lang === 'fr' ? 'Bases de' : 'Base de';
        candidates.push({ name: `${prefix} ${domain.trim()}`, disciplines: [domain.trim()] });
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

function buildDefaultCareerProfile(user: UserProfile, locale?: string): CareerFoundationProfile {
  const lang = resolveLangBucket(locale ?? user.preferences?.locale);
  const pick = (pt: string, en: string, fr: string) =>
    lang === 'en' ? en : lang === 'fr' ? fr : pt;

  const now = new Date().toISOString();
  let currentRoleOrStage = user.courseOrFocus?.trim() || '';
  if (!currentRoleOrStage) {
    if (user.profileType === 'general_education') {
      currentRoleOrStage = `${user.onboarding.schoolContext.gradeLevel} · ${user.onboarding.schoolContext.studyTrack}`;
    } else if (user.profileType === 'university') {
      currentRoleOrStage =
        user.onboarding.universityCourse?.trim() ||
        pick(
          `Estudante Universitário (${user.onboarding.universitySemester || 'Em curso'})`,
          `University Student (${user.onboarding.universitySemester || 'In progress'})`,
          `Étudiant universitaire (${user.onboarding.universitySemester || 'En cours'})`,
        );
    } else if (user.profileType === 'professional') {
      const seniorityLabel =
        user.onboarding.executiveContext.seniority === 'executive'
          ? pick('Liderança / Direcção', 'Executive / Leadership', 'Direction / Leadership')
          : user.onboarding.executiveContext.seniority === 'manager'
            ? pick('Gestão / Coordenação', 'Management / Coordination', 'Gestion / Coordination')
            : pick('Especialista / Analista', 'Specialist / Analyst', 'Spécialiste / Analyste');
      currentRoleOrStage = `${seniorityLabel} · ${user.institution || pick('Contexto Profissional', 'Professional Context', 'Contexte professionnel')}`;
    } else {
      currentRoleOrStage = pick(
        'Aprendizagem Autónoma / Investigação Independente',
        'Self-Directed Learning / Independent Research',
        'Apprentissage autonome / Recherche indépendante',
      );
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
    priorityCompetencies: buildSeedCompetenciesFromUser(user, lang),
    futureSelfNote: user.onboarding.goal30Days?.trim() || '',
    updatedAt: now,
  };
}

export function getOrCreateCareerProfile(user: UserProfile, locale?: string): CareerFoundationProfile {
  const existing = foundationStore.careerProfileRepo.findByOwner(user.id);
  if (existing) {
    return existing;
  }
  const initial = buildDefaultCareerProfile(user, locale);
  return foundationStore.careerProfileRepo.save(initial);
}

export function updateCareerProfileForUser(
  user: UserProfile,
  patch: CareerProfileUpdatePayload,
  locale?: string,
): CareerFoundationProfile {
  const existing = getOrCreateCareerProfile(user, locale);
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

export function getCareerHubOverviewForUser(
  user: UserProfile,
  localeOverride?: string,
): CareerHubOverview {
  const lang = resolveLangBucket(localeOverride ?? user.preferences?.locale);
  const pick = (pt: string, en: string, fr: string) =>
    lang === 'en' ? en : lang === 'fr' ? fr : pt;

  const profile = getOrCreateCareerProfile(user, localeOverride);
  const documents = foundationStore.documentRepo.listByOwner(user.id);
  const readyDocs = documents.filter((d) => d.status === 'ready');
  const sessions = foundationStore.studioSessionRepo.listByOwner(user.id);

  const evidenceSignals: CareerEvidenceSignal[] = [];

  for (const doc of readyDocs) {
    evidenceSignals.push({
      id: `ev_doc_${doc.id}`,
      kind: 'document',
      title: doc.title,
      discipline: doc.discipline || pick('Geral', 'General', 'Général'),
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
            discipline: session.title || pick('Programa Teórico', 'Theoretical Program', 'Programme théorique'),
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
        nextPhaseUnlock: pick(
          'Associação formal em cursos/actividades (F4) e medição de domínio/IKC (F5)',
          'Formal linking in courses/activities (F4) and mastery/IKC measurement (F5)',
          'Association formelle aux cours/activités (F4) et mesure de maîtrise/IKC (F5)',
        ),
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
      phaseRange: pick('F1–F2 · Activo', 'F1–F2 · Active', 'F1–F2 · Actif'),
      title: 'Learning Studio',
      status: 'active',
      realMetricLabel: pick(
        `${readyDocs.length} fonte(s) · ${sessions.length} sessão(ões)`,
        `${readyDocs.length} source(s) · ${sessions.length} session(s)`,
        `${readyDocs.length} source(s) · ${sessions.length} session(s)`,
      ),
      description: pick(
        'Leitura activa, Smart Library e diálogo fundamentado com o Tutor Kudu sobre fontes reais.',
        'Active reading, Smart Library, and source-grounded dialogue with Tutor Kudu.',
        'Lecture active, Smart Library et dialogue ancré sur vos sources réelles avec Tuteur Kudu.',
      ),
    },
    {
      id: 'learning',
      step: 2,
      phaseRange: pick('F2–F4 · Em evolução', 'F2–F4 · Evolving', 'F2–F4 · En évolution'),
      title: pick('Aprendizagem', 'Learning', 'Apprentissage'),
      status: 'building',
      realMetricLabel: pick(
        `${completedLessons} lição(ões) concluída(s) · ${savedArtifacts} artefacto(s)`,
        `${completedLessons} lesson(s) completed · ${savedArtifacts} artifact(s)`,
        `${completedLessons} leçon(s) terminée(s) · ${savedArtifacts} artefact(s)`,
      ),
      description: pick(
        'Programas teóricos hoje (F2) expandidos para Course Builder e actividades práticas na Fase F4.',
        'Theoretical programs today (F2) expanding into Course Builder and hands-on activities in Phase F4.',
        'Programmes théoriques aujourd’hui (F2) étendus au Course Builder et aux activités pratiques en phase F4.',
      ),
    },
    {
      id: 'evidence',
      step: 3,
      phaseRange: pick('F2 → F5 · Em construção', 'F2 → F5 · In progress', 'F2 → F5 · En construction'),
      title: pick('Evidências', 'Evidence', 'Preuves'),
      status: 'building',
      realMetricLabel: pick(
        `${totalRealEvidence} registo(s) · ${verifiedCitations} citação(ões) RAG`,
        `${totalRealEvidence} record(s) · ${verifiedCitations} RAG citation(s)`,
        `${totalRealEvidence} enregistrement(s) · ${verifiedCitations} citation(s) RAG`,
      ),
      description: pick(
        'Artefactos e leituras já recolhidos agora; Smart Revision, flashcards, quizzes e IKC entram na F5.',
        'Artifacts and readings collected today; Smart Revision, flashcards, quizzes, and IKC arrive in F5.',
        'Artefacts et lectures déjà collectés ; Smart Revision, flashcards, quiz et IKC arrivent en F5.',
      ),
    },
    {
      id: 'competencies',
      step: 4,
      phaseRange: pick('F4–F5 · Contrato preparado', 'F4–F5 · Schema ready', 'F4–F5 · Contrat prêt'),
      title: pick('Competências (MICK)', 'Competencies (MICK)', 'Compétences (MICK)'),
      status: 'building',
      realMetricLabel: pick(
        `${profile.priorityCompetencies.length} competência(s) mapeada(s)`,
        `${profile.priorityCompetencies.length} competency(ies) mapped`,
        `${profile.priorityCompetencies.length} compétence(s) cartographiée(s)`,
      ),
      description: pick(
        'Estrutura de competências já persistida na conta para ligar cursos (F4) e evidências verificadas (F5).',
        'Competency structure already persisted on your account to link courses (F4) and verified evidence (F5).',
        'Structure de compétences déjà persistée dans votre compte pour relier cours (F4) et preuves vérifiées (F5).',
      ),
    },
    {
      id: 'career_hub',
      step: 5,
      phaseRange: pick('F7 · Planeado', 'F7 · Planned', 'F7 · Planifié'),
      title: minorSafeFraming
        ? pick('Orientação Vocacional', 'Academic & Vocational Guidance', 'Orientation académique et vocationnelle')
        : 'Career Hub',
      status: 'planned',
      realMetricLabel: pick(
        '13 ecrãs mapeados (SCR-127..141)',
        '13 screens mapped (SCR-127..141)',
        '13 écrans cartographiés (SCR-127..141)',
      ),
      description: minorSafeFraming
        ? pick(
            'Orientação vocacional, metas académicas e descoberta de áreas futuras com protecção de menores.',
            'Academic guidance, study goals, and future field discovery with minor-safe protection.',
            'Orientation vocationnelle, objectifs scolaires et découverte de filières avec protection des mineurs.',
          )
        : pick(
            'MICK, rotas profissionais, Diálogo Socrático de carreira e projecção Future Self.',
            'MICK, career pathways, Socratic career dialogue, and Future Self projection.',
            'MICK, parcours professionnels, dialogue socratique de carrière et projection Future Self.',
          ),
    },
    {
      id: 'opportunities',
      step: 6,
      phaseRange: pick('F6–F7 · Futuro com parceiros', 'F6–F7 · Future with partners', 'F6–F7 · Futur avec partenaires'),
      title: minorSafeFraming
        ? pick('Percursos Académicos', 'Academic Pathways', 'Parcours académiques')
        : pick('Oportunidades Profissionais', 'Professional Opportunities', 'Opportunités professionnelles'),
      status: 'planned',
      realMetricLabel: pick(
        'Após F6 (Instituições & Parceiros)',
        'After F6 (Institutions & Partners)',
        'Après F6 (Institutions et partenaires)',
      ),
      description: minorSafeFraming
        ? pick(
            'Ligação futura a cursos superiores, bolsas e programas educativos validados.',
            'Future links to university degrees, scholarships, and verified educational programs.',
            'Lien futur vers les études supérieures, bourses et programmes éducatifs vérifiés.',
          )
        : pick(
            'Badges verificáveis, dossiers de candidatura e entrevistas apenas com parceiros reais na F7.',
            'Verifiable badges, application dossiers, and interviews strictly with real partners in F7.',
            'Badges vérifiables, dossiers de candidature et entretiens uniquement avec de vrais partenaires en F7.',
          ),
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
    f7Screens: getCanonicalF7Screens(lang),
  };
}
