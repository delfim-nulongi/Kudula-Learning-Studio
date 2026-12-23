import type { WaitlistProfileId } from '@/src/types/contracts';
import { pickLocale, type AppLocale } from '@/src/lib/i18n';
import demoWorkspaceBackdropImg from '@/src/assets/images/demo_workspace_backdrop_1795656703465.jpg';
import heroStudentsKudulaImg from '@/src/assets/images/hero_students_kudula_1795656701745.jpg';
import heroProfessionalsOfficeImg from '@/src/assets/images/hero_professionals_office_1795656703219.jpg';
import heroAutodidactMobileImg from '@/src/assets/images/hero_autodidact_mobile_1795656703159.jpg';
import heroBankersPresentationImg from '@/src/assets/images/hero_bankers_presentation_1795656704449.jpg';
import heroUniversityRectoryImg from '@/src/assets/images/hero_university_rectory_1795701566198.jpg';
import studio3dReadingImg from '@/src/assets/images/studio_3d_reading_1795701566877.jpg';
import studio3dExercisesImg from '@/src/assets/images/studio_3d_exercises_1795701568000.jpg';
import studio3dCasesImg from '@/src/assets/images/studio_3d_cases_1795701569434.jpg';
import studio3dVoiceImg from '@/src/assets/images/studio_3d_voice_1795701570380.jpg';
import studio3dPathwaysImg from '@/src/assets/images/studio_3d_pathways_1795701571953.jpg';
import studio3dProgressImg from '@/src/assets/images/studio_3d_progress_1795701572074.jpg';

export interface HeroFlipSlide {
  id: 'estudantes' | 'profissionais' | 'autodidata' | 'corporate' | 'academia';
  shortLabel: string;
  personaKicker: string;
  contextLocation: string;
  imageUrl: string;
  imageAlt: string;
  quote: string;
  problemSolved: string;
  outcomeMetric: string;
}

export const DEMO_WORKSPACE_BACKDROP_URL = demoWorkspaceBackdropImg;

export const STUDIO_PILLAR_IMAGES = {
  reading: studio3dReadingImg,
  exercises: studio3dExercisesImg,
  cases: studio3dCasesImg,
  voice: studio3dVoiceImg,
  pathways: studio3dPathwaysImg,
  progress: studio3dProgressImg,
} as const;

