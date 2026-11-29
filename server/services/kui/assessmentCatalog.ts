/**
 * Kudula User Intelligence (KUI — KUDULA-STR-005)
 * Versioned Exploratory Assessment Catalog & Learning Format Definitions.
 *
 * Principles (§4.3, §4.4, §4.5):
 * - Concrete everyday situations/activities (never abstract labels like "which intelligence are you?").
 * - Exploratory framing ONLY — never clinical, diagnostic, or restrictive.
 * - Ultra-fast completion (~30-45 seconds per module) with immediate useful value.
 * - Fully localized across Portuguese (pt-AO/pt-PT), English (en-US), and French (fr-FR).
 */
import type {
  AccountProfileType,
  KuiAssessmentDefinition,
  KuiAssessmentKind,
  KuiAssessmentRecord,
  KuiDimensionScore,
  KuiLearningFormatPreference,
  MultipleIntelligenceKey,
  RiasecKey,
} from '../../../src/types/contracts.ts';

export type KuiLangBucket = 'pt' | 'en' | 'fr';

export function resolveKuiLang(locale?: string | null): KuiLangBucket {
  const lower = (locale ?? 'pt-AO').toLowerCase();
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('fr')) return 'fr';
  return 'pt';
}

function p(lang: KuiLangBucket, pt: string, en: string, fr: string): string {
  return lang === 'en' ? en : lang === 'fr' ? fr : pt;
}

export interface KuiLearningFormatCatalogItem {
  id: KuiLearningFormatPreference;
  label: string;
  shortDesc: string;
  tutorEffect: string;
}

