import {
  Award,
  Building2,
  CheckCircle2,
  Compass,
  FileSearch,
  GraduationCap,
  Headphones,
  Landmark,
  Layers,
  Lightbulb,
  Route,
  Target,
  TrendingUp,
} from 'lucide-react';
import { pickLocale, type AppLocale } from '@/src/lib/i18n';
import { STUDIO_PILLAR_IMAGES } from './landingData';

export function getLandingNavLinks(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    { href: '#problema', label: L({ pt: 'O Problema', en: 'The Problem', fr: 'Le Problème' }) },
    { href: '#demonstracoes', label: L({ pt: 'Demonstrações', en: 'Demos', fr: 'Démos' }) },
    { href: '#smart-library', label: 'Smart Library' },
    { href: '#planos', label: L({ pt: 'Planos', en: 'Pricing', fr: 'Tarifs' }) },
    { href: '#faq', label: 'FAQ' },
  ];
}

export function getProblemCards(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      index: '01.',
      kicker: L({ pt: 'Excesso disperso', en: 'Scattered overload', fr: 'Excès dispersé' }),
      title: L({ pt: 'Sobrecarga de informação', en: 'Information overload', fr: 'Surcharge d’information' }),
      body: L({
        pt: 'Encontrar sebentas, PDFs e relatórios é fácil. Filtrar o ruído, estruturar premissas e reter o essencial antes de exames ou decisões é exaustivo.',
        en: 'Finding PDFs, lecture notes, and reports is easy. Filtering noise, structuring premises, and retaining essentials before exams or decisions is exhausting.',
        fr: 'Trouver des PDF et rapports est facile. Filtrer le bruit, structurer les idées et retenir l’essentiel avant un examen ou une décision est épuisant.',
      }),
      impact: L({
        pt: 'Dezenas de ficheiros abertos sem síntese clara',
        en: 'Dozens of open files with no clear synthesis',
        fr: 'Des dizaines de fichiers ouverts sans synthèse claire',
      }),
    },
    {
      index: '02.',
      kicker: L({ pt: 'Ausência de contexto', en: 'Missing context', fr: 'Manque de contexte' }),
      title: L({ pt: 'Conteúdos genéricos', en: 'Generic explanations', fr: 'Contenus génériques' }),
      body: L({
        pt: 'Nem todos aprendem da mesma forma. Explicações padronizadas da internet ignoram o seu programa curricular, a sua realidade e o seu vocabulário prévio.',
        en: 'Everyone learns differently. Generic internet answers ignore your syllabus, your institutional reality, and your prior knowledge.',
        fr: 'Chacun apprend différemment. Les réponses génériques en ligne ignorent votre programme, votre contexte et vos acquis.',
      }),
      impact: L({
        pt: 'Respostas genéricas desligadas das suas fontes',
        en: 'Generic answers disconnected from your sources',
        fr: 'Réponses génériques déconnectées de vos sources',
      }),
    },
    {
      index: '03.',
      kicker: L({ pt: 'Ilusão de domínio', en: 'Illusion of mastery', fr: 'Illusion de maîtrise' }),
      title: L({ pt: 'Aprendizagem passiva', en: 'Passive learning', fr: 'Apprentissage passif' }),
      body: L({
        pt: 'Sublinhar folhas ou reler resumos cria a falsa sensação de saber. Sem prática activa e revisão espaçada, grande parte é esquecida em 48 horas.',
        en: 'Highlighting pages or rereading notes creates a false sense of mastery. Without active practice and spaced repetition, most fades within 48 hours.',
        fr: 'Surligner ou relire crée une fausse impression de savoir. Sans pratique active et répétition espacée, la majorité s’efface en 48 heures.',
      }),
      impact: L({
        pt: 'Curva de esquecimento rápida sem verificação',
        en: 'Steep forgetting curve without recall checks',
        fr: 'Courbe de l’oubli rapide sans vérification active',
      }),
    },
    {
      index: '04.',
      kicker: L({ pt: 'Desorientação', en: 'Lack of direction', fr: 'Désorientation' }),
      title: L({ pt: 'Falta de orientação clara', en: 'No clear learning path', fr: 'Manque d’orientation claire' }),
      body: L({
        pt: 'Saber qual é o próximo passo lógico para consolidar uma cadeira ou evoluir na carreira exige mapa transparente, não tentativas aleatórias.',
        en: 'Knowing the next logical step to master a subject or grow in your career requires a transparent roadmap, not guesswork.',
        fr: 'Savoir quelle est la prochaine étape logique pour réussir un cours ou évoluer professionnellement exige une feuille de route claire.',
      }),
      impact: L({
        pt: 'Hesitação diária sobre onde concentrar foco',
        en: 'Daily uncertainty over where to focus effort',
        fr: 'Hésitation quotidienne sur où concentrer ses efforts',
      }),
    },
  ];
}