export function getHeroFlipSlides(locale: AppLocale): HeroFlipSlide[] {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      id: 'estudantes',
      shortLabel: L({ pt: 'Estudantes', en: 'Students', fr: 'Étudiants' }),
      personaKicker: L({
        pt: 'Estudantes Universitários',
        en: 'University Students',
        fr: 'Étudiants Universitaires',
      }),
      contextLocation: L({
        pt: 'Biblioteca Académica · ISPTEC & UAN',
        en: 'Academic Library · ISPTEC & UAN',
        fr: 'Bibliothèque Académique · ISPTEC & UAN',
      }),
      imageUrl: heroStudentsKudulaImg,
      imageAlt: L({
        pt: 'Dois estudantes universitários angolanos a conversar com entusiasmo numa biblioteca com o portátil aberto na Kudula e apontamentos sobre a mesa.',
        en: 'Two university students discussing enthusiastically in a library with a laptop open to Kudula and study notes on the table.',
        fr: 'Deux étudiants universitaires discutant avec enthousiasme dans une bibliothèque avec un ordinateur portable ouvert sur Kudula.',
      }),
      quote: L({
        pt: '«Em vez de nos dar respostas prontas, o Tutor Kudu guia o nosso raciocínio até dominarmos a matéria e chegarmos confiantes à defesa.»',
        en: '“Instead of handing us ready-made answers, Tutor Kudu guides our reasoning until we truly master the subject and arrive confident for our defense.”',
        fr: '« Au lieu de nous donner des réponses toutes faites, le Tuteur Kudu guide notre raisonnement jusqu’à la maîtrise complète avant la soutenance. »',
      }),
      problemSolved: L({
        pt: 'Acaba com o estudo passivo e a ansiedade antes dos exames',
        en: 'Ends passive studying and pre-exam anxiety',
        fr: 'Met fin à l’étude passive et au stress avant les examens',
      }),
      outcomeMetric: L({
        pt: 'Retenção activa com método socrático e revisão FSRS',
        en: 'Active retention with Socratic dialogue and FSRS review',
        fr: 'Rétention active avec méthode socratique et révision FSRS',
      }),
    },
    {
      id: 'profissionais',
      shortLabel: L({ pt: 'Profissionais', en: 'Professionals', fr: 'Professionnels' }),
      personaKicker: L({
        pt: 'Equipas Profissionais',
        en: 'Professional Teams',
        fr: 'Équipes Professionnelles',
      }),
      contextLocation: L({
        pt: 'Escritório Corporativo · Luanda',
        en: 'Corporate Office · Luanda',
        fr: 'Bureau d’Entreprise · Luanda',
      }),
      imageUrl: heroProfessionalsOfficeImg,
      imageAlt: L({
        pt: 'Dois profissionais no computador de serviço num escritório moderno em Luanda, um mostrando e explicando o texto estruturado na Kudula ao colega.',
        en: 'Two professionals at a work computer in a modern office, one showing and explaining structured document insights on Kudula to a colleague.',
        fr: 'Deux professionnels sur un ordinateur de bureau moderne, l’un expliquant à son collègue un texte structuré dans Kudula.',
      }),
      quote: L({
        pt: '«Transformamos relatórios e manuais de 200 páginas em sínteses claras com citação da página exacta — explico o texto e alinho o colega em minutos.»',
        en: '“We turn 200-page reports and manuals into clear syntheses with exact page citations — I walk my colleague through the key points in minutes.”',
        fr: '« Nous transformons des rapports de 200 pages en synthèses claires avec numéro de page exact — j’aligne mon collègue en quelques minutes. »',
      }),
      problemSolved: L({
        pt: 'Elimina horas perdidas a procurar parágrafos em PDFs extensos',
        en: 'Eliminates hours lost searching paragraphs in massive PDFs',
        fr: 'Élimine des heures perdues à chercher des passages dans de longs PDF',
      }),
      outcomeMetric: L({
        pt: 'Sínteses em 3 níveis com rastreio verificável de fontes',
        en: '3-level summaries with verifiable source provenance',
        fr: 'Résumés à 3 niveaux avec traçabilité vérifiable des sources',
      }),
    },
    {
      id: 'autodidata',
      shortLabel: L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' }),
      personaKicker: L({
        pt: 'Autodidata em Mobilidade',
        en: 'Mobile Self-Learner',
        fr: 'Autodidacte en Mobilité',
      }),
      contextLocation: L({
        pt: 'Estudo no Telemóvel · Qualquer Lugar',
        en: 'Mobile Study · Anywhere',
        fr: 'Étude sur Mobile · Partout',
      }),
      imageUrl: heroAutodidactMobileImg,
      imageAlt: L({
        pt: 'Uma jovem autodidata a sorrir enquanto estuda comodamente no telemóvel com auriculares num café luminoso usando a Kudula.',
        en: 'A smiling self-learner studying comfortably on her smartphone with headphones in a bright café using Kudula.',
        fr: 'Une jeune autodidacte souriante étudiant sur son smartphone avec des écouteurs dans un café lumineux avec Kudula.',
      }),
      quote: L({
        pt: '«É tão mais fácil e prático estudar na Kudula pelo telefone: ouço o Modo Ouvir, tiro dúvidas por voz e retenho de verdade no meu ritmo.»',
        en: '“It is so much easier and more practical to study on Kudula from my phone: I use Listen Mode, ask questions by voice, and retain at my own pace.”',
        fr: '« C’est tellement plus simple et pratique d’étudier sur Kudula depuis mon téléphone : j’utilise le Mode Écoute, je pose mes questions à la voix et je retiens à mon rythme. »',
      }),
      problemSolved: L({
        pt: 'Permite aprender com consistência mesmo numa rotina corrida',
        en: 'Enables consistent learning even on a busy schedule',
        fr: 'Permet d’apprendre régulièrement même avec un emploi du temps chargé',
      }),
      outcomeMetric: L({
        pt: 'Modo Ouvir com áudio síncrono e Kudu Voice multilingue',
        en: 'Listen Mode with synced audio and multilingual Kudu Voice',
        fr: 'Mode Écoute avec audio synchronisé et Kudu Voice multilingue',
      }),
    },
    {
      id: 'corporate',
      shortLabel: 'Corporate',
      personaKicker: L({
        pt: 'Corporate & Conformidade',
        en: 'Corporate & Compliance',
        fr: 'Entreprise & Conformité',
      }),
      contextLocation: L({
        pt: 'Sala de Reuniões · Normas & Compliance',
        en: 'Boardroom · Policies & Compliance',
        fr: 'Salle de Réunion · Normes & Conformité',
      }),
      imageUrl: heroBankersPresentationImg,
      imageAlt: L({
        pt: 'Equipa corporativa numa reunião executiva a apresentar e explicar normativos, procedimentos internos e compliance num grande ecrã utilizando a Kudula.',
        en: 'Corporate team in an executive meeting presenting internal policies, regulations, and compliance procedures on a large display using Kudula.',
        fr: 'Équipe d’entreprise en réunion exécutive présentant les normes internes et procédures de conformité sur grand écran avec Kudula.',
      }),
      quote: L({
        pt: '«Explicamos cada norma, circular e procedimento interno na apresentação com citações verificadas na hora — zero ambiguidade nas decisões de risco e compliance.»',
        en: '“We walk through every regulation, circular, and internal procedure live with instant verified citations — zero ambiguity in risk and compliance decisions.”',
        fr: '« Nous expliquons chaque norme, circulaire et procédure interne avec des citations vérifiées en direct — zéro ambiguïté dans nos décisions de conformité. »',
      }),
      problemSolved: L({
        pt: 'Remove riscos de interpretação imprecisa em documentação regulatória',
        en: 'Removes misinterpretation risk across regulatory documentation',
        fr: 'Élimine les risques d’interprétation imprécise des documents réglementaires',
      }),
      outcomeMetric: L({
        pt: 'Proveniência documental auditável · Conformidade Lei n.º 22/11',
        en: 'Auditable document provenance · Law No. 22/11 compliance',
        fr: 'Traçabilité documentaire auditable · Conformité Loi n° 22/11',
      }),
    },
    {
      id: 'academia',
      shortLabel: L({ pt: 'Academia', en: 'Academia', fr: 'Université' }),
      personaKicker: L({
        pt: 'Academia & Universidades',
        en: 'Academia & Universities',
        fr: 'Académie & Universités',
      }),
      contextLocation: L({
        pt: 'Conselho da Reitoria · Gestão Académica',
        en: 'University Leadership · Academic Management',
        fr: 'Conseil de Direction · Gestion Académique',
      }),
      imageUrl: heroUniversityRectoryImg,
      imageAlt: L({
        pt: 'Reunião da Reitoria e direcção académica universitária a analisar num grande ecrã o aumento expressivo do desempenho e aprovação dos estudantes desde a adopção da Kudula.',
        en: 'University leadership meeting analyzing rising student performance and pass rates on a large screen since adopting Kudula.',
        fr: 'Réunion de la direction universitaire analysant sur grand écran la progression des performances et taux de réussite des étudiants grâce à Kudula.',
      }),
      quote: L({
        pt: '«Desde que integrámos a Kudula nas faculdades, a performance e as taxas de aprovação dos nossos estudantes cresceram consideravelmente em todos os ciclos.»',
        en: '“Since integrating Kudula across our faculties, student performance and pass rates have grown remarkably across every academic cycle.”',
        fr: '« Depuis que nous avons intégré Kudula dans nos facultés, les performances et les taux de réussite de nos étudiants ont fortement progressé. »',
      }),
      problemSolved: L({
        pt: 'Eleva o rendimento estudantil e fornece visibilidade real à gestão académica',
        en: 'Boosts student outcomes and gives academic leadership real visibility',
        fr: 'Améliore la réussite étudiante et offre une visibilité réelle à la direction académique',
      }),
      outcomeMetric: L({
        pt: 'Impacto mensurável na aprovação, retenção e ranking universitário',
        en: 'Measurable impact on pass rates, retention, and university ranking',
        fr: 'Impact mesurable sur la réussite, la rétention et le classement universitaire',
      }),
    },
  ];
}

export interface DemoChapter {
  id: number;
  tabLabel: string;
  title: string;
  headline: string;
  desc: string;
  timecode: string;
  durationSeconds: number;
  progressPercent: number;
  targetSectionId: string;
  previewBadge: string;
  previewDocument: string;
  previewHighlight: string;
  previewBullets: string[];
}