export function getKuiLearningFormatsCatalog(locale?: string): KuiLearningFormatCatalogItem[] {
  const lang = resolveKuiLang(locale);
  return [
    {
      id: 'practical_examples',
      label: p(lang, 'Exemplos Práticos', 'Practical Examples', 'Exemples pratiques'),
      shortDesc: p(
        lang,
        'Casos reais e analogias do quotidiano',
        'Real-world cases and everyday analogies',
        'Cas réels et analogies du quotidien',
      ),
      tutorEffect: p(
        lang,
        'Ilustra conceitos com casos aplicados e analogias concretas antes da teoria pesada.',
        'Illustrates concepts with applied cases and concrete analogies before heavy theory.',
        'Illustre les concepts avec des cas appliqués et des analogies concrètes avant la théorie dense.',
      ),
    },
    {
      id: 'step_by_step',
      label: p(lang, 'Passo a Passo', 'Step by Step', 'Étape par étape'),
      shortDesc: p(
        lang,
        'Explicações sequenciais e estruturadas',
        'Sequential and structured explanations',
        'Explications séquentielles et structurées',
      ),
      tutorEffect: p(
        lang,
        'Divide temas complexos em etapas curtas, numeradas e fáceis de acompanhar.',
        'Breaks complex topics into short, numbered steps that are easy to follow.',
        'Divise les sujets complexes en étapes courtes, numérotées et faciles à suivre.',
      ),
    },
    {
      id: 'visual_diagrams',
      label: p(lang, 'Mapas & Diagramas', 'Maps & Diagrams', 'Cartes & Schémas'),
      shortDesc: p(
        lang,
        'Esquemas, conexões visuais e tabelas',
        'Schematics, visual links, and tables',
        'Schémas, liens visuels et tableaux',
      ),
      tutorEffect: p(
        lang,
        'Organiza sínteses em estruturas visuais, quadros comparativos e relações lógicas.',
        'Organizes syntheses into visual structures, comparison tables, and logical links.',
        'Organise les synthèses en structures visuelles, tableaux comparatifs et liens logiques.',
      ),
    },
    {
      id: 'ai_conversation',
      label: p(lang, 'Conversa com o Tutor', 'Tutor Conversation', 'Dialogue avec le Tuteur'),
      shortDesc: p(
        lang,
        'Diálogo interactivo com perguntas guiadas',
        'Interactive dialogue with guided questions',
        'Dialogue interactif avec questions guidées',
      ),
      tutorEffect: p(
        lang,
        'Mantém um diálogo activo com pequenas verificações de compreensão.',
        'Keeps an active dialogue with quick comprehension checks.',
        'Maintient un dialogue actif avec de courtes vérifications de compréhension.',
      ),
    },
    {
      id: 'audio_voice',
      label: p(lang, 'Áudio & Voz', 'Audio & Voice', 'Audio & Voix'),
      shortDesc: p(
        lang,
        'Ouvir sínteses e conversar no Kudu Voice',
        'Listen to summaries and speak in Kudu Voice',
        'Écouter des synthèses et parler dans Kudu Voice',
      ),
      tutorEffect: p(
        lang,
        'Privilegia frases fluidas, ritmo oral claro e revisão em Modo Ouvir / Kudu Voice.',
        'Prioritizes natural spoken cadence and review via Listen Mode / Kudu Voice.',
        'Privilégie des phrases fluides, un rythme oral clair et la révision via Mode Écoute / Kudu Voice.',
      ),
    },
    {
      id: 'interactive_exercises',
      label: p(lang, 'Exercícios Práticos', 'Practice Exercises', 'Exercices pratiques'),
      shortDesc: p(
        lang,
        'Aprender resolvendo problemas e mini-desafios',
        'Learn by solving problems and mini-challenges',
        'Apprendre en résolvant des problèmes et mini-défis',
      ),
      tutorEffect: p(
        lang,
        'Propõe pequenas questões de aplicação logo após cada explicação central.',
        'Proposes short applied questions right after each core explanation.',
        'Propose de courtes questions d’application juste après chaque explication clé.',
      ),
    },
    {
      id: 'text',
      label: p(lang, 'Leitura Estruturada', 'Structured Reading', 'Lecture structurée'),
      shortDesc: p(
        lang,
        'Textos claros, rigorosos e bem organizados',
        'Clear, rigorous, well-organized texts',
        'Textes clairs, rigoureux et bien structurés',
      ),
      tutorEffect: p(
        lang,
        'Entrega explicações textuais densas, bem hierarquizadas e com citações verificadas.',
        'Delivers thorough, well-structured written explanations with verified citations.',
        'Fournit des explications écrites rigoureuses, bien hiérarchisées avec citations vérifiées.',
      ),
    },
    {
      id: 'projects',
      label: p(lang, 'Projectos Aplicados', 'Applied Projects', 'Projets appliqués'),
      shortDesc: p(
        lang,
        'Construir soluções ou planos reais',
        'Build real solutions or concrete plans',
        'Construire des solutions ou plans concrets',
      ),
      tutorEffect: p(
        lang,
        'Liga o estudo a entregáveis concretos, decisões reais e mini-projectos.',
        'Connects study to concrete deliverables, real decisions, and mini-projects.',
        'Relie l’étude à des livrables concrets, des décisions réelles et des mini-projets.',
      ),
    },
    {
      id: 'video',
      label: p(lang, 'Demonstrações & Casos', 'Walkthroughs & Cases', 'Démonstrations & Cas'),
      shortDesc: p(
        lang,
        'Cenas passo a passo e demonstrações guiadas',
        'Step-by-step scenes and guided walkthroughs',
        'Scènes étape par étape et démonstrations guidées',
      ),
      tutorEffect: p(
        lang,
        'Usa narrativas demonstrativas e walkthroughs comentados para fixar ideias.',
        'Uses demonstrative narratives and commented walkthroughs to anchor concepts.',
        'Utilise des récits démonstratifs et des parcours commentés pour ancrer les idées.',
      ),
    },
    {
      id: 'autonomous_exploration',
      label: p(lang, 'Exploração Autónoma', 'Self-Directed Exploration', 'Exploration autonome'),
      shortDesc: p(
        lang,
        'Investigar ligações e aprofundar livremente',
        'Investigate connections and dive deeper freely',
        'Explorer les liens et approfondir librement',
      ),
      tutorEffect: p(
        lang,
        'Sugere pistas de investigação complementar e conexões entre fontes.',
        'Suggests follow-up research leads and cross-source connections.',
        'Suggère des pistes de recherche complémentaires et des connexions entre sources.',
      ),
    },
  ];
}

export const KUI_LEARNING_FORMATS_CATALOG: KuiLearningFormatCatalogItem[] =
  getKuiLearningFormatsCatalog('pt-AO');

export function getFormatLabel(formatId: string, locale?: string): string {
  const catalog = getKuiLearningFormatsCatalog(locale);
  const found = catalog.find((item) => item.id === formatId);
  return found ? found.label : formatId;
}