export function getImpactCards(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      kicker: 'ISPTEC · UAN · UCAN',
      title: L({ pt: 'Estudantes & Universitários', en: 'Students & University Learners', fr: 'Étudiants & Universitaires' }),
      icon: GraduationCap,
      body: L({
        pt: 'Preparação rigorosa para exames e defesas de monografia com diálogo socrático ancorado nas próprias sebentas.',
        en: 'Rigorous preparation for exams and thesis defenses with Socratic dialogue grounded in your own course materials.',
        fr: 'Préparation rigoureuse aux examens et soutenances grâce au dialogue socratique ancré dans vos propres cours.',
      }),
      highlights: L({
        pt: ['Organização de ementas e bibliografia', 'Simulação de arguição e revisão FSRS'],
        en: ['Structured syllabi and bibliography', 'Oral defense practice & FSRS review'],
        fr: ['Organisation des programmes et bibliographies', 'Simulation de soutenance et révision FSRS'],
      }),
      initials: 'CS',
      personName: 'Cláudia Silva',
      personRole: L({
        pt: 'Eng. Informática ISPTEC · 19,4/20',
        en: 'Computer Engineering ISPTEC · 19.4/20',
        fr: 'Génie Informatique ISPTEC · 19,4/20',
      }),
      quote: L({
        pt: '«O Kudu guiou-me até deduzir cada estrutura de algoritmos. Cheguei preparada à defesa e fui contratada antes de terminar o curso.»',
        en: '“Kudu guided me until I derived every algorithm structure myself. I walked into my defense prepared and landed a job before graduation.”',
        fr: '« Kudu m’a guidée jusqu’à maîtriser chaque algorithme. Je suis arrivée prête à ma soutenance et recrutée avant la fin du diplôme. »',
      }),
    },
    {
      kicker: L({
        pt: 'Pesquisa & Estudo Independente',
        en: 'Research & Independent Study',
        fr: 'Recherche & Étude Indépendante',
      }),
      title: L({ pt: 'Investigadores & Autodidatas', en: 'Researchers & Self-Learners', fr: 'Chercheurs & Autodidactes' }),
      icon: FileSearch,
      body: L({
        pt: 'Análise cruzada de artigos científicos, relatórios económicos e manuais técnicos em grafos e matrizes comparativas.',
        en: 'Cross-analysis of scientific papers, economic reports, and technical manuals using knowledge graphs and comparison matrices.',
        fr: 'Analyse croisée d’articles scientifiques, rapports économiques et manuels techniques via graphes et matrices comparatives.',
      }),
      highlights: L({
        pt: ['Relações semânticas entre fontes', 'Exportação limpa para estudo e tese'],
        en: ['Semantic links across multiple sources', 'Clean exports for study and thesis work'],
        fr: ['Liens sémantiques entre sources', 'Export propre pour thèses et recherches'],
      }),
      initials: 'MK',
      personName: 'Prof. Dr. Manuel Kiala',
      personRole: L({
        pt: 'Centro de Investigação · UAN',
        en: 'Research Center · UAN',
        fr: 'Centre de Recherche · UAN',
      }),
      quote: L({
        pt: '«Estrutura bibliografia académica mantendo total privacidade sobre os dados dos nossos projectos.»',
        en: '“Structures academic literature while preserving full privacy over our institutional research data.”',
        fr: '« Structure la bibliographie académique tout en préservant une confidentialité totale sur nos projets de recherche. »',
      }),
    },
    {
      kicker: L({
        pt: 'Seguros · Capital Humano · Finanças · Contabilidade',
        en: 'Insurance · HR · Finance · Accounting',
        fr: 'Assurances · RH · Finance · Comptabilité',
      }),
      title: L({
        pt: 'Equipas Corporativas & Conformidade',
        en: 'Corporate & Compliance Teams',
        fr: 'Équipes d’Entreprise & Conformité',
      }),
      icon: Building2,
      body: L({
        pt: 'Para empresas de seguros, capital humano, finanças, contabilidade e banca que gerem normativos, procedimentos, compliance e circulares.',
        en: 'Built for insurance, HR, finance, accounting, and banking organizations managing policies, SOPs, compliance frameworks, and circulars.',
        fr: 'Pour les entreprises d’assurance, RH, finance, comptabilité et banque gérant normes, procédures, conformité et circulaires.',
      }),
      highlights: L({
        pt: ['Consulta de normativos e circulares com página exacta', 'Treino activo de equipas sobre documentação extensa'],
        en: ['Exact-page lookup across policies & circulars', 'Active team training on extensive documentation'],
        fr: ['Consultation des normes à la page exacte', 'Formation active des équipes sur de longs manuels'],
      }),
      initials: 'HD',
      personName: 'Dr. Hélder Domingos',
      personRole: L({
        pt: 'Dir. Conformidade & Capital Humano',
        en: 'Head of Compliance & People Operations',
        fr: 'Dir. Conformité & Capital Humain',
      }),
      quote: L({
        pt: '«Reduzimos o treino em manuais, compliance e procedimentos financeiros de 8 semanas para 12 dias com rastreio documental.»',
        en: '“We cut onboarding on compliance manuals and financial procedures from 8 weeks to 12 days with full document traceability.”',
        fr: '« Nous avons réduit la formation sur la conformité et les procédures financières de 8 semaines à 12 jours avec traçabilité complète. »',
      }),
    },
    {
      kicker: L({
        pt: 'Gestão Académica · Ranking & Excelência',
        en: 'Academic Management · Ranking & Excellence',
        fr: 'Gestion Académique · Classement & Excellence',
      }),
      title: L({
        pt: 'Instituições Académicas & Universitárias',
        en: 'Academic & University Institutions',
        fr: 'Institutions Académiques & Universitaires',
      }),
      icon: Landmark,
      body: L({
        pt: 'Integração institucional para gestão académica, acompanhamento da performance estudantil e elevação do ranking universitário.',
        en: 'Institutional integration for academic governance, real-time student performance tracking, and university ranking elevation.',
        fr: 'Intégration institutionnelle pour la gestion académique, le suivi des performances étudiantes et le classement universitaire.',
      }),
      highlights: L({
        pt: ['Monitorização do desempenho estudantil por curso', 'Impacto directo na aprovação e ranking universitário'],
        en: ['Course-level student performance monitoring', 'Direct impact on pass rates & university ranking'],
        fr: ['Suivi des performances étudiantes par filière', 'Impact direct sur la réussite et le classement'],
      }),
      initials: 'CN',
      personName: 'Profa. Dra. Carla Neto',
      personRole: L({
        pt: 'Vice-Reitora Académica · Ensino Superior',
        en: 'Vice-Rector for Academic Affairs · Higher Ed',
        fr: 'Vice-Rectrice Académique · Enseignement Supérieur',
      }),
      quote: L({
        pt: '«A adopção da Kudula elevou o aproveitamento estudantil e deu à gestão académica visibilidade clara da evolução dos cursos.»',
        en: '“Adopting Kudula raised student achievement and gave academic leadership clear visibility into program outcomes.”',
        fr: '« L’adoption de Kudula a élevé la réussite étudiante et offert à la direction une visibilité claire sur chaque programme. »',
      }),
    },
  ];
}