export function getDemoChapters(locale: AppLocale): DemoChapter[] {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      id: 1,
      tabLabel: L({ pt: '01. Conheça a Kudula', en: '01. Meet Kudula', fr: '01. Découvrir Kudula' }),
      title: L({
        pt: 'Conheça a Kudula: A Jornada do Conhecimento Activo',
        en: 'Meet Kudula: The Active Knowledge Journey',
        fr: 'Découvrez Kudula : Le Parcours du Savoir Actif',
      }),
      headline: L({
        pt: 'Capítulo 1 · Do ficheiro bruto ao domínio verificável',
        en: 'Chapter 1 · From raw files to verifiable mastery',
        fr: 'Chapitre 1 · Du fichier brut à la maîtrise vérifiable',
      }),
      desc: L({
        pt: 'Demonstração da união entre carregamento multimodal de materiais da universidade ou empresa e a geração imediata de uma estrutura temática navegável.',
        en: 'Demonstration of multimodal upload of university or corporate files and immediate generation of a navigable thematic structure.',
        fr: 'Démonstration du chargement multimodal de documents universitaires ou d’entreprise et de la génération d’une structure thématique navigable.',
      }),
      timecode: '0:18 / 0:52',
      durationSeconds: 52,
      progressPercent: 35,
      targetSectionId: 'smart-library',
      previewBadge: L({ pt: 'Ecossistema Integrado', en: 'Integrated Ecosystem', fr: 'Écosystème Intégré' }),
      previewDocument: L({
        pt: 'Fundamentos_Economia_Angola.pdf · 148 págs',
        en: 'Angola_Economics_Fundamentals.pdf · 148 pages',
        fr: 'Fondements_Economie_Angola.pdf · 148 pages',
      }),
      previewHighlight: L({
        pt: 'Leitura Activa, Resumo em 3 Níveis e Tutor Kudu sincronizados no mesmo espaço de trabalho.',
        en: 'Active Reading, 3-Level Summary, and Tutor Kudu synchronized inside one workspace.',
        fr: 'Lecture Active, Résumé à 3 Niveaux et Tuteur Kudu synchronisés dans le même espace.',
      }),
      previewBullets: L({
        pt: [
          'Extracção de estrutura e parágrafos limpos de borda a borda',
          'Passagens indexadas com número de página verificado',
          'Transição directa para revisão espaçada FSRS',
        ],
        en: [
          'Clean edge-to-edge structure and paragraph extraction',
          'Indexed passages with verified page numbers',
          'Direct transition into FSRS spaced repetition',
        ],
        fr: [
          'Extraction claire de la structure et des paragraphes bord à bord',
          'Passages indexés avec numéro de page vérifié',
          'Transition directe vers la répétition espacée FSRS',
        ],
      }),
    },
    {
      id: 2,
      tabLabel: L({
        pt: '02. Documentos em Conhecimento',
        en: '02. Documents to Knowledge',
        fr: '02. Documents en Savoir',
      }),
      title: L({
        pt: 'Transforme documentos extensos em conhecimento estruturado',
        en: 'Turn dense documents into structured knowledge',
        fr: 'Transformez vos longs documents en connaissances structurées',
      }),
      headline: L({
        pt: 'Capítulo 2 · Smart Library Multimodal & OCR',
        en: 'Chapter 2 · Multimodal Smart Library & OCR',
        fr: 'Chapitre 2 · Smart Library Multimodale & OCR',
      }),
      desc: L({
        pt: 'Carregamento de PDFs densos, livros digitalizados ou apresentações com extracção imediata de conceitos fundamentais, termos-chave e citações canónicas.',
        en: 'Upload dense PDFs, scanned books, or slide decks with instant extraction of core concepts, key terms, and canonical citations.',
        fr: 'Importez des PDF denses, livres numérisés ou présentations avec extraction immédiate des concepts clés et citations canoniques.',
      }),
      timecode: '0:14 / 0:42',
      durationSeconds: 42,
      progressPercent: 33,
      targetSectionId: 'smart-library',
      previewBadge: 'Smart Library',
      previewDocument: L({
        pt: 'Aviso_BNA_Compliance_Cambial.pdf · 92 págs',
        en: 'BNA_FX_Compliance_Circular.pdf · 92 pages',
        fr: 'Circulaire_BNA_Conformite_Change.pdf · 92 pages',
      }),
      previewHighlight: L({
        pt: 'Cada artigo regulatório é segmentado em passagens pesquisáveis com ligação directa à origem.',
        en: 'Every regulatory clause is segmented into searchable passages linked directly to the source.',
        fr: 'Chaque article réglementaire est segmenté en passages consultables liés directement à la source.',
      }),
      previewBullets: L({
        pt: [
          'Suporte para PDF, PDF digitalizado (OCR), DOCX, PPTX e TXT',
          'Glossário automático de termos críticos e citações auditáveis',
          'Edição e organização manual de parágrafos no leitor',
        ],
        en: [
          'Support for PDF, scanned PDF (OCR), DOCX, PPTX, and TXT',
          'Automatic glossary of critical terms and auditable citations',
          'Manual Word-style paragraph editing and formatting in the reader',
        ],
        fr: [
          'Prise en charge des PDF, PDF scannés (OCR), DOCX, PPTX et TXT',
          'Glossaire automatique des termes clés et citations auditables',
          'Mise en forme manuelle des paragraphes dans le lecteur',
        ],
      }),
    },
    {
      id: 3,
      tabLabel: L({
        pt: '03. Tutor Kudu Contextual',
        en: '03. Contextual Tutor Kudu',
        fr: '03. Tuteur Kudu Contextuel',
      }),
      title: L({
        pt: 'Aprenda com o Tutor Kudu em Diálogo Contextual',
        en: 'Learn with Tutor Kudu in Contextual Dialogue',
        fr: 'Apprenez avec le Tuteur Kudu en Dialogue Contextuel',
      }),
      headline: L({
        pt: 'Capítulo 3 · Explicação socrática ancorada nas suas fontes',
        en: 'Chapter 3 · Socratic explanation grounded in your sources',
        fr: 'Chapitre 3 · Explication socratique ancrée dans vos sources',
      }),
      desc: L({
        pt: 'Perguntas complexas desconstruídas com analogias claras, adaptação ao seu perfil cognitivo e verificação rigorosa de páginas.',
        en: 'Complex questions broken down with clear analogies, tailored to your cognitive profile and strictly verified by page.',
        fr: 'Questions complexes décomposées avec des analogies claires, adaptées à votre profil cognitif et vérifiées page par page.',
      }),
      timecode: '0:22 / 0:38',
      durationSeconds: 38,
      progressPercent: 58,
      targetSectionId: 'tutor-kudu',
      previewBadge: L({ pt: 'Tutor Kudu & Voz', en: 'Tutor Kudu & Voice', fr: 'Tuteur Kudu & Voix' }),
      previewDocument: L({
        pt: 'Direito_Constitucional_Angolano.pdf · Pág. 114',
        en: 'Constitutional_Law_Handbook.pdf · Page 114',
        fr: 'Manuel_Droit_Constitutionnel.pdf · Page 114',
      }),
      previewHighlight: L({
        pt: 'Alterne entre explicação simples, exemplos reais ou rigor técnico — por texto ou conversa por voz.',
        en: 'Switch between plain explanation, real-world examples, or technical rigor — by text or live voice.',
        fr: 'Alternez entre explication simple, exemples concrets ou rigueur technique — par texte ou par voix.',
      }),
      previewBullets: L({
        pt: [
          'Nunca inventa referências fora dos documentos ligados',
          'Adapta profundidade ao perfil Estudante, Profissional ou Autodidata',
          'Kudu Voice para tirar dúvidas em voz alta no telemóvel ou PC',
        ],
        en: [
          'Never fabricates references outside your linked documents',
          'Adapts depth to Student, Professional, or Self-Learner profiles',
          'Kudu Voice to ask questions out loud on mobile or desktop',
        ],
        fr: [
          'N’invente jamais de références hors de vos documents liés',
          'Adapte la profondeur au profil Étudiant, Professionnel ou Autodidacte',
          'Kudu Voice pour poser des questions à voix haute sur mobile ou PC',
        ],
      }),
    },
    {
      id: 4,
      tabLabel: L({
        pt: '04. Aprendizagem Activa',
        en: '04. Active Learning',
        fr: '04. Apprentissage Actif',
      }),
      title: L({
        pt: 'Aprendizagem Activa: Quizzes, Modo Ouvir e Retenção FSRS',
        en: 'Active Learning: Quizzes, Listen Mode & FSRS Retention',
        fr: 'Apprentissage Actif : Quiz, Mode Écoute et Rétention FSRS',
      }),
      headline: L({
        pt: 'Capítulo 4 · Retenção de longo prazo comprovada',
        en: 'Chapter 4 · Proven long-term retention',
        fr: 'Chapitre 4 · Rétention à long terme éprouvée',
      }),
      desc: L({
        pt: 'Ciclo de audição com pausas socráticas interactivas, resolução de casos práticos e agendamento algorítmico de revisões no momento certo.',
        en: 'Audio study cycle with interactive Socratic pauses, practical case solving, and algorithmic spaced-review scheduling.',
        fr: 'Cycle d’écoute avec pauses socratiques interactives, études de cas pratiques et planification algorithmique des révisions.',
      }),
      timecode: '0:30 / 0:45',
      durationSeconds: 45,
      progressPercent: 66,
      targetSectionId: 'cursos',
      previewBadge: 'Learning Studio',
      previewDocument: L({
        pt: 'Algoritmos_e_Estruturas_Dados.pdf · Cap. 4',
        en: 'Algorithms_and_Data_Structures.pdf · Ch. 4',
        fr: 'Algorithmes_et_Structures_Donnees.pdf · Ch. 4',
      }),
      previewHighlight: L({
        pt: 'Modo Ouvir com pausas de verificação de compreensão e flashcards programados por FSRS.',
        en: 'Listen Mode with comprehension check pauses and FSRS-scheduled flashcards.',
        fr: 'Mode Écoute avec pauses de vérification et flashcards programmées par FSRS.',
      }),
      previewBullets: L({
        pt: [
          'Áudio síncrono no idioma activo com acompanhamento linha a linha',
          'Pausas socráticas que testam o entendimento antes de avançar',
          'Mapas mentais e matrizes comparativas entre múltiplas fontes',
        ],
        en: [
          'Synced audio in your active language with line-by-line tracking',
          'Socratic pauses that check understanding before moving on',
          'Mind maps and comparison matrices across multiple sources',
        ],
        fr: [
          'Audio synchronisé dans votre langue avec suivi ligne par ligne',
          'Pauses socratiques vérifiant la compréhension avant d’avancer',
          'Cartes mentales et matrices comparatives entre plusieurs sources',
        ],
      }),
    },
    {
      id: 5,
      tabLabel: L({
        pt: '05. Competências & Carreira',
        en: '05. Skills & Career',
        fr: '05. Compétences & Carrière',
      }),
      title: L({
        pt: 'Desenvolva Competências e Decisões de Carreira com Clareza',
        en: 'Build Skills and Career Decisions with Clarity',
        fr: 'Développez vos Compétences et Choix de Carrière avec Clarté',
      }),
      headline: L({
        pt: 'Capítulo 5 · Do estudo contínuo à prova de domínio',
        en: 'Chapter 5 · From continuous study to verified mastery',
        fr: 'Chapitre 5 · De l’étude continue à la preuve de maîtrise',
      }),
      desc: L({
        pt: 'Visualização do passaporte de competências, histórico real de retenção por área e orientação prática alinhada às exigências do mercado.',
        en: 'Skills passport visualization, real retention history by domain, and practical guidance aligned with market expectations.',
        fr: 'Visualisation du passeport de compétences, historique réel de rétention par domaine et orientation alignée sur le marché.',
      }),
      timecode: '0:11 / 0:40',
      durationSeconds: 40,
      progressPercent: 28,
      targetSectionId: 'carreira',
      previewBadge: L({ pt: 'Carreira & Evolução', en: 'Career & Growth', fr: 'Carrière & Évolution' }),
      previewDocument: L({
        pt: 'Passaporte de Competências · Perfil Dinâmico',
        en: 'Skills Passport · Dynamic Profile',
        fr: 'Passeport de Compétences · Profil Dynamique',
      }),
      previewHighlight: L({
        pt: 'Traduza meses de estudo disciplinado em evidência clara para entrevistas, promoções e defesas.',
        en: 'Turn months of disciplined study into clear evidence for interviews, promotions, and defenses.',
        fr: 'Traduisez des mois d’étude disciplinée en preuves concrètes pour vos entretiens, promotions et soutenances.',
      }),
      previewBullets: L({
        pt: [
          'Mapa de lacunas epistémicas e competências consolidadas',
          'Evidências ligadas aos documentos e avaliações concluídas',
          'Relatórios académicos e executivos prontos para exportar',
        ],
        en: [
          'Map of epistemic gaps and consolidated competencies',
          'Evidence linked directly to completed documents and reviews',
          'Export-ready academic and executive reports',
        ],
        fr: [
          'Cartographie des lacunes épistémiques et compétences acquises',
          'Preuves reliées aux documents et évaluations terminées',
          'Rapports académiques et exécutifs prêts à exporter',
        ],
      }),
    },
  ];
}