export function getDefaultFormatsForProfile(profileType: AccountProfileType): KuiLearningFormatPreference[] {
  switch (profileType) {
    case 'general_education':
      return ['step_by_step', 'practical_examples', 'interactive_exercises'];
    case 'university':
      return ['text', 'visual_diagrams', 'practical_examples'];
    case 'professional':
      return ['practical_examples', 'projects', 'visual_diagrams'];
    case 'autodidact':
      return ['autonomous_exploration', 'ai_conversation', 'projects'];
    default:
      return ['step_by_step', 'practical_examples'];
  }
}

export function getMiAssessmentDefinition(locale?: string): KuiAssessmentDefinition {
  const lang = resolveKuiLang(locale);
  return {
    kind: 'multiple_intelligences',
    version: 'mi-v1.0',
    title: p(
      lang,
      'Exploração de Inteligências Múltiplas',
      'Multiple Intelligences Exploration',
      'Exploration des intelligences multiples',
    ),
    subtitle: p(
      lang,
      'Indica rapidamente com que intensidade cada situação faz sentido na tua forma natural de aprender.',
      'Quickly rate how strongly each situation fits your natural way of learning.',
      'Indiquez rapidement à quel point chaque situation correspond à votre façon naturelle d’apprendre.',
    ),
    estimatedSeconds: 40,
    exploratoryDisclaimer: p(
      lang,
      'Mapa exploratório inspirado em Howard Gardner. Não é um teste psicológico nem rótulo fixo — serve apenas para sugerir melhores formas de o Tutor Kudu te explicar os temas.',
      'Exploratory map inspired by Howard Gardner. It is not a clinical test or fixed label — it simply helps Tutor Kudu tailor explanations to you.',
      'Carte exploratoire inspirée par Howard Gardner. Ce n’est pas un test psychologique ni une étiquette fixe — elle aide simplement Tuteur Kudu à mieux adapter ses explications.',
    ),
    items: [
      {
        id: 'mi_linguistic',
        dimensionKey: 'linguistic',
        dimensionLabel: p(lang, 'Linguística', 'Linguistic', 'Linguistique'),
        prompt: p(
          lang,
          'Explicar uma ideia com palavras próprias, ler ou debater um tema.',
          'Explaining an idea in your own words, reading, or debating a topic.',
          'Expliquer une idée avec vos propres mots, lire ou débattre d’un sujet.',
        ),
        exampleHint: p(
          lang,
          'Resumos falados, debates, escrita clara.',
          'Spoken summaries, debates, clear writing.',
          'Résumés oraux, débats, écriture claire.',
        ),
      },
      {
        id: 'mi_logical',
        dimensionKey: 'logical_mathematical',
        dimensionLabel: p(lang, 'Lógico-Matemática', 'Logical-Mathematical', 'Logico-Mathématique'),
        prompt: p(
          lang,
          'Procurar padrões, causas e efeitos, números ou raciocínio estruturado.',
          'Looking for patterns, cause and effect, numbers, or structured reasoning.',
          'Rechercher des motifs, causes et effets, chiffres ou raisonnements structurés.',
        ),
        exampleHint: p(
          lang,
          'Fórmulas, modelos, análise passo a passo.',
          'Formulas, models, step-by-step analysis.',
          'Formules, modèles, analyse étape par étape.',
        ),
      },
      {
        id: 'mi_visual',
        dimensionKey: 'visual_spatial',
        dimensionLabel: p(lang, 'Visual-Espacial', 'Visual-Spatial', 'Visuelle-Spatiale'),
        prompt: p(
          lang,
          'Imaginar esquemas, mapas mentais, gráficos ou ligações visuais.',
          'Picturing diagrams, mind maps, charts, or visual connections.',
          'Imaginer des schémas, cartes mentales, graphiques ou liens visuels.',
        ),
        exampleHint: p(
          lang,
          'Diagramas, fluxogramas, mapas de conceitos.',
          'Diagrams, flowcharts, concept maps.',
          'Schémas, organigrammes, cartes conceptuelles.',
        ),
      },
      {
        id: 'mi_musical',
        dimensionKey: 'musical',
        dimensionLabel: p(lang, 'Musical-Rítmica', 'Musical-Rhythmic', 'Musicale-Rythmique'),
        prompt: p(
          lang,
          'Memorizar melhor através de ritmo, entoação, voz ou cadência auditiva.',
          'Remembering better through rhythm, voice tone, or auditory cadence.',
          'Mieux mémoriser grâce au rythme, à l’intonation, à la voix ou à la cadence auditive.',
        ),
        exampleHint: p(
          lang,
          'Modo Ouvir, sínteses narradas, Kudu Voice.',
          'Listen Mode, narrated summaries, Kudu Voice.',
          'Mode Écoute, synthèses narrées, Kudu Voice.',
        ),
      },
      {
        id: 'mi_kinesthetic',
        dimensionKey: 'bodily_kinesthetic',
        dimensionLabel: p(lang, 'Prática / Experiencial', 'Practical / Hands-On', 'Pratique / Expérientielle'),
        prompt: p(
          lang,
          'Aprender colocando a mão na massa, testando e construindo na prática.',
          'Learning by getting hands-on, testing, and building in practice.',
          'Apprendre en pratiquant, en testant et en construisant concrètement.',
        ),
        exampleHint: p(
          lang,
          'Exercícios aplicados, simulações, protótipos.',
          'Applied exercises, simulations, prototypes.',
          'Exercices appliqués, simulations, prototypes.',
        ),
      },
      {
        id: 'mi_interpersonal',
        dimensionKey: 'interpersonal',
        dimensionLabel: p(lang, 'Interpessoal', 'Interpersonal', 'Interpersonnelle'),
        prompt: p(
          lang,
          'Aprender trocando ideias, ensinando alguém ou trabalhando em grupo.',
          'Learning by exchanging ideas, teaching someone, or collaborating in a group.',
          'Apprendre en échangeant des idées, en expliquant aux autres ou en travaillant en groupe.',
        ),
        exampleHint: p(
          lang,
          'Diálogo socrático, casos de equipa, discussão.',
          'Socratic dialogue, team cases, discussion.',
          'Dialogue socratique, cas d’équipe, discussion.',
        ),
      },
      {
        id: 'mi_intrapersonal',
        dimensionKey: 'intrapersonal',
        dimensionLabel: p(lang, 'Intrapessoal', 'Intrapersonal', 'Intrapersonnelle'),
        prompt: p(
          lang,
          'Reflectir com calma, ligar o tema aos teus objectivos e gerir o teu ritmo.',
          'Reflecting calmly, linking topics to personal goals, and pacing yourself.',
          'Réfléchir calmement, relier le sujet à vos objectifs et gérer votre propre rythme.',
        ),
        exampleHint: p(
          lang,
          'Estudo focado, metas pessoais, auto-revisão.',
          'Focused study, personal goals, self-review.',
          'Étude ciblée, objectifs personnels, auto-révision.',
        ),
      },
      {
        id: 'mi_naturalistic',
        dimensionKey: 'naturalistic',
        dimensionLabel: p(lang, 'Sistémica / Naturalista', 'Systemic / Naturalistic', 'Systémique / Naturaliste'),
        prompt: p(
          lang,
          'Classificar elementos, observar sistemas reais e relacionar contextos.',
          'Classifying elements, observing real-world systems, and connecting contexts.',
          'Classer des éléments, observer des systèmes réels et relier les contextes.',
        ),
        exampleHint: p(
          lang,
          'Taxonomias, ecossistemas, comparações reais.',
          'Taxonomies, ecosystems, real-world comparisons.',
          'Taxonomies, écosystèmes, comparaisons réelles.',
        ),
      },
      {
        id: 'mi_existential',
        dimensionKey: 'existential',
        dimensionLabel: p(lang, 'Reflexiva / Estratégica', 'Reflective / Strategic', 'Réflexive / Stratégique'),
        prompt: p(
          lang,
          'Perguntar o "porquê" profundo e o impacto amplo do que estás a estudar.',
          'Asking the deeper "why" and exploring the wider impact of what you study.',
          'Interroger le « pourquoi » profond et l’impact global de ce que vous étudiez.',
        ),
        exampleHint: p(
          lang,
          'Visão de conjunto, ética, estratégia e propósito.',
          'Big-picture view, ethics, strategy, and purpose.',
          'Vision d’ensemble, éthique, stratégie et finalité.',
        ),
      },
    ],
  };
}