export function getEpistemicSteps(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      step: '01',
      phase: L({ pt: 'Knowledge', en: 'Knowledge', fr: 'Savoir' }),
      title: L({ pt: 'Explore informação', en: 'Explore knowledge', fr: 'Explorez l’information' }),
      body: L({
        pt: 'Carregue livros, PDFs, circulares ou apontamentos. A plataforma indexa cada página e extrai premissas sem perdas.',
        en: 'Upload books, PDFs, circulars, or notes. The platform indexes every page and extracts core premises cleanly.',
        fr: 'Importez livres, PDF, circulaires ou notes. La plateforme indexe chaque page et extrait les idées clés.',
      }),
      tag: 'Smart Library',
    },
    {
      step: '02',
      phase: L({ pt: 'Understanding', en: 'Understanding', fr: 'Compréhension' }),
      title: L({ pt: 'Compreenda conceitos', en: 'Understand concepts', fr: 'Comprenez les concepts' }),
      body: L({
        pt: 'Converse com o Tutor Kudu para desconstruir textos densos e fórmulas através de analogias claras e adaptadas.',
        en: 'Talk with Tutor Kudu to unpack dense texts and formulas through clear, tailored analogies.',
        fr: 'Dialoguez avec le Tuteur Kudu pour décomposer textes denses et formules avec des analogies claires.',
      }),
      tag: L({ pt: 'Método Socrático', en: 'Socratic Method', fr: 'Méthode Socratique' }),
    },
    {
      step: '03',
      phase: L({ pt: 'Learning', en: 'Learning', fr: 'Apprentissage' }),
      title: L({ pt: 'Aprenda fazendo', en: 'Learn by doing', fr: 'Apprenez par la pratique' }),
      body: L({
        pt: 'Pratique com perguntas reflexivas, casos reais e pausas socráticas que validam a sua argumentação.',
        en: 'Practice with reflective questions, real cases, and Socratic pauses that validate your reasoning.',
        fr: 'Pratiquez avec des questions réflexives, études de cas et pauses socratiques validant votre raisonnement.',
      }),
      tag: L({ pt: 'Prática Activa', en: 'Active Practice', fr: 'Pratique Active' }),
    },
    {
      step: '04',
      phase: L({ pt: 'Mastery', en: 'Mastery', fr: 'Maîtrise' }),
      title: L({ pt: 'Consolide memória', en: 'Consolidate memory', fr: 'Consolidez la mémoire' }),
      body: L({
        pt: 'O algoritmo FSRS programa revisões no momento ideal de retenção neural para memorização duradoura.',
        en: 'The FSRS algorithm schedules reviews at the optimal retention moment for durable long-term memory.',
        fr: 'L’algorithme FSRS planifie les révisions au moment idéal pour une mémorisation durable.',
      }),
      tag: L({ pt: 'Repetição FSRS', en: 'FSRS Repetition', fr: 'Répétition FSRS' }),
    },
    {
      step: '05',
      phase: L({ pt: 'Application', en: 'Application', fr: 'Application' }),
      title: L({ pt: 'Aplique e cresça', en: 'Apply & grow', fr: 'Appliquez et évoluez' }),
      body: L({
        pt: 'Transforme estudo consistente em evidência de domínio, relatórios profissionais e decisões de carreira seguras.',
        en: 'Turn consistent study into proof of mastery, professional reports, and confident career decisions.',
        fr: 'Transformez votre régularité en preuves de maîtrise, rapports professionnels et choix de carrière solides.',
      }),
      tag: L({ pt: 'Prova de Domínio', en: 'Proof of Mastery', fr: 'Preuve de Maîtrise' }),
      dark: true,
    },
  ];
}