export interface SampleFlashcard {
  id: string;
  question: string;
  answer: string;
  sourceRef: string;
  retentionLabel: string;
}

export function getSampleFlashcards(locale: AppLocale): SampleFlashcard[] {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      id: 'fc-1',
      question: L({
        pt: 'Como se divide a iniciativa de revisão constitucional?',
        en: 'How is the initiative for constitutional amendment structured?',
        fr: 'Comment se répartit l’initiative de révision constitutionnelle ?',
      }),
      answer: L({
        pt: 'Pertence aos deputados da Assembleia Nacional ou ao Presidente da República, exigindo aprovação por maioria qualificada conforme os limites materiais e circunstanciais da Constituição.',
        en: 'It belongs to members of the National Assembly or the President of the Republic, requiring qualified-majority approval within the material and circumstantial limits of the Constitution.',
        fr: 'Elle appartient aux députés de l’Assemblée Nationale ou au Président de la République, exigeant une majorité qualifiée dans les limites matérielles de la Constitution.',
      }),
      sourceRef: L({
        pt: 'Manual de Direito Constitucional · Pág. 218',
        en: 'Constitutional Law Handbook · Page 218',
        fr: 'Manuel de Droit Constitutionnel · Page 218',
      }),
      retentionLabel: L({
        pt: 'Retenção FSRS: 91%',
        en: 'FSRS Retention: 91%',
        fr: 'Rétention FSRS : 91 %',
      }),
    },
    {
      id: 'fc-2',
      question: L({
        pt: 'Qual a diferença entre movimento ao longo da curva e deslocamento da curva da procura?',
        en: 'What is the difference between a movement along the demand curve and a shift of the demand curve?',
        fr: 'Quelle est la différence entre un mouvement le long de la courbe de demande et un déplacement de la courbe ?',
      }),
      answer: L({
        pt: 'A alteração no preço do próprio bem gera um movimento ao longo da mesma curva; variações no rendimento, preferências ou bens substitutos deslocam toda a curva para a direita ou esquerda.',
        en: 'A change in the good’s own price causes a movement along the same curve; changes in income, preferences, or substitute goods shift the entire curve right or left.',
        fr: 'Une variation du prix du bien provoque un mouvement le long de la courbe ; une variation du revenu, des préférences ou des biens substituts déplace toute la courbe.',
      }),
      sourceRef: L({
        pt: 'Microeconomia Aplicada · Pág. 48',
        en: 'Applied Microeconomics · Page 48',
        fr: 'Microéconomie Appliquée · Page 48',
      }),
      retentionLabel: L({
        pt: 'Retenção FSRS: 87%',
        en: 'FSRS Retention: 87%',
        fr: 'Rétention FSRS : 87 %',
      }),
    },
  ];
}

export type TutorPerspectiveId = 'exemplos' | 'simples' | 'passos';

export interface TutorPromptScenario {
  id: string;
  label: string;
  question: string;
  sourceCitation: string;
  responses: Record<TutorPerspectiveId, { heading: string; body: string[] }>;
}