export function getRiasecAssessmentDefinition(locale?: string): KuiAssessmentDefinition {
  const lang = resolveKuiLang(locale);
  return {
    kind: 'riasec',
    version: 'riasec-v1.0',
    title: p(
      lang,
      'Mapa Exploratório de Interesses (RIASEC)',
      'Exploratory Interest Map (RIASEC)',
      'Carte exploratoire des intérêts (RIASEC)',
    ),
    subtitle: p(
      lang,
      'Marca o quanto te atrai cada tipo de actividade no estudo, projectos ou trabalho.',
      'Rate how strongly each type of activity appeals to you in study, projects, or work.',
      'Indiquez à quel point chaque type d’activité vous attire dans vos études, projets ou travail.',
    ),
    estimatedSeconds: 30,
    exploratoryDisclaimer: p(
      lang,
      'Exploração vocacional inspirada no modelo RIASEC de John Holland. É um ponto de partida evolutivo que podes actualizar quando quiseres — nunca define ou limita o teu percurso.',
      'Vocational exploration inspired by John Holland’s RIASEC model. It is an evolving starting point you can update anytime — it never defines or limits your path.',
      'Exploration vocationnelle inspirée du modèle RIASEC de John Holland. C’est un point de départ évolutif modifiable à tout moment — il ne définit ni ne limite jamais votre parcours.',
    ),
    items: [
      {
        id: 'riasec_R',
        dimensionKey: 'R',
        dimensionLabel: p(lang, 'Realista (Prático)', 'Realistic (Hands-On)', 'Réaliste (Pratique)'),
        prompt: p(
          lang,
          'Construir, operar ferramentas, sistemas técnicos ou resolver problemas tangíveis.',
          'Building, operating tools or technical systems, and solving tangible problems.',
          'Construire, manipuler des outils ou systèmes techniques et résoudre des problèmes concrets.',
        ),
        exampleHint: p(
          lang,
          'Engenharia, operações, tecnologia aplicada, produção.',
          'Engineering, operations, applied tech, production.',
          'Ingénierie, opérations, technologie appliquée, production.',
        ),
      },
      {
        id: 'riasec_I',
        dimensionKey: 'I',
        dimensionLabel: p(lang, 'Investigativo (Analítico)', 'Investigative (Analytical)', 'Investigateur (Analytique)'),
        prompt: p(
          lang,
          'Investigar porquês, analisar dados, pesquisar ciência ou decifrar sistemas complexos.',
          'Investigating root causes, analyzing data, researching science, or decoding complex systems.',
          'Enquêter sur les causes, analyser des données, faire de la recherche ou décrypter des systèmes complexes.',
        ),
        exampleHint: p(
          lang,
          'Ciência, dados, economia, investigação, IA.',
          'Science, data, economics, research, AI.',
          'Science, données, économie, recherche, IA.',
        ),
      },
      {
        id: 'riasec_A',
        dimensionKey: 'A',
        dimensionLabel: p(lang, 'Artístico (Criativo)', 'Artistic (Creative)', 'Artistique (Créatif)'),
        prompt: p(
          lang,
          'Criar conceitos originais, desenhar experiências, comunicar histórias ou inovar.',
          'Creating original concepts, designing experiences, storytelling, or innovating.',
          'Créer des concepts originaux, concevoir des expériences, raconter ou innover.',
        ),
        exampleHint: p(
          lang,
          'Design, produto, comunicação, criação de conteúdo.',
          'Design, product, communication, content creation.',
          'Design, produit, communication, création de contenu.',
        ),
      },
      {
        id: 'riasec_S',
        dimensionKey: 'S',
        dimensionLabel: p(lang, 'Social (Humano)', 'Social (People-Focused)', 'Social (Humain)'),
        prompt: p(
          lang,
          'Ajudar, ensinar, orientar pessoas ou melhorar o bem-estar de comunidades.',
          'Helping, teaching, mentoring people, or improving community well-being.',
          'Aider, enseigner, accompagner les personnes ou améliorer le bien-être collectif.',
        ),
        exampleHint: p(
          lang,
          'Educação, saúde, liderança humana, impacto social.',
          'Education, healthcare, people leadership, social impact.',
          'Éducation, santé, leadership humain, impact social.',
        ),
      },
      {
        id: 'riasec_E',
        dimensionKey: 'E',
        dimensionLabel: p(lang, 'Empreendedor (Estratégico)', 'Enterprising (Strategic)', 'Entreprenant (Stratégique)'),
        prompt: p(
          lang,
          'Liderar iniciativas, tomar decisões, negociar e transformar ideias em negócio.',
          'Leading initiatives, making decisions, negotiating, and turning ideas into ventures.',
          'Diriger des initiatives, décider, négocier et transformer des idées en projets concrets.',
        ),
        exampleHint: p(
          lang,
          'Gestão, empreendedorismo, estratégia, liderança.',
          'Management, entrepreneurship, strategy, leadership.',
          'Gestion, entrepreneuriat, stratégie, leadership.',
        ),
      },
      {
        id: 'riasec_C',
        dimensionKey: 'C',
        dimensionLabel: p(lang, 'Convencional (Organizacional)', 'Conventional (Structured)', 'Conventionnel (Organisé)'),
        prompt: p(
          lang,
          'Estruturar processos, organizar finanças, garantir rigor, qualidade e conformidade.',
          'Structuring processes, organizing finance, and ensuring rigor, quality, and compliance.',
          'Structurer des processus, organiser les finances et garantir rigueur, qualité et conformité.',
        ),
        exampleHint: p(
          lang,
          'Finanças, auditoria, compliance, gestão de projectos.',
          'Finance, audit, compliance, project management.',
          'Finances, audit, conformité, gestion de projets.',
        ),
      },
    ],
  };
}