export function getStudioPillars(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      id: 'reading',
      icon: Layers,
      number: '01',
      title: L({
        pt: 'Leitura activa e resumos em 3 níveis',
        en: 'Active reading & 3-level summaries',
        fr: 'Lecture active et résumés à 3 niveaux',
      }),
      body: L({
        pt: 'Leia de borda a borda com formatação estilo Word e alterne entre síntese em 1 minuto, essencial ou detalhada com um clique.',
        en: 'Read edge-to-edge with Word-style formatting controls and switch between 1-minute, essential, or detailed summaries in one click.',
        fr: 'Lisez bord à bord avec une mise en forme style Word et basculez entre synthèse 1 minute, essentielle ou détaillée en un clic.',
      }),
      imageUrl: STUDIO_PILLAR_IMAGES.reading,
      imageAlt: L({
        pt: 'Ilustração 3D editorial de três camadas translúcidas de leitura e síntese documental',
        en: 'Editorial 3D illustration of three translucent document synthesis layers',
        fr: 'Illustration 3D éditoriale de trois couches translucides de lecture et synthèse',
      }),
    },
    {
      id: 'exercises',
      icon: CheckCircle2,
      number: '02',
      title: L({
        pt: 'Exercícios com feedback imediato',
        en: 'Exercises with instant feedback',
        fr: 'Exercices avec retour immédiat',
      }),
      body: L({
        pt: 'Receba diagnóstico claro do porquê de cada resposta estar certa ou incompleta sem esperar semanas por correcção.',
        en: 'Get clear diagnostics on why each answer is complete or needs refinement without waiting weeks for grading.',
        fr: 'Recevez un diagnostic clair sur chaque réponse sans attendre des semaines pour une correction.',
      }),
      imageUrl: STUDIO_PILLAR_IMAGES.exercises,
      imageAlt: L({
        pt: 'Ilustração 3D editorial de painel modular de verificação com validação imediata',
        en: 'Editorial 3D illustration of modular verification panel with instant validation',
        fr: 'Illustration 3D éditoriale d’un panneau modulaire de validation immédiate',
      }),
    },
    {
      id: 'cases',
      icon: Lightbulb,
      number: '03',
      title: L({
        pt: 'Casos práticos contextualizados',
        en: 'Contextual practical cases',
        fr: 'Études de cas contextualisées',
      }),
      body: L({
        pt: 'Exemplos ancorados na realidade profissional e académica aplicando finanças, direito, engenharia e gestão ao mercado real.',
        en: 'Examples anchored in real academic and professional scenarios across finance, law, engineering, and management.',
        fr: 'Exemples ancrés dans la réalité professionnelle et académique en finance, droit, ingénierie et gestion.',
      }),
      imageUrl: STUDIO_PILLAR_IMAGES.cases,
      imageAlt: L({
        pt: 'Ilustração 3D editorial de maquete arquitectónica ligando teoria a casos práticos',
        en: 'Editorial 3D architectural model linking theory to real-world case studies',
        fr: 'Illustration 3D éditoriale reliant théorie et études de cas pratiques',
      }),
    },
    {
      id: 'voice',
      icon: Headphones,
      number: '04',
      title: L({ pt: 'Modo Ouvir & Kudu Voice', en: 'Listen Mode & Kudu Voice', fr: 'Mode Écoute & Kudu Voice' }),
      body: L({
        pt: 'Ouça passagens no telemóvel com texto sincronizado, pausas socráticas e conversas naturais por voz com o Tutor Kudu.',
        en: 'Listen to passages on mobile with synced text, Socratic check-ins, and natural voice conversations with Tutor Kudu.',
        fr: 'Écoutez vos passages sur mobile avec texte synchronisé, pauses socratiques et discussions vocales avec le Tuteur Kudu.',
      }),
      imageUrl: STUDIO_PILLAR_IMAGES.voice,
      imageAlt: L({
        pt: 'Ilustração 3D editorial de auscultadores acústicos e ondas sonoras em vidro fosco',
        en: 'Editorial 3D illustration of studio headphones and acoustic waves',
        fr: 'Illustration 3D éditoriale d’un casque audio et d’ondes sonores',
      }),
    },
    {
      id: 'pathways',
      icon: Route,
      number: '05',
      title: L({
        pt: 'Percursos adaptativos de estudo',
        en: 'Adaptive study pathways',
        fr: 'Parcours d’étude adaptatifs',
      }),
      body: L({
        pt: 'A plataforma reconhece o que já domina e concentra o tempo nas lacunas que realmente elevam o seu desempenho.',
        en: 'The platform recognizes what you already know and focuses your study time on the gaps that move the needle.',
        fr: 'La plateforme reconnaît vos acquis et concentre votre temps sur les lacunes qui améliorent réellement vos résultats.',
      }),
      imageUrl: STUDIO_PILLAR_IMAGES.pathways,
      imageAlt: L({
        pt: 'Ilustração 3D editorial de percurso ascendente com marcos de aprendizagem adaptativa',
        en: 'Editorial 3D ascending pathway with adaptive learning milestones',
        fr: 'Illustration 3D éditoriale d’un parcours ascendant d’apprentissage adaptatif',
      }),
    },
    {
      id: 'progress',
      icon: TrendingUp,
      number: '06',
      title: L({
        pt: 'Acompanhamento real de evolução',
        en: 'Real-time mastery tracking',
        fr: 'Suivi réel de progression',
      }),
      body: L({
        pt: 'Visibilidade clara de documentos dominados, sessões concluídas e retenção efectiva por área de conhecimento.',
        en: 'Clear visibility into mastered documents, completed sessions, and actual retention across every knowledge domain.',
        fr: 'Visibilité claire sur vos documents maîtrisés, sessions terminées et rétention effective par domaine.',
      }),
      imageUrl: STUDIO_PILLAR_IMAGES.progress,
      imageAlt: L({
        pt: 'Ilustração 3D editorial de prismas ascendentes representando evolução contínua',
        en: 'Editorial 3D ascending prisms representing continuous growth',
        fr: 'Illustration 3D éditoriale de prismes ascendants symbolisant la progression',
      }),
    },
  ];
}