export function getTutorScenarios(locale: AppLocale): TutorPromptScenario[] {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      id: 'ia-generativa',
      label: L({ pt: 'IA Generativa', en: 'Generative AI', fr: 'IA Générative' }),
      question: L({
        pt: 'Como funciona a inteligência artificial generativa? Explica de forma simples.',
        en: 'How does generative artificial intelligence work? Explain it simply.',
        fr: 'Comment fonctionne l’intelligence artificielle générative ? Explique-le simplement.',
      }),
      sourceCitation: L({
        pt: 'Doc 04 · Secção 2.1 · Pág. 19',
        en: 'Doc 04 · Section 2.1 · Page 19',
        fr: 'Doc 04 · Section 2.1 · Page 19',
      }),
      responses: {
        exemplos: {
          heading: L({ pt: 'Exemplo do quotidiano', en: 'Everyday example', fr: 'Exemple du quotidien' }),
          body: L({
            pt: [
              'Pense num motorista experiente em Luanda que conhece toda a lógica das vias da cidade. Ele não decorou o trânsito exacto de hoje, mas entende como as ruas se ligam e qual o melhor percurso em cada momento.',
              'A IA generativa opera da mesma forma: aprendeu a estrutura das ideias e, com base nos seus documentos na Kudula, constrói a explicação mais coerente para a sua dúvida.',
            ],
            en: [
              'Think of an experienced driver who knows how every road in the city connects. They didn’t memorize today’s traffic, yet they know how routes link together and which path works best.',
              'Generative AI works similarly: it learned how ideas connect and, grounded in your documents on Kudula, constructs the clearest explanation for your exact question.',
            ],
            fr: [
              'Imaginez un conducteur expérimenté qui connaît parfaitement la logique des routes de la ville. Il n’a pas mémorisé le trafic d’aujourd’hui, mais sait comment les rues se relient.',
              'L’IA générative fonctionne pareillement : elle comprend la structure des idées et, à partir de vos documents dans Kudula, construit l’explication la plus claire.',
            ],
          }),
        },
        simples: {
          heading: L({ pt: 'Versão essencial', en: 'Essential version', fr: 'Version essentielle' }),
          body: L({
            pt: [
              'É um sistema que analisa a sua pergunta, consulta os parágrafos relevantes dos seus ficheiros e escreve uma explicação clara e adaptada ao seu nível.',
              'Na Kudula, cada afirmação importante vem acompanhada da página exacta do documento original para que possa confirmar tudo.',
            ],
            en: [
              'It is a system that analyzes your question, consults the relevant passages in your files, and writes a clear explanation tailored to your level.',
              'In Kudula, every key claim includes the exact page number of your original document so you can verify everything.',
            ],
            fr: [
              'C’est un système qui analyse votre question, consulte les paragraphes pertinents de vos fichiers et rédige une explication claire adaptée à votre niveau.',
              'Dans Kudula, chaque affirmation importante cite la page exacte du document original pour tout vérifier.',
            ],
          }),
        },
        passos: {
          heading: L({ pt: 'Passo a passo técnico', en: 'Technical step-by-step', fr: 'Étape par étape technique' }),
          body: L({
            pt: [
              '1. Indexação semântica: o seu documento é dividido em passagens com preservação de secção e página.',
              '2. Recuperação fundamentada (RAG): ao fazer uma pergunta, o motor selecciona apenas os trechos directamente ligados ao conceito.',
              '3. Síntese socrática: o Tutor Kudu organiza a resposta citando cada fonte verificada e propõe uma pergunta de consolidação.',
            ],
            en: [
              '1. Semantic indexing: your document is split into passages while preserving section and page metadata.',
              '2. Grounded retrieval (RAG): when you ask a question, the engine selects only excerpts directly tied to the concept.',
              '3. Socratic synthesis: Tutor Kudu structures the answer with verified citations and proposes a check-in question.',
            ],
            fr: [
              '1. Indexation sémantique : votre document est découpé en passages en conservant section et numéro de page.',
              '2. Récupération ancrée (RAG) : lors d’une question, le moteur sélectionne uniquement les extraits pertinents.',
              '3. Synthèse socratique : le Tuteur Kudu structure la réponse avec citations vérifiées et propose une question de validation.',
            ],
          }),
        },
      },
    },
    {
      id: 'compliance-bna',
      label: L({ pt: 'Normas & Compliance', en: 'Policies & Compliance', fr: 'Normes & Conformité' }),
      question: L({
        pt: 'Como garantir que a nossa equipa aplica correctamente os avisos de compliance cambial?',
        en: 'How do we ensure our team accurately applies foreign-exchange compliance circulars?',
        fr: 'Comment garantir que notre équipe applique correctement les circulaires de conformité de change ?',
      }),
      sourceCitation: L({
        pt: 'Circular BNA · Secção 4.3 · Pág. 31',
        en: 'BNA Circular · Section 4.3 · Page 31',
        fr: 'Circulaire BNA · Section 4.3 · Page 31',
      }),
      responses: {
        exemplos: {
          heading: L({
            pt: 'Aplicação prática em reunião',
            en: 'Live team application',
            fr: 'Application pratique en réunion',
          }),
          body: L({
            pt: [
              'Imagine uma mesa de operações a validar um processo de transferência externa: em vez de percorrer 4 circulares em PDF durante a reunião, a equipa consulta o artigo exacto em segundos.',
              'A Kudula destaca obrigações, excepções e documentação exigida, mantendo a citação da página visível para auditoria interna.',
            ],
            en: [
              'Picture an operations desk validating a cross-border transfer: instead of flipping through 4 PDF circulars during the meeting, the team pulls the exact clause in seconds.',
              'Kudula highlights obligations, exceptions, and required paperwork while keeping the page citation visible for internal audit.',
            ],
            fr: [
              'Imaginez une équipe opérationnelle validant un virement international : au lieu de feuilleter 4 circulaires PDF en réunion, elle consulte l’article exact en quelques secondes.',
              'Kudula met en évidence obligations, exceptions et justificatifs requis tout en affichant la citation de page pour l’audit interne.',
            ],
          }),
        },
        simples: {
          heading: L({
            pt: 'Resumo directo para decisão',
            en: 'Direct decision summary',
            fr: 'Résumé direct pour décision',
          }),
          body: L({
            pt: [
              'Carregue os avisos e manuais internos na Smart Library e gere um Resumo em 3 Níveis + lista de verificação para a equipa.',
              'Cada ponto crítico fica ligado ao texto normativo original, eliminando interpretações divergentes entre departamentos.',
            ],
            en: [
              'Upload circulars and internal manuals to Smart Library and generate a 3-Level Summary plus a team checklist.',
              'Every critical item stays linked to the original regulatory clause, eliminating conflicting interpretations across departments.',
            ],
            fr: [
              'Importez circulaires et manuels internes dans la Smart Library et générez un Résumé à 3 Niveaux + liste de contrôle.',
              'Chaque point critique reste relié au texte réglementaire original, évitant toute divergence d’interprétation.',
            ],
          }),
        },
        passos: {
          heading: L({
            pt: 'Fluxo de validação em equipa',
            en: 'Team validation workflow',
            fr: 'Flux de validation en équipe',
          }),
          body: L({
            pt: [
              '1. Carregamento privado das circulares e políticas internas no workspace corporativo.',
              '2. Comparação automática de alterações entre versões normativas na Matriz Comparativa.',
              '3. Treino de equipa com casos práticos e verificação socrática antes da auditoria.',
            ],
            en: [
              '1. Private upload of circulars and internal policies into the corporate workspace.',
              '2. Automated comparison of changes across regulatory versions in the Comparison Matrix.',
              '3. Team training with practical cases and Socratic checks ahead of audits.',
            ],
            fr: [
              '1. Chargement privé des circulaires et politiques internes dans l’espace d’entreprise.',
              '2. Comparaison automatique des évolutions réglementaires dans la Matrice Comparative.',
              '3. Formation d’équipe sur cas pratiques et vérification socratique avant audit.',
            ],
          }),
        },
      },
    },
  ];
}