export function getKuiAssessmentsCatalog(
  locale?: string,
): Record<KuiAssessmentKind, KuiAssessmentDefinition> {
  return {
    multiple_intelligences: getMiAssessmentDefinition(locale),
    riasec: getRiasecAssessmentDefinition(locale),
  };
}

export const MI_ASSESSMENT_DEFINITION: KuiAssessmentDefinition = getMiAssessmentDefinition('pt-AO');
export const RIASEC_ASSESSMENT_DEFINITION: KuiAssessmentDefinition = getRiasecAssessmentDefinition('pt-AO');
export const KUI_ASSESSMENTS_CATALOG: Record<KuiAssessmentKind, KuiAssessmentDefinition> = {
  multiple_intelligences: MI_ASSESSMENT_DEFINITION,
  riasec: RIASEC_ASSESSMENT_DEFINITION,
};

function getMiInsight(key: MultipleIntelligenceKey, lang: KuiLangBucket): string {
  const map: Record<MultipleIntelligenceKey, [string, string, string]> = {
    linguistic: [
      'Aprende com força através de sínteses bem redigidas, debate e reformulação por palavras próprias.',
      'Learns strongly through well-written summaries, debate, and explaining ideas in your own words.',
      'Apprend efficacement grâce aux synthèses rédigées, aux débats et à la reformulation personnelle.',
    ],
    logical_mathematical: [
      'Capta mais depressa quando o Tutor apresenta estrutura lógica, provas e relações de causa-efeito.',
      'Grasps faster when the Tutor presents logical structure, proofs, and cause-and-effect chains.',
      'Assimile plus vite lorsque le Tuteur présente une structure logique, des preuves et des liens de cause à effet.',
    ],
    visual_spatial: [
      'Beneficia fortemente de mapas mentais, diagramas comparativos e organização espacial.',
      'Benefits strongly from mind maps, comparison diagrams, and spatial organization.',
      'Tire fortement parti des cartes mentales, schémas comparatifs et structurations visuelles.',
    ],
    musical: [
      'Retém melhor com explicações fluidas, cadência clara, Modo Ouvir e conversas no Kudu Voice.',
      'Retains best with smooth pacing, clear oral cadence, Listen Mode, and Kudu Voice dialogues.',
      'Retient mieux grâce à des explications fluides, une cadence claire, le Mode Écoute et Kudu Voice.',
    ],
    bodily_kinesthetic: [
      'Consolida o conhecimento quando pratica com exercícios imediatos e casos executáveis.',
      'Consolidates knowledge when practicing with immediate exercises and actionable cases.',
      'Consolide ses acquis en pratiquant avec des exercices immédiats et des cas concrets.',
    ],
    interpersonal: [
      'Aprende melhor em diálogo activo, simulações e explicando o conceito de volta ao Tutor.',
      'Learns best through active dialogue, simulations, and teaching the concept back to the Tutor.',
      'Apprend mieux par le dialogue actif, les simulations et en réexpliquant le concept au Tuteur.',
    ],
    intrapersonal: [
      'Evolui bem com metas claras, pausas reflexivas e controlo do próprio ritmo.',
      'Thrives with clear goals, reflective pauses, and control over your own study pace.',
      'Progresse bien avec des objectifs clairs, des pauses réflexives et la maîtrise de son rythme.',
    ],
    naturalistic: [
      'Gosta de classificar conceitos, comparar categorias e ligar teoria a sistemas reais.',
      'Enjoys classifying concepts, comparing categories, and linking theory to real-world systems.',
      'Aime classer les concepts, comparer les catégories et relier la théorie aux systèmes réels.',
    ],
    existential: [
      'Mantém motivação elevada quando compreende o propósito maior e o impacto estratégico do tema.',
      'Stays highly motivated when seeing the broader purpose and strategic impact of the topic.',
      'Reste très motivé en comprenant la finalité globale et l’impact stratégique du sujet.',
    ],
  };
  const [pt, en, fr] = map[key];
  return p(lang, pt, en, fr);
}