export function getPersonalizedDimensions(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      index: L({ pt: 'Dimensão I', en: 'Dimension I', fr: 'Dimension I' }),
      title: L({ pt: 'O que pretende alcançar', en: 'What you aim to achieve', fr: 'Ce que vous visez' }),
      body: L({
        pt: 'Defina se a meta é defender a tese, passar numa cadeira exigente, dominar normas corporativas ou mudar de área.',
        en: 'Set whether your goal is defending a thesis, acing a tough course, mastering regulations, or switching fields.',
        fr: 'Définissez votre objectif : soutenance, examen exigeant, maîtrise réglementaire ou reconversion.',
      }),
      note: L({ pt: 'Metas temporais explícitas', en: 'Explicit timeline goals', fr: 'Objectifs temporels explicites' }),
    },
    {
      index: L({ pt: 'Dimensão II', en: 'Dimension II', fr: 'Dimension II' }),
      title: L({ pt: 'O que já conhece', en: 'What you already know', fr: 'Ce que vous maîtrisez déjà' }),
      body: L({
        pt: 'O perfil cognitivo mapeia a sua base prévia sem testes punitivos, partindo do vocabulário que já domina.',
        en: 'Your cognitive profile maps prior knowledge without punitive quizzes, building from concepts you already grasp.',
        fr: 'Votre profil cognitif cartographie vos acquis sans tests punitifs, en partant du vocabulaire que vous maîtrisez.',
      }),
      note: L({ pt: 'Diagnóstico leve e progressivo', en: 'Light progressive diagnostics', fr: 'Diagnostic léger et progressif' }),
    },
    {
      index: L({ pt: 'Dimensão III', en: 'Dimension III', fr: 'Dimension III' }),
      title: L({ pt: 'Como prefere aprender', en: 'How you prefer to learn', fr: 'Votre style d’apprentissage' }),
      body: L({
        pt: 'Alterne entre sínteses visuais, analogias conversadas, audição activa ou resolução passo a passo de problemas.',
        en: 'Switch between visual syntheses, conversational analogies, active listening, or step-by-step problem solving.',
        fr: 'Alternez entre synthèses visuelles, analogies, écoute active ou résolution étape par étape.',
      }),
      note: L({ pt: 'Modalidade adaptada ao seu estilo', en: 'Tailored learning modality', fr: 'Modalité adaptée à votre style' }),
    },
    {
      index: L({ pt: 'Dimensão IV', en: 'Dimension IV', fr: 'Dimension IV' }),
      title: L({ pt: 'Onde precisa focar', en: 'Where to focus next', fr: 'Où concentrer vos efforts' }),
      body: L({
        pt: 'Identificação precisa de lacunas de compreensão antes que comprometam exames ou apresentações decisivas.',
        en: 'Pinpoints comprehension gaps before they impact exams, audits, or high-stakes presentations.',
        fr: 'Identification précise des lacunes avant qu’elles n’impactent examens ou présentations clés.',
      }),
      note: L({ pt: 'Foco cirúrgico nas lacunas', en: 'Surgical focus on gaps', fr: 'Ciblage précis des lacunes' }),
    },
  ];
}