export interface WaitlistProfileConfig {
  id: WaitlistProfileId;
  label: string;
  badge: string;
  speed: string;
  namePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  perkHint: string;
  btnText: string;
}

export function getWaitlistProfileConfigs(
  locale: AppLocale,
): Record<WaitlistProfileId, WaitlistProfileConfig> {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return {
    estudante: {
      id: 'estudante',
      label: L({ pt: 'Estudantes', en: 'Students', fr: 'Étudiants' }),
      badge: L({
        pt: 'Ensino Geral & Secundário · Preparação para Provas e Exames',
        en: 'General & Secondary Education · Exam & Test Preparation',
        fr: 'Enseignement Général & Secondaire · Préparation aux Examens',
      }),
      speed: L({ pt: 'Alta Prioridade', en: 'High Priority', fr: 'Haute Priorité' }),
      namePlaceholder: L({
        pt: 'Ex: Joana Mendes da Silva',
        en: 'e.g., Joana Mendes da Silva',
        fr: 'Ex : Joana Mendes da Silva',
      }),
      emailLabel: L({
        pt: 'E-mail Pessoal ou Escolar',
        en: 'Personal or School Email',
        fr: 'E-mail Personnel ou Scolaire',
      }),
      emailPlaceholder: 'ex: joana.mendes@email.com',
      perkHint: L({
        pt: 'Acompanhamento guiado passo a passo com modo seguro para estudantes.',
        en: 'Guided step-by-step study support with student safety mode.',
        fr: 'Accompagnement guidé étape par étape avec mode sécurisé étudiant.',
      }),
      btnText: L({
        pt: 'Confirmar Registo Prioritário (Estudantes)',
        en: 'Confirm Priority Registration (Students)',
        fr: 'Confirmer l’Inscription Prioritaire (Étudiants)',
      }),
    },
    universitario: {
      id: 'universitario',
      label: L({ pt: 'Universitários', en: 'University', fr: 'Universitaires' }),
      badge: L({
        pt: 'Ensino Superior · Cadeiras, Monografias, Teses & Defesas Orais',
        en: 'Higher Education · Courses, Dissertations, Theses & Oral Defenses',
        fr: 'Enseignement Supérieur · Cours, Mémoires, Thèses & Soutenances',
      }),
      speed: L({ pt: 'Fast-Track Académico', en: 'Academic Fast-Track', fr: 'Accès Académique Rapide' }),
      namePlaceholder: L({
        pt: 'Ex: Adilson Manuel de Oliveira',
        en: 'e.g., Adilson Manuel de Oliveira',
        fr: 'Ex : Adilson Manuel de Oliveira',
      }),
      emailLabel: L({
        pt: 'E-mail Académico (.ao preferencial)',
        en: 'Academic Email (.ao preferred)',
        fr: 'E-mail Académique (.ao recommandé)',
      }),
      emailPlaceholder: 'ex: nome@isptec.co.ao',
      perkHint: L({
        pt: 'Aceleração imediata na fila para estudantes universitários com e-mail institucional.',
        en: 'Priority queue acceleration for university students with institutional email.',
        fr: 'Accélération immédiate pour les étudiants universitaires avec e-mail institutionnel.',
      }),
      btnText: L({
        pt: 'Confirmar Registo Prioritário (Universitários)',
        en: 'Confirm Priority Registration (University)',
        fr: 'Confirmer l’Inscription Prioritaire (Universitaires)',
      }),
    },
    profissional: {
      id: 'profissional',
      label: L({ pt: 'Profissionais', en: 'Professionals', fr: 'Professionnels' }),
      badge: L({
        pt: 'Finanças, Seguros, Capital Humano, Contabilidade, Compliance & Banca',
        en: 'Finance, Insurance, HR, Accounting, Compliance & Banking',
        fr: 'Finance, Assurances, RH, Comptabilité, Conformité & Banque',
      }),
      speed: L({ pt: 'Acesso Executivo', en: 'Executive Access', fr: 'Accès Exécutif' }),
      namePlaceholder: L({
        pt: 'Ex: Cláudia Silva ou Dr. Hélder Domingos',
        en: 'e.g., Cláudia Silva or Dr. Hélder Domingos',
        fr: 'Ex : Cláudia Silva ou Dr Hélder Domingos',
      }),
      emailLabel: L({
        pt: 'E-mail Profissional ou Corporativo',
        en: 'Work or Corporate Email',
        fr: 'E-mail Professionnel ou d’Entreprise',
      }),
      emailPlaceholder: 'ex: claudia.silva@empresa.co.ao',
      perkHint: L({
        pt: 'Sínteses em 3 níveis e rastreio normativo para o seu dia-a-dia de trabalho.',
        en: '3-level executive summaries and regulatory traceability for daily work.',
        fr: 'Synthèses à 3 niveaux et traçabilité réglementaire au quotidien.',
      }),
      btnText: L({
        pt: 'Confirmar Registo Prioritário (Profissionais)',
        en: 'Confirm Priority Registration (Professionals)',
        fr: 'Confirmer l’Inscription Prioritaire (Professionnels)',
      }),
    },
    autodidata: {
      id: 'autodidata',
      label: L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' }),
      badge: L({
        pt: 'Estudo Independente · Telemóvel, Áudio Síncrono & FSRS',
        en: 'Independent Study · Mobile, Synced Audio & FSRS',
        fr: 'Étude Indépendante · Mobile, Audio Synchronisé & FSRS',
      }),
      speed: L({ pt: 'Acesso Livre', en: 'Open Access', fr: 'Accès Libre' }),
      namePlaceholder: L({ pt: 'Ex: Mauro Tavares', en: 'e.g., Mauro Tavares', fr: 'Ex : Mauro Tavares' }),
      emailLabel: L({ pt: 'E-mail Pessoal', en: 'Personal Email', fr: 'E-mail Personnel' }),
      emailPlaceholder: 'ex: mauro.tavares@email.com',
      perkHint: L({
        pt: 'Sem necessidade de vínculo escolar, universitário ou empresarial.',
        en: 'No school, university, or corporate affiliation required.',
        fr: 'Aucun lien scolaire, universitaire ou d’entreprise requis.',
      }),
      btnText: L({
        pt: 'Confirmar Registo (Autodidata)',
        en: 'Confirm Registration (Self-Learner)',
        fr: 'Confirmer l’Inscription (Autodidacte)',
      }),
    },
  };
}

export interface PricingPlan {
  id: 'free' | 'essential' | 'pro' | 'premium';
  name: string;
  description: string;
  priceLabel: string;
  cadenceLabel: string;
  highlighted?: boolean;
  ctaLabel: string;
  features: Array<{ text: string; included: boolean }>;
}