function getRiasecInsight(key: RiasecKey, lang: KuiLangBucket): string {
  const map: Record<RiasecKey, [string, string, string]> = {
    R: [
      'Afinidade por resultados práticos, execução técnica e soluções tangíveis.',
      'Affinity for practical outcomes, technical execution, and tangible solutions.',
      'Affinité pour les résultats pratiques, l’exécution technique et les solutions tangibles.',
    ],
    I: [
      'Afinidade por análise profunda, investigação, dados e pensamento crítico.',
      'Affinity for deep analysis, investigation, data, and critical thinking.',
      'Affinité pour l’analyse approfondie, la recherche, les données et l’esprit critique.',
    ],
    A: [
      'Afinidade por criação original, design, comunicação e síntese criativa.',
      'Affinity for original creation, design, communication, and creative synthesis.',
      'Affinité pour la création originale, le design, la communication et la synthèse créative.',
    ],
    S: [
      'Afinidade por impacto humano, colaboração, ensino e desenvolvimento de pessoas.',
      'Affinity for human impact, collaboration, teaching, and developing people.',
      'Affinité pour l’impact humain, la collaboration, l’enseignement et l’accompagnement.',
    ],
    E: [
      'Afinidade por liderança, decisão estratégica, empreendedorismo e mobilização.',
      'Affinity for leadership, strategic decision-making, entrepreneurship, and mobilization.',
      'Affinité pour le leadership, la décision stratégique, l’entrepreneuriat et la mobilisation.',
    ],
    C: [
      'Afinidade por rigor, processos claros, estrutura, finanças e fiabilidade.',
      'Affinity for rigor, clear processes, structure, finance, and reliability.',
      'Affinité pour la rigueur, les processus clairs, la structure, les finances et la fiabilité.',
    ],
  };
  const [pt, en, fr] = map[key];
  return p(lang, pt, en, fr);
}