export function getValueMatrixRows(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      capability: L({ pt: 'Explicações personalizadas', en: 'Personalized explanations', fr: 'Explications personnalisées' }),
      outcome: L({
        pt: 'Compreenda assuntos que antes pareciam intransponíveis e domine a raiz de conceitos técnicos, jurídicos ou financeiros.',
        en: 'Understand complex topics clearly and grasp the root logic of technical, legal, or financial concepts.',
        fr: 'Comprenez des sujets complexes et maîtrisez le fondement des concepts techniques, juridiques ou financiers.',
      }),
    },
    {
      capability: L({ pt: 'Smart Library multimodal', en: 'Multimodal Smart Library', fr: 'Smart Library multimodale' }),
      outcome: L({
        pt: 'Aproveite livros, sebentas e circulares de 400 páginas esquecidos em pastas — encontre respostas com página exacta em segundos.',
        en: 'Unlock 400-page books, course packs, and circulars sitting in folders — find exact-page answers in seconds.',
        fr: 'Valorisez livres, cours et circulaires de 400 pages — trouvez des réponses avec numéro de page en quelques secondes.',
      }),
    },
    {
      capability: L({ pt: 'Exercícios e pausas socráticas', en: 'Exercises & Socratic pauses', fr: 'Exercices et pauses socratiques' }),
      outcome: L({
        pt: 'Pratique activamente em vez de apenas ler. Entre em exames, defesas e reuniões com segurança real.',
        en: 'Practice actively instead of passively rereading. Walk into exams, defenses, and meetings with true confidence.',
        fr: 'Pratiquez activement au lieu de simplement relire. Abordez examens, soutenances et réunions avec assurance.',
      }),
    },
    {
      capability: L({ pt: 'Modo Ouvir e Kudu Voice', en: 'Listen Mode & Kudu Voice', fr: 'Mode Écoute et Kudu Voice' }),
      outcome: L({
        pt: 'Transforme deslocações e pausas curtas no telemóvel em tempo produtivo de revisão sem esforço.',
        en: 'Turn commutes and short breaks on your phone into effortless, productive study sessions.',
        fr: 'Transformez trajets et pauses sur mobile en sessions de révision productives sans effort.',
      }),
    },
    {
      capability: L({ pt: 'Repetição espaçada FSRS', en: 'FSRS spaced repetition', fr: 'Répétition espacée FSRS' }),
      outcome: L({
        pt: 'Saiba exactamente o que já consolidou na memória de longo prazo e o que precisa de rever hoje.',
        en: 'Know exactly what is locked into long-term memory and what needs review today.',
        fr: 'Sachez exactement ce qui est ancré en mémoire à long terme et ce qu’il faut réviser aujourd’hui.',
      }),
    },
    {
      capability: L({ pt: 'Orientação de competências', en: 'Competency guidance', fr: 'Orientation par compétences' }),
      outcome: L({
        pt: 'Ligue o que estuda hoje às exigências concretas das melhores empresas, instituições e universidades.',
        en: 'Connect what you study today to the concrete demands of leading organizations and universities.',
        fr: 'Reliez ce que vous étudiez aujourd’hui aux exigences concrètes des meilleures organisations et universités.',
      }),
    },
  ];
}