export function getPricingPlans(locale: AppLocale): PricingPlan[] {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      id: 'free',
      name: L({ pt: 'Plano Grátis (Free)', en: 'Free Plan', fr: 'Plan Gratuit (Free)' }),
      description: L({
        pt: 'Acesso base limitado para teste e retenção permanente do seu histórico.',
        en: 'Core free access for testing and permanent retention of your study history.',
        fr: 'Accès de base limité pour tester et conserver votre historique.',
      }),
      priceLabel: '0 Kz',
      cadenceLabel: L({ pt: '/ acesso base', en: '/ core access', fr: '/ accès de base' }),
      ctaLabel: L({ pt: 'Começar Gratuitamente', en: 'Start for Free', fr: 'Commencer Gratuitement' }),
      features: [
        {
          text: L({
            pt: 'Até 3 documentos (PDF, DOCX, TXT)',
            en: 'Up to 3 documents (PDF, DOCX, TXT)',
            fr: 'Jusqu’à 3 documents (PDF, DOCX, TXT)',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Perguntas diárias ao Tutor Kudu',
            en: 'Daily questions to Tutor Kudu',
            fr: 'Questions quotidiennes au Tuteur Kudu',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Quizzes básicos e histórico sempre guardado',
            en: 'Basic quizzes and permanently saved history',
            fr: 'Quiz de base et historique toujours conservé',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Sem acesso completo ao Modo Exame e Kudu Voice',
            en: 'Limited Exam Mode and Kudu Voice preview',
            fr: 'Accès limité au Mode Examen et Kudu Voice',
          }),
          included: false,
        },
      ],
    },
    {
      id: 'essential',
      name: L({ pt: 'Base / Académico', en: 'Base / Academic', fr: 'Base / Académique' }),
      description: L({
        pt: 'Para estudantes universitários com carga contínua de cadeiras e trabalhos.',
        en: 'For university students managing continuous coursework and exams.',
        fr: 'Pour les étudiants universitaires avec un rythme soutenu de cours et d’examens.',
      }),
      priceLabel: '15.000 Kz',
      cadenceLabel: L({ pt: '/ 30 dias', en: '/ 30 days', fr: '/ 30 jours' }),
      ctaLabel: L({ pt: 'Escolher Base / Académico', en: 'Choose Base / Academic', fr: 'Choisir Base / Académique' }),
      features: [
        {
          text: L({
            pt: 'Até 25 documentos activos na biblioteca',
            en: 'Up to 25 active documents in library',
            fr: 'Jusqu’à 25 documents actifs en bibliothèque',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Tutor Kudu expandido com citações [C1]',
            en: 'Expanded Tutor Kudu with [C1] citations',
            fr: 'Tuteur Kudu étendu avec citations [C1]',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Modo Exame completo + PDF Leve (Modo Bolso)',
            en: 'Full Exam Mode + Pocket PDF downloads',
            fr: 'Mode Examen complet + PDF Poche',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Repetição espaçada FSRS e flashcards',
            en: 'FSRS spaced repetition and flashcards',
            fr: 'Répétition espacée FSRS et flashcards',
          }),
          included: true,
        },
      ],
    },
    {
      id: 'pro',
      name: L({ pt: 'Pro / Avançado', en: 'Pro / Advanced', fr: 'Pro / Avancé' }),
      description: L({
        pt: 'Para quem procura máxima velocidade de preparação, simulados e domínio comprovado.',
        en: 'For learners seeking peak preparation speed, diagnostics, and verified mastery.',
        fr: 'Pour ceux qui visent une préparation rapide et une maîtrise prouvée.',
      }),
      priceLabel: '20.000 Kz',
      cadenceLabel: L({ pt: '/ 30 dias', en: '/ 30 days', fr: '/ 30 jours' }),
      highlighted: true,
      ctaLabel: L({ pt: 'Escolher Pro / Avançado', en: 'Choose Pro / Advanced', fr: 'Choisir Pro / Avancé' }),
      features: [
        {
          text: L({
            pt: 'Smart Library de até 50 documentos',
            en: 'Smart Library up to 50 documents',
            fr: 'Smart Library jusqu’à 50 documents',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Respostas com modelo RAG prioritário',
            en: 'Priority grounded RAG responses',
            fr: 'Réponses RAG ancrées prioritaires',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Modo Ouvir, Kudu Voice e Modo Exame completo',
            en: 'Listen Mode, Kudu Voice & full Exam Mode',
            fr: 'Mode Écoute, Kudu Voice & Mode Examen complet',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Passaporte de competências verificável',
            en: 'Verifiable skills passport',
            fr: 'Passeport de compétences vérifiable',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Suporte prioritário contínuo',
            en: 'Continuous priority support',
            fr: 'Support prioritaire continu',
          }),
          included: true,
        },
      ],
    },
    {
      id: 'premium',
      name: L({ pt: 'Premium / Profissional', en: 'Premium / Professional', fr: 'Premium / Professionnel' }),
      description: L({
        pt: 'Para docentes, investigadores, executivos e equipas com uso intensivo.',
        en: 'For faculty, researchers, executives, and intensive professional workflows.',
        fr: 'Pour les enseignants, chercheurs, cadres et usages professionnels intensifs.',
      }),
      priceLabel: '30.000 Kz',
      cadenceLabel: L({ pt: '/ 30 dias', en: '/ 30 days', fr: '/ 30 jours' }),
      ctaLabel: L({ pt: 'Escolher Premium', en: 'Choose Premium', fr: 'Choisir Premium' }),
      features: [
        {
          text: L({
            pt: 'Máxima capacidade documental e OCR avançado',
            en: 'Maximum document capacity and advanced OCR',
            fr: 'Capacité documentaire maximale et OCR avancé',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Processamento prioritário de alta velocidade',
            en: 'High-speed priority processing',
            fr: 'Traitement prioritaire haute vitesse',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Exportação completa de relatórios PDF/Markdown',
            en: 'Full PDF/Markdown report exports',
            fr: 'Export complet des rapports PDF/Markdown',
          }),
          included: true,
        },
        {
          text: L({
            pt: 'Kudu Voice alargado e análises aprofundadas',
            en: 'Extended Kudu Voice and deep analyses',
            fr: 'Kudu Voice étendu et analyses approfondies',
          }),
          included: true,
        },
      ],
    },
  ];
}

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
}