export function getRiasecCareerTracks(key: RiasecKey, locale?: string): string[] {
  const lang = resolveKuiLang(locale);
  const map: Record<RiasecKey, { pt: string[]; en: string[]; fr: string[] }> = {
    R: {
      pt: ['Engenharia & Operações Técnicas', 'Sistemas & Infraestrutura'],
      en: ['Engineering & Technical Operations', 'Systems & Infrastructure'],
      fr: ['Ingénierie & Opérations techniques', 'Systèmes & Infrastructures'],
    },
    I: {
      pt: ['Ciência de Dados & Investigação', 'Economia Quantitativa & IA'],
      en: ['Data Science & Research', 'Quantitative Economics & AI'],
      fr: ['Science des données & Recherche', 'Économie quantitative & IA'],
    },
    A: {
      pt: ['Design de Produto & Inovação', 'Comunicação Estratégica'],
      en: ['Product Design & Innovation', 'Strategic Communication'],
      fr: ['Design produit & Innovation', 'Communication stratégique'],
    },
    S: {
      pt: ['Educação & Mentoria', 'Gestão de Talento & Impacto Social'],
      en: ['Education & Mentoring', 'Talent Management & Social Impact'],
      fr: ['Éducation & Mentorat', 'Gestion des talents & Impact social'],
    },
    E: {
      pt: ['Gestão Executiva & Estratégia', 'Empreendedorismo & Negócios'],
      en: ['Executive Management & Strategy', 'Entrepreneurship & Business'],
      fr: ['Direction & Stratégie', 'Entrepreneuriat & Affaires'],
    },
    C: {
      pt: ['Finanças, Risco & Compliance', 'Governação & Gestão de Projectos'],
      en: ['Finance, Risk & Compliance', 'Governance & Project Management'],
      fr: ['Finances, Risque & Conformité', 'Gouvernance & Gestion de projets'],
    },
  };
  return map[key][lang];
}