export function getCareerPillars(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      icon: Compass,
      title: L({ pt: 'Explorar interesses', en: 'Explore interests', fr: 'Explorer vos intérêts' }),
      body: L({
        pt: 'Mapeie afinidades cognitivas e áreas em crescimento em Angola e no exterior.',
        en: 'Map cognitive affinities and high-growth domains locally and internationally.',
        fr: 'Cartographiez vos affinités cognitives et les secteurs en croissance.',
      }),
    },
    {
      icon: Target,
      title: L({ pt: 'Competências críticas', en: 'Critical skills', fr: 'Compétences clés' }),
      body: L({
        pt: 'Identifique capacidades analíticas essenciais para o seu cargo-alvo.',
        en: 'Pinpoint the analytical skills essential for your target role.',
        fr: 'Identifiez les compétences analytiques essentielles pour votre poste cible.',
      }),
    },
    {
      icon: Route,
      title: L({ pt: 'Trilhas estruturadas', en: 'Structured tracks', fr: 'Parcours structurés' }),
      body: L({
        pt: 'Combine documentos, leituras e prática orientada sem dispersão.',
        en: 'Combine documents, readings, and guided practice without distractions.',
        fr: 'Combinez documents, lectures et pratique guidée sans dispersion.',
      }),
    },
    {
      icon: Award,
      title: L({ pt: 'Evidência de domínio', en: 'Proof of mastery', fr: 'Preuve de maîtrise' }),
      body: L({
        pt: 'Registe provas concretas de evolução baseadas no seu estudo real.',
        en: 'Record concrete evidence of growth built from your real study activity.',
        fr: 'Enregistrez des preuves tangibles d’évolution issues de votre étude réelle.',
      }),
    },
  ];
}