export function getFaqItems(locale: AppLocale): FaqItem[] {
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  return [
    {
      id: 1,
      question: L({ pt: '1. O que é a Kudula?', en: '1. What is Kudula?', fr: '1. Qu’est-ce que Kudula ?' }),
      answer: L({
        pt: 'A Kudula é um ecossistema cognitivo desenvolvido pela Nulongi que combina biblioteca pessoal inteligente (Smart Library), tutor socrático contextualizado (Tutor Kudu) e repetição espaçada FSRS para que compreenda e retenha conhecimento de forma duradoura.',
        en: 'Kudula is a cognitive learning ecosystem built by Nulongi combining a Smart Library, a context-grounded Socratic tutor (Tutor Kudu), and FSRS spaced repetition so you understand and retain knowledge for the long term.',
        fr: 'Kudula est un écosystème cognitif développé par Nulongi réunissant une Smart Library, un tuteur socratique contextualisé (Tuteur Kudu) et la répétition espacée FSRS pour comprendre et retenir durablement.',
      }),
    },
    {
      id: 2,
      question: L({ pt: '2. A Kudula é gratuita?', en: '2. Is Kudula free?', fr: '2. Kudula est-il gratuit ?' }),
      answer: L({
        pt: 'Sim. O plano Free permite criar a sua conta, carregar os seus primeiros documentos e interagir com o Tutor Kudu diariamente sem qualquer custo nem necessidade de cartão de crédito.',
        en: 'Yes. The Free plan lets you create an account, upload your first documents, and interact with Tutor Kudu daily at zero cost and with no credit card required.',
        fr: 'Oui. Le plan Free vous permet de créer un compte, d’importer vos premiers documents et d’échanger avec le Tuteur Kudu chaque jour sans frais ni carte bancaire.',
      }),
    },
    {
      id: 3,
      question: L({
        pt: '3. Preciso de conhecimentos técnicos para usar?',
        en: '3. Do I need technical skills to use it?',
        fr: '3. Ai-je besoin de compétences techniques pour l’utiliser ?',
      }),
      answer: L({
        pt: 'Não. A plataforma foi desenhada para ser simples e intuitiva: basta carregar o seu PDF, Word, apresentação ou apontamento e começar a ler, ouvir ou conversar em linguagem natural.',
        en: 'No. The platform is designed to be simple and intuitive: just upload your PDF, Word doc, slide deck, or notes and start reading, listening, or conversing in natural language.',
        fr: 'Non. La plateforme est conçue pour être simple et intuitive : importez votre PDF, fichier Word, présentation ou notes et commencez à lire, écouter ou discuter naturellement.',
      }),
    },
    {
      id: 4,
      question: L({
        pt: '4. Posso utilizar os meus próprios documentos e PDFs?',
        en: '4. Can I use my own documents and PDFs?',
        fr: '4. Puis-je utiliser mes propres documents et PDF ?',
      }),
      answer: L({
        pt: 'Sim — essa é a base da Kudula. Todas as explicações, resumos em 3 níveis, exercícios e citações são construídos directamente a partir do material que fornece (sebentas, livros, circulares ou relatórios técnicos).',
        en: 'Yes — that is the foundation of Kudula. Every explanation, 3-level summary, exercise, and citation is built directly from the material you provide (textbooks, lecture notes, circulars, or technical reports).',
        fr: 'Oui — c’est le cœur de Kudula. Chaque explication, résumé à 3 niveaux, exercice et citation est construit directement à partir des documents que vous importez.',
      }),
    },
    {
      id: 5,
      question: L({
        pt: '5. Que idiomas a Kudula suporta?',
        en: '5. Which languages does Kudula support?',
        fr: '5. Quelles langues sont prises en charge par Kudula ?',
      }),
      answer: L({
        pt: 'A Kudula suporta nativamente Português (Angola e Portugal), Inglês e Francês em toda a interface e nas respostas do Tutor Kudu, independentemente do idioma dos documentos que carrega.',
        en: 'Kudula natively supports Portuguese (Angola and Portugal), English, and French across the entire interface and Tutor Kudu AI responses, regardless of the language of your uploaded documents.',
        fr: 'Kudula prend nativement en charge le portugais (Angola et Portugal), l’anglais et le français dans toute l’interface et les réponses du Tuteur Kudu, quelle que soit la langue des documents importés.',
      }),
    },
    {
      id: 6,
      question: L({
        pt: '6. Posso utilizar a Kudula no telemóvel?',
        en: '6. Can I use Kudula on my phone?',
        fr: '6. Puis-je utiliser Kudula sur mon téléphone ?',
      }),
      answer: L({
        pt: 'Sim, a experiência é totalmente responsiva. Pode ler passagens formatadas, ouvir o Modo Ouvir em deslocações, conversar com o Kudu Voice e rever flashcards no telemóvel com a mesma fluidez do computador.',
        en: 'Yes, the experience is fully responsive. You can read formatted passages, use Listen Mode on the go, talk to Kudu Voice, and review flashcards on your phone just as smoothly as on desktop.',
        fr: 'Oui, l’expérience est entièrement responsive. Vous pouvez lire vos passages, écouter le Mode Écoute en déplacement, parler à Kudu Voice et réviser vos flashcards sur mobile.',
      }),
    },
    {
      id: 7,
      question: L({
        pt: '7. Como funciona a inteligência artificial sem inventar dados?',
        en: '7. How does the AI work without fabricating data?',
        fr: '7. Comment l’IA fonctionne-t-elle sans inventer de données ?',
      }),
      answer: L({
        pt: 'Utilizamos arquitectura RAG com preservação rigorosa de proveniência. O Tutor Kudu fundamenta as respostas nos trechos presentes nos seus documentos, indicando a secção e a página exacta e avisando quando a fonte não contém informação suficiente.',
        en: 'We use a provenance-preserving RAG architecture. Tutor Kudu grounds its answers in excerpts from your documents, indicating exact sections and page numbers and alerting you when a source lacks sufficient evidence.',
        fr: 'Nous utilisons une architecture RAG à traçabilité stricte. Le Tuteur Kudu fonde ses réponses sur vos extraits, indique section et page exactes et signale toute insuffisance de la source.',
      }),
    },
    {
      id: 8,
      question: L({
        pt: '8. O plano renova-se automaticamente ou gera dívida se eu não pagar?',
        en: '8. Does my plan auto-renew or create debt if I don’t renew?',
        fr: '8. Mon forfait se renouvelle-t-il automatiquement ou génère-t-il une dette ?',
      }),
      answer: L({
        pt: 'Não. Todos os planos da Kudula funcionam em modelo pré-pago (30 dias, ou 7 dias no Passe Modo Exame), sem fidelização e sem dívida acumulada. Quando o prazo termina e não renova, a sua conta volta automaticamente para o Plano Grátis e os seus documentos e histórico ficam sempre guardados.',
        en: 'No. All Kudula plans work on a prepaid pass model (30 days, or 7 days for Exam Mode) with zero lock-in and zero accumulated debt. When the period ends without renewal, your account returns automatically to the Free plan while keeping all your documents and history safe.',
        fr: 'Non. Tous les forfaits Kudula sont prépayés (30 jours, ou 7 jours pour le Mode Examen), sans engagement et sans dette. À la fin de la période, votre compte repasse automatiquement au plan Gratuit en conservant tous vos documents et votre historique.',
      }),
    },
    {
      id: 9,
      question: L({
        pt: '9. Os meus documentos e dados pessoais estão protegidos?',
        en: '9. Are my documents and personal data protected?',
        fr: '9. Mes documents et données personnelles sont-ils protégés ?',
      }),
      answer: L({
        pt: 'A privacidade é um princípio central. Os seus ficheiros são privados por padrão, nunca são partilhados publicamente nem usados para treinar modelos externos, respeitando a Lei de Protecção de Dados de Angola (APD Lei n.º 22/11).',
        en: 'Privacy is a core principle. Your files are private by default, never shared publicly or used to train external models, in compliance with Angola’s Data Protection Law (APD Law No. 22/11).',
        fr: 'La confidentialité est un principe fondamental. Vos fichiers sont privés par défaut, jamais partagés ni utilisés pour entraîner des modèles externes, conformément à la Loi sur la Protection des Données (APD Loi n° 22/11).',
      }),
    },
  ];
}