export const RIASEC_CAREER_TRACKS: Record<RiasecKey, string[]> = {
  R: getRiasecCareerTracks('R', 'pt-AO'),
  I: getRiasecCareerTracks('I', 'pt-AO'),
  A: getRiasecCareerTracks('A', 'pt-AO'),
  S: getRiasecCareerTracks('S', 'pt-AO'),
  E: getRiasecCareerTracks('E', 'pt-AO'),
  C: getRiasecCareerTracks('C', 'pt-AO'),
};

/**
 * Computes normalized exploratory scores (0..100) from quick 1..3 ratings.
 */
export function scoreKuiAssessment(
  kind: KuiAssessmentKind,
  answers: Record<string, number>,
  locale?: string,
): {
  scores: KuiDimensionScore[];
  topDimensions: KuiDimensionScore[];
  riasecCode?: string;
  summaryInsight: string;
} {
  const lang = resolveKuiLang(locale);
  const definition = getKuiAssessmentsCatalog(locale)[kind];
  const scores: KuiDimensionScore[] = definition.items.map((item) => {
    const raw = answers[item.id] ?? answers[item.dimensionKey] ?? 1;
    const clamped = Math.max(1, Math.min(3, Math.round(raw)));
    // 1 -> 35 (low), 2 -> 68 (moderate), 3 -> 95 (strong)
    const normalized = clamped === 3 ? 95 : clamped === 2 ? 68 : 35;
    const insight =
      kind === 'multiple_intelligences'
        ? getMiInsight(item.dimensionKey as MultipleIntelligenceKey, lang)
        : getRiasecInsight(item.dimensionKey as RiasecKey, lang);
    return {
      key: item.dimensionKey,
      label: item.dimensionLabel,
      score: normalized,
      insight,
    };
  });

  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const topDimensions = sorted.slice(0, 3);

  if (kind === 'riasec') {
    const riasecCode = topDimensions.map((d) => d.key).join('-');
    const topNames = topDimensions.map((d) => d.label.split(' ')[0]).join(', ');
    const summaryInsight = p(
      lang,
      `Perfil exploratório ${riasecCode} (${topNames}): orienta exemplos de estudo e futuras recomendações de percurso sem limitar outras áreas.`,
      `Exploratory profile ${riasecCode} (${topNames}): guides study examples and future pathway recommendations without limiting other fields.`,
      `Profil exploratoire ${riasecCode} (${topNames}) : oriente les exemples d’étude et futures recommandations sans limiter d’autres domaines.`,
    );
    return { scores, topDimensions, riasecCode, summaryInsight };
  }

  const topNames = topDimensions.map((d) => d.label).join(', ');
  const summaryInsight = p(
    lang,
    `Afinidades exploratórias em destaque: ${topNames}. O Tutor Kudu usará estas pistas para variar o ângulo das explicações.`,
    `Highlighted exploratory affinities: ${topNames}. Tutor Kudu will use these cues to vary explanation angles.`,
    `Affinités exploratoires mises en avant : ${topNames}. Tuteur Kudu utilisera ces repères pour varier l’angle de ses explications.`,
  );
  return { scores, topDimensions, summaryInsight };
}

/**
 * Re-localizes an existing persisted assessment record into the user's currently selected locale
 * so switching language updates dimension labels and insights immediately.
 */
export function localizeKuiAssessmentRecord(
  record: KuiAssessmentRecord | null,
  locale?: string,
): KuiAssessmentRecord | null {
  if (!record) return null;
  const rescored = scoreKuiAssessment(record.kind, record.answers, locale);
  return {
    ...record,
    scores: rescored.scores,
    topDimensions: rescored.topDimensions,
    riasecCode: rescored.riasecCode ?? record.riasecCode,
    summaryInsight: rescored.summaryInsight,
  };
}