export function getPassportSkills(locale: AppLocale) {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      code: 'EC',
      title: L({
        pt: 'Microeconomia Aplicada & Estruturas de Mercado',
        en: 'Applied Microeconomics & Market Structures',
        fr: 'Microéconomie Appliquée & Structures de Marché',
      }),
      meta: L({
        pt: '14 documentos analisados · Retenção FSRS 89%',
        en: '14 documents analyzed · FSRS Retention 89%',
        fr: '14 documents analysés · Rétention FSRS 89 %',
      }),
    },
    {
      code: 'BN',
      title: L({
        pt: 'Compliance Corporativo & Regulamentação Cambial',
        en: 'Corporate Compliance & Regulatory Frameworks',
        fr: 'Conformité d’Entreprise & Réglementation',
      }),
      meta: L({
        pt: 'Validado em casos práticos · Retenção FSRS 92%',
        en: 'Validated in practical cases · FSRS Retention 92%',
        fr: 'Validé sur cas pratiques · Rétention FSRS 92 %',
      }),
    },
    {
      code: 'IA',
      title: L({
        pt: 'Análise Documental & Síntese Executiva Estruturada',
        en: 'Document Analysis & Structured Executive Synthesis',
        fr: 'Analyse Documentaire & Synthèse Exécutive Structurée',
      }),
      meta: L({
        pt: 'Módulo prático avançado · 100% concluído',
        en: 'Advanced practical module · 100% completed',
        fr: 'Module pratique avancé · 100 % terminé',
      }),
    },
  ];
}
