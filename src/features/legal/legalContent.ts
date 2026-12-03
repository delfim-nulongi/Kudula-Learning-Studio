import { CURRENT_TERMS_VERSION, type AppLocale, type LegalDocumentId } from '@/src/types/contracts';

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocumentContent {
  id: LegalDocumentId;
  shortTitle: string;
  title: string;
  subtitle: string;
  version: string;
  effectiveDate: string;
  jurisdictions: string[];
  summaryCallout: string;
  sections: LegalSection[];
}

export interface LegalUiLabels {
  centerTitle: string;
  centerSubtitle: string;
  versionLabel: string;
  effectiveLabel: string;
  printLabel: string;
  closeLabel: string;
  backToAppLabel: string;
  contactHeading: string;
  contactBody: string;
  tocHeading: string;
}

export const LEGAL_DOC_IDS: LegalDocumentId[] = [
  'terms',
  'privacy',
  'copyright',
  'cookies',
  'minors',
];

export const LEGAL_PATH_PREFIX = '/legal/';

export function parseLegalDocFromPathname(pathname: string): LegalDocumentId | null {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  if (!normalized.startsWith(LEGAL_PATH_PREFIX)) return null;
  const slug = normalized.slice(LEGAL_PATH_PREFIX.length);
  if ((LEGAL_DOC_IDS as string[]).includes(slug)) {
    return slug as LegalDocumentId;
  }
  if (slug === '' || slug === 'index') return 'terms';
  return null;
}

export function getLegalUiLabels(locale: AppLocale): LegalUiLabels {
  if (locale === 'en-US') {
    return {
      centerTitle: 'Kudula Learning Studio · Legal & Compliance',
      centerSubtitle: 'Nulongi — Transparency, Data Sovereignty & Academic Integrity',
      versionLabel: 'Version',
      effectiveLabel: 'Effective date',
      printLabel: 'Print / Save PDF',
      closeLabel: 'Close',
      backToAppLabel: 'Return to Kudula',
      contactHeading: 'Data Protection & Legal Channel',
      contactBody:
        'For privacy requests, APD/GDPR inquiries, or copyright notices, contact Nulongi Legal & DPO at legal@nulongi.ao or copyright@nulongi.ao.',
      tocHeading: 'Sections',
    };
  }
  if (locale === 'fr-FR') {
    return {
      centerTitle: 'Kudula Learning Studio · Centre Juridique',
      centerSubtitle: 'Nulongi — Transparence, Souveraineté des Données et Éthique Académique',
      versionLabel: 'Version',
      effectiveLabel: 'En vigueur depuis le',
      printLabel: 'Imprimer / PDF',
      closeLabel: 'Fermer',
      backToAppLabel: 'Retourner sur Kudula',
      contactHeading: 'Canal Juridique & DPO',
      contactBody:
        'Pour toute demande relative à vos données (Loi 22/11, RGPD) ou aux droits d’auteur, contactez Nulongi à legal@nulongi.ao ou copyright@nulongi.ao.',
      tocHeading: 'Sommaire',
    };
  }
  if (locale === 'pt-PT') {
    return {
      centerTitle: 'Kudula Learning Studio · Centro Legal',
      centerSubtitle: 'Nulongi — Transparência, Soberania de Dados e Integridade Académica',
      versionLabel: 'Versão',
      effectiveLabel: 'Em vigor desde',
      printLabel: 'Imprimir / PDF',
      closeLabel: 'Fechar',
      backToAppLabel: 'Voltar à Kudula',
      contactHeading: 'Canal Jurídico e Encarregado de Protecção de Dados',
      contactBody:
        'Para pedidos de privacidade (Lei n.º 22/11, RGPD, LGPD) ou denúncias de direitos de autor, contacte a Nulongi através de legal@nulongi.ao ou copyright@nulongi.ao.',
      tocHeading: 'Secções',
    };
  }
  // pt-AO (default canonical)
  return {
    centerTitle: 'Kudula Learning Studio · Centro Legal',
    centerSubtitle: 'Nulongi — Transparência, Protecção de Dados e Integridade Académica',
    versionLabel: 'Versão',
    effectiveLabel: 'Em vigor desde',
    printLabel: 'Imprimir / Guardar PDF',
    closeLabel: 'Fechar',
    backToAppLabel: 'Voltar à Kudula',
    contactHeading: 'Canal Jurídico e Protecção de Dados (DPO)',
    contactBody:
      'Para exercício de direitos (Lei n.º 22/11 APD Angola, RGPD, LGPD) ou notificações de direitos de autor (Lei n.º 15/14 / DMCA), contacte a Nulongi em legal@nulongi.ao ou copyright@nulongi.ao.',
    tocHeading: 'Índice do Documento',
  };
}

const EFFECTIVE_DATE_PT = '29 de Novembro de 2026';
const EFFECTIVE_DATE_EN = 'November 29, 2026';
const EFFECTIVE_DATE_FR = '29 novembre 2026';

function buildPortugueseDocuments(variant: 'pt-AO' | 'pt-PT'): Record<LegalDocumentId, LegalDocumentContent> {
  const isPtPt = variant === 'pt-PT';
  const regText = isPtPt
    ? 'Lei n.º 22/11 (Angola), RGPD (UE 2016/679) e LGPD (Brasil)'
    : 'Lei n.º 22/11 (Protecção de Dados Pessoais de Angola — APD), RGPD e LGPD';

  return {
    terms: {
      id: 'terms',
      shortTitle: 'Termos de Uso',
      title: 'Termos e Condições de Uso — Kudula Learning Studio',
      subtitle: 'Regras de utilização da plataforma educativa Kudula Learning Studio operada pela Nulongi.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_PT,
      jurisdictions: ['Código Civil Angolano', 'Normas EdTech / SaaS', 'Lei n.º 22/11'],
      summaryCallout:
        'A Kudula é um assistente pedagógico com inteligência artificial desenhado para apoiar o estudo activo sobre as tuas fontes. Não substitui professores, avaliação académica oficial, nem aconselhamento médico, jurídico ou financeiro.',
      sections: [
        {
          id: 'aceitacao',
          heading: '1. Aceitação, Registo e Elegibilidade',
          paragraphs: [
            'Ao criar uma conta ou utilizar a plataforma Kudula (desenvolvida e operada pela Nulongi), o utilizador declara que leu, compreendeu e aceita integralmente os presentes Termos e Condições de Uso, bem como a Política de Privacidade e a Política de Direitos de Autor.',
            'O registo de aceitação (versão dos termos e data/hora exacta) é guardado de forma auditável no perfil da conta para fins de conformidade contratual e legal.',
          ],
          bullets: [
            'Utilizadores com 18 anos ou mais podem celebrar este acordo directamente.',
            'Utilizadores menores de 18 anos devem obter autorização prévia do pai, mãe ou encarregado de educação, nos termos do Anexo de Protecção de Menores.',
            'O utilizador é responsável pela veracidade dos dados fornecidos e pela confidencialidade da sua palavra-passe.',
          ],
        },
        {
          id: 'ia-limites',
          heading: '2. Natureza da Inteligência Artificial e Isenção de Responsabilidade',
          paragraphs: [
            'As funcionalidades de inteligência artificial da Kudula — incluindo o Tutor Kudu (chat de texto), o Kudu Voice (tutoria por voz), o Learning Studio, o Quadro Visual, os resumos em camadas e o Course Builder — actuam exclusivamente como apoio pedagógico baseado nos documentos fornecidos pelo utilizador.',
            'Apesar de aplicarmos mecanismos rigorosos de citação por documento e página (grounding), sistemas de inteligência artificial generativa podem ocasionalmente produzir imprecisões, omissões ou interpretações incompletas.',
          ],
          bullets: [
            'A Kudula não emite certificados oficiais, notas académicas vinculativas nem substitui docentes ou instituições de ensino.',
            'As respostas geradas pela IA nunca constituem parecer jurídico, diagnóstico médico, prescrição clínica ou recomendação financeira.',
            'Cabe sempre ao utilizador confirmar informações críticas nas fontes originais, manuais oficiais e junto dos seus professores.',
          ],
        },
        {
          id: 'etica-academica',
          heading: '3. Uso Académico Ético e Condutas Proibidas',
          paragraphs: [
            'A Kudula foi desenhada para promover aprendizagem genuína, compreensão profunda e autonomia intelectual. O utilizador compromete-se a respeitar as normas de integridade académica da sua escola, universidade ou entidade formadora.',
          ],
          bullets: [
            'É proibido utilizar a plataforma para fraude em exames, plágio sistemático ou submissão de trabalhos gerados por IA como obra exclusiva quando proibido pela instituição.',
            'É proibido carregar ficheiros maliciosos, tentar contornar limites de taxa (rate limits), aceder a dados de terceiros, realizar engenharia reversa ou automatizar extracções abusivas da API.',
            'É proibido carregar conteúdos ilegais, difamatórios, pornográficos, de incitação ao ódio ou que violem direitos de autor de terceiros.',
          ],
        },
        {
          id: 'propriedade',
          heading: '4. Propriedade Intelectual e Conteúdos do Utilizador',
          paragraphs: [
            'O utilizador conserva integralmente a titularidade dos documentos, apontamentos, textos e materiais que carrega na sua Smart Library. A Nulongi recebe apenas uma licença técnica limitada, revogável e não exclusiva para alojar, indexar (incluindo embeddings vectoriais isolados por conta) e apresentar esses materiais ao próprio utilizador.',
            'O software, marca Kudula, design, interface, mascote Kudu e arquitectura pedagógica pertencem exclusivamente à Nulongi.',
          ],
        },
        {
          id: 'suspensao',
          heading: '5. Planos, Disponibilidade, Suspensão e Encerramento',
          paragraphs: [
            'A Nulongi reserva-se o direito de suspender temporariamente ou encerrar contas que violem gravemente estes Termos, comprometam a segurança da infraestrutura ou acumulem notificações fundadas de violação de direitos de autor.',
            'O utilizador pode encerrar a sua conta e apagar permanentemente todos os seus dados a qualquer momento em Definições → Privacidade e Soberania de Dados.',
          ],
        },
        {
          id: 'lei-foro',
          heading: '6. Lei Aplicável e Resolução de Litígios',
          paragraphs: [
            'Os presentes Termos regem-se pela legislação da República de Angola, sem prejuízo das normas imperativas de protecção do consumidor e de dados pessoais aplicáveis no país de residência do utilizador.',
          ],
        },
      ],
    },

    privacy: {
      id: 'privacy',
      shortTitle: 'Privacidade',
      title: 'Política de Privacidade e Protecção de Dados — Kudula Learning Studio',
      subtitle: `Transparência total sobre como a Kudula Learning Studio recolhe, protege e elimina os teus dados (${regText}).`,
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_PT,
      jurisdictions: ['Lei n.º 22/11 (APD Angola)', 'RGPD (UE)', 'LGPD (Brasil)'],
      summaryCallout:
        'Os teus documentos privados pertencem-te. A Kudula NUNCA vende os teus dados pessoais nem utiliza os teus PDFs, apontamentos ou gravações privadas para treinar modelos públicos de inteligência artificial.',
      sections: [
        {
          id: 'responsavel',
          heading: '1. Responsável pelo Tratamento',
          paragraphs: [
            'O responsável pelo tratamento dos dados pessoais tratados na plataforma Kudula é a Nulongi (contacto de privacidade e DPO: legal@nulongi.ao).',
          ],
        },
        {
          id: 'dados-recolhidos',
          heading: '2. Categorias de Dados Recolhidos',
          paragraphs: [
            'Recolhemos apenas os dados estritamente necessários para fornecer a tua experiência de aprendizagem personalizada:',
          ],
          bullets: [
            'Dados de conta e perfil: nome, endereço de e-mail, número de telemóvel (opcional), instituição, perfil educativo, faixa etária e registo de aceitação legal.',
            'Conteúdos de estudo: documentos PDF/TXT/DOCX/PPTX carregados na Smart Library, apontamentos, cursos criados, exercícios, respostas de quizzes e notas de margem.',
            'Interacções com o Tutor Kudu e Kudu Voice: histórico de conversas pedagógicas no Learning Studio, transcrições de sessões de voz e artefactos guardados por iniciativa do utilizador.',
            'Telemetria de aprendizagem KUI (opcional/controlável): sinais pedagógicos para adaptar dificuldade e estilo explicativo, sujeitos a consentimento explícito em Definições.',
          ],
        },
        {
          id: 'infraestrutura-ia',
          heading: '3. Armazenamento Seguro e Não-Utilização para Treino de IA',
          paragraphs: [
            'Os dados estruturados e embeddings vectoriais são armazenados em bases de dados PostgreSQL com isolamento rigoroso por conta (Row-Level Security e validação de titularidade) na infraestrutura Supabase, e os ficheiros carregados são guardados em buckets privados no Supabase Storage.',
            'O processamento de inteligência artificial recorre a APIs empresariais na Google Cloud / Gemini sob compromissos contratuais de confidencialidade. Os documentos privados carregados pelos utilizadores NÃO são utilizados para treinar modelos fundacionais públicos nem partilhados com outros utilizadores.',
          ],
        },
        {
          id: 'seguranca',
          heading: '4. Medidas Técnicas de Segurança',
          paragraphs: [
            'Aplicamos encriptação em trânsito (HTTPS/TLS), palavras-passe protegidas com scrypt + sal aleatório único, cookies de sessão HttpOnly assinados criptograficamente (HMAC-SHA256), protecção anti-IDOR em todos os endpoints e registo de auditoria sem exposição de palavras-passe ou conteúdos privados.',
          ],
        },
        {
          id: 'direitos',
          heading: '5. Direitos do Titular dos Dados (Acesso, Portabilidade e Esquecimento)',
          paragraphs: [
            'Nos termos da Lei n.º 22/11 de Angola, do RGPD (UE) e da LGPD (Brasil), o utilizador pode exercer directamente na plataforma os seus direitos:',
          ],
          bullets: [
            'Acesso e Portabilidade: exportar todos os dados do perfil, workspaces e metadados em formato JSON estruturado em Definições → Exportar Dados.',
            'Rectificação: actualizar nome, instituição, preferências e perfil de segurança a qualquer momento.',
            'Eliminação Definitiva (Direito ao Esquecimento): utilizar o botão "Eliminar conta permanentemente" em Definições, mediante confirmação de palavra-passe, removendo definitivamente a conta, sessões, cursos, quizzes, registos PostgreSQL e todos os ficheiros físicos do Supabase Storage.',
            'Revogação de Consentimento KUI: desactivar ou apagar o histórico comportamental KUI com um clique.',
          ],
        },
        {
          id: 'menores-privacidade',
          heading: '6. Protecção de Menores',
          paragraphs: [
            'Contas identificadas como menores de 18 anos activam automaticamente o Modo Seguro para Menores (Minor Safe Mode), com filtragem pedagógica reforçada, ausência de publicidade dirigida e possibilidade de registo do e-mail do encarregado de educação. Consulte o Anexo de Protecção de Menores para detalhes completos.',
          ],
        },
      ],
    },

    copyright: {
      id: 'copyright',
      shortTitle: 'Direitos de Autor',
      title: 'Política de Direitos de Autor e Canal de Denúncia — Kudula Learning Studio',
      subtitle: 'Conformidade com a Lei n.º 15/14 de Angola (Direitos de Autor e Conexos) e procedimentos DMCA.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_PT,
      jurisdictions: ['Lei n.º 15/14 (Angola)', 'DMCA (17 U.S.C. § 512)', 'Safe Harbor'],
      summaryCallout:
        'A Kudula actua como ambiente privado de estudo pessoal. Cada utilizador é responsável por carregar apenas materiais de que seja autor, que estejam em domínio público ou para os quais possua autorização legítima de estudo.',
      sections: [
        {
          id: 'responsabilidade-upload',
          heading: '1. Responsabilidade do Utilizador no Carregamento de Ficheiros',
          paragraphs: [
            'Os ficheiros carregados na Smart Library ficam isolados no workspace privado do utilizador e não são publicados nem distribuídos publicamente a terceiros.',
            'Ao carregar qualquer PDF, apresentação, documento ou texto na Kudula, o utilizador declara e garante que:',
          ],
          bullets: [
            'É o titular dos direitos de autor, possui licença/autorização do titular ou utiliza o material estritamente ao abrigo de excepções legais para estudo privado e investigação académica.',
            'Não utilizará a plataforma para armazenar, distribuir ou partilhar cópias não autorizadas de livros comerciais ou obras protegidas.',
          ],
        },
        {
          id: 'safe-harbor',
          heading: '2. Regime de Porto Seguro (Safe Harbor) e Remoção Célere',
          paragraphs: [
            'A Nulongi respeita rigorosamente os direitos de propriedade intelectual de autores, editoras, universidades e criadores. Enquanto prestador de alojamento técnico, agimos prontamente perante notificações válidas de violação de direitos de autor (Notice-and-Takedown).',
          ],
        },
        {
          id: 'canal-denuncia',
          heading: '3. Como Submeter uma Denúncia de Direitos de Autor',
          paragraphs: [
            'Se é titular de direitos de autor (ou representante autorizado) e acredita que algum conteúdo alojado na Kudula viola os seus direitos ao abrigo da Lei n.º 15/14 de Angola ou do DMCA, envie uma notificação formal para copyright@nulongi.ao (com cópia para legal@nulongi.ao) contendo:',
          ],
          bullets: [
            'Identificação completa do titular dos direitos e dados de contacto (nome, entidade, e-mail e telefone).',
            'Descrição precisa da obra protegida alegadamente infringida (título, ISBN/registo ou comprovativo de titularidade).',
            'Informação suficiente para localizar o material na plataforma (URL, identificador de recurso ou conta, se conhecido).',
            'Declaração de boa-fé de que o uso reclamado não foi autorizado pelo titular dos direitos nem pela lei.',
            'Assinatura física ou electrónica do titular ou do seu representante legal.',
          ],
        },
        {
          id: 'procedimento-reincidencia',
          heading: '4. Prazo de Resposta, Contranotificação e Reincidência',
          paragraphs: [
            'As notificações completas são analisadas com prioridade, com acusação de recepção em até 48 horas úteis e remoção ou bloqueio célere de conteúdos confirmadamente infractores. Contas com violações reiteradas serão suspensas ou encerradas definitivamente.',
          ],
        },
      ],
    },

    cookies: {
      id: 'cookies',
      shortTitle: 'Cookies e KUI',
      title: 'Política de Cookies e Telemetria KUI — Kudula Learning Studio',
      subtitle: 'Distinção clara entre cookies estritamente necessários de autenticação e telemetria pedagógica opcional.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_PT,
      jurisdictions: ['Lei n.º 22/11 (Angola)', 'RGPD / ePrivacy (UE)', 'LGPD'],
      summaryCallout:
        'A Kudula NÃO utiliza cookies de publicidade comportamental nem rastreadores de terceiros para anúncios. Usamos apenas um cookie essencial de sessão seguro e controlos opcionais de adaptação pedagógica KUI.',
      sections: [
        {
          id: 'cookies-essenciais',
          heading: '1. Cookies Estritamente Necessários (Autenticação e Segurança)',
          paragraphs: [
            'Para manter a tua sessão iniciada em segurança e proteger contra ataques CSRF e sequestro de sessão, a Kudula utiliza exclusivamente um cookie técnico estritamente necessário:',
          ],
          bullets: [
            'kudula_session: Cookie HttpOnly, assinado criptograficamente (HMAC-SHA256) com atributo SameSite e flag Secure em HTTPS. Não é acessível por JavaScript malicioso e serve unicamente para autenticar pedidos à API.',
            'Preferências locais do navegador (localStorage): idioma da interface (pt-AO, pt-PT, en-US, fr-FR) e tema visual (Claro/Escuro/Sistema), sem qualquer rastreamento entre sites.',
          ],
        },
        {
          id: 'telemetria-kui',
          heading: '2. Motor de Inteligência do Utilizador (KUI) e Telemetria Pedagógica',
          paragraphs: [
            'O sistema KUI (Kudula User Intelligence) observa sinais de aprendizagem dentro da própria aplicação (ex.: preferência por analogias, ritmo de revisão de flashcards ou profundidade explicativa) exclusivamente para personalizar a tutoria do Tutor Kudu.',
          ],
          bullets: [
            'Separamos rigorosamente os dados declarados pelo utilizador das hipóteses comportamentais inferidas.',
            'A recolha comportamental KUI depende do consentimento transparente do utilizador e pode ser activada, revista, pausada ou totalmente limpa em qualquer momento em Definições → Inteligência KUI e Privacidade.',
            'Não partilhamos telemetria KUI com redes de publicidade ou corretores de dados.',
          ],
        },
        {
          id: 'gestao-cookies',
          heading: '3. Gestão e Revogação',
          paragraphs: [
            'O cookie de sessão é automaticamente invalidado e removido ao clicar em "Terminar sessão" ou ao eliminar a conta. Podes também gerir ou apagar cookies nas definições do teu navegador.',
          ],
        },
      ],
    },

    minors: {
      id: 'minors',
      shortTitle: 'Protecção de Menores',
      title: 'Anexo de Protecção de Menores — Kudula Learning Studio',
      subtitle: 'Salvaguardas especiais para estudantes menores de 18 anos no Ensino Secundário e Médio.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_PT,
      jurisdictions: ['Lei n.º 22/11 (Angola)', 'RGPD Art. 8', 'COPPA'],
      summaryCallout:
        'A segurança de crianças e adolescentes é prioritária na Kudula. Estudantes menores de 18 anos requerem autorização do encarregado de educação e beneficiam automaticamente do Modo Seguro para Menores.',
      sections: [
        {
          id: 'autorizacao-encarregado',
          heading: '1. Autorização do Encarregado de Educação',
          paragraphs: [
            'Se o estudante tiver menos de 18 anos (incluindo faixas etárias abaixo dos 16 anos e dos 16 aos 17 anos), a criação e utilização da conta Kudula pressupõe o conhecimento e autorização expressa do pai, mãe ou encarregado de educação.',
            'Durante o registo e em Definições, é possível indicar o endereço de e-mail do encarregado de educação para transparência e acompanhamento.',
          ],
        },
        {
          id: 'modo-seguro',
          heading: '2. Modo Seguro para Menores (Minor Safe Mode)',
          paragraphs: [
            'Quando uma conta é registada com faixa etária inferior a 18 anos, a Kudula activa automaticamente salvaguardas adicionais:',
          ],
          bullets: [
            'Comunicação pedagógica adaptada à idade e bloqueio reforçado de conteúdos inadequados.',
            'Ausência absoluta de publicidade comportamental, perfis comerciais ou venda de dados.',
            'Workspace privado isolado — outros utilizadores não podem contactar nem pesquisar perfis de menores.',
          ],
        },
        {
          id: 'direitos-pais',
          heading: '3. Direitos dos Pais e Encarregados de Educação',
          paragraphs: [
            'Pais e encarregados de educação podem a qualquer momento solicitar acesso, exportação ou eliminação definitiva dos dados do menor directamente em Definições ou através do canal legal@nulongi.ao.',
          ],
        },
      ],
    },
  };
}

function buildEnglishDocuments(): Record<LegalDocumentId, LegalDocumentContent> {
  return {
    terms: {
      id: 'terms',
      shortTitle: 'Terms of Use',
      title: 'Kudula Learning Studio — Terms & Conditions of Use',
      subtitle: 'Governing rules for using the Kudula Learning Studio AI learning platform operated by Nulongi.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_EN,
      jurisdictions: ['Angolan Civil Code', 'International EdTech / SaaS Standards', 'Law No. 22/11'],
      summaryCallout:
        'Kudula is an AI pedagogical study assistant designed to support active learning over your own sources. It does not replace teachers, official academic grading, or medical, legal, or financial advice.',
      sections: [
        {
          id: 'acceptance',
          heading: '1. Acceptance, Registration & Eligibility',
          paragraphs: [
            'By creating an account or accessing Kudula (developed and operated by Nulongi), you agree to be bound by these Terms and Conditions of Use, our Privacy Policy, and our Copyright Policy.',
            'Your acceptance timestamp and the accepted Terms version are recorded in our database as auditable clickwrap consent.',
          ],
          bullets: [
            'Learners aged 18 or older may enter into these Terms directly.',
            'Learners under 18 require prior parent or legal guardian authorization under our Minors Protection Annex.',
            'You are responsible for keeping your credentials confidential and your account information accurate.',
          ],
        },
        {
          id: 'ai-disclaimer',
          heading: '2. AI Pedagogical Limitations & Disclaimer of Liability',
          paragraphs: [
            'Kudula AI features — including Tutor Kudu text chat, Kudu Voice, Learning Studio, Visual Board, layered summaries, and Course Builder — operate strictly as study aids grounded in user-provided sources.',
            'Although we enforce document-and-page citation grounding, generative AI models may still produce occasional inaccuracies or omissions.',
          ],
          bullets: [
            'Kudula does not issue official diplomas, binding academic grades, or institutional certification.',
            'AI responses never constitute medical, legal, clinical, or financial advice.',
            'Users must always verify critical facts against primary textbooks, official curricula, and qualified educators.',
          ],
        },
        {
          id: 'academic-ethics',
          heading: '3. Ethical Academic Use & Prohibited Conduct',
          paragraphs: [
            'Kudula exists to cultivate genuine mastery and critical thinking. Users must abide by the academic integrity policies of their school, university, or training institution.',
          ],
          bullets: [
            'Do not use Kudula for exam cheating, plagiarism, or submitting AI-generated outputs as original work where prohibited.',
            'Do not upload malware, bypass rate limits, attempt unauthorized access to other users’ resources, or abuse platform APIs.',
            'Do not upload unlawful, abusive, or infringing content.',
          ],
        },
        {
          id: 'ip',
          heading: '4. Intellectual Property & User Content',
          paragraphs: [
            'You retain full ownership of the study documents and notes you upload to your Smart Library. You grant Nulongi only a limited, revocable technical license to host, index (including account-isolated vector embeddings), and render your materials strictly for your own workspace.',
            'The Kudula brand, software, UI architecture, and Kudu mascot remain the exclusive property of Nulongi.',
          ],
        },
        {
          id: 'suspension',
          heading: '5. Suspension & Account Termination',
          paragraphs: [
            'Nulongi may suspend or terminate accounts that materially breach these Terms, threaten platform security, or incur repeated valid copyright infringement notices.',
            'You may permanently delete your account and all stored files at any time via Settings → Privacy & Data Sovereignty.',
          ],
        },
      ],
    },
    privacy: {
      id: 'privacy',
      shortTitle: 'Privacy Policy',
      title: 'Kudula Learning Studio — Privacy & Data Protection Policy',
      subtitle: 'How Kudula Learning Studio collects, safeguards, and deletes personal data under Angola Law No. 22/11 (APD), GDPR, and LGPD.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_EN,
      jurisdictions: ['Angola Law No. 22/11 (APD)', 'GDPR (EU)', 'LGPD (Brazil)'],
      summaryCallout:
        'Your private study documents belong to you. Kudula NEVER sells personal data and NEVER uses your private PDFs, notes, or voice transcripts to train public foundation AI models.',
      sections: [
        {
          id: 'controller',
          heading: '1. Data Controller',
          paragraphs: [
            'Nulongi acts as Data Controller for personal data processed in Kudula. Contact our Legal & Data Protection Officer at legal@nulongi.ao.',
          ],
        },
        {
          id: 'collected',
          heading: '2. Data We Collect',
          paragraphs: [
            'We collect only the information needed to deliver your personalized workspace:',
          ],
          bullets: [
            'Account & profile details: name, email, optional phone number, educational institution, profile type, age band, and clickwrap consent timestamp/version.',
            'Study sources & artifacts: uploaded PDF/TXT/DOCX/PPTX documents, courses, quizzes, flashcards, and margin notes.',
            'Tutor Kudu & Kudu Voice sessions: study conversations, voice transcripts, and user-saved studio artifacts.',
            'KUI learning signals (opt-in/controllable): pedagogical preferences and behavioral adaptation signals managed directly in Settings.',
          ],
        },
        {
          id: 'storage-ai',
          heading: '3. Secure Cloud Infrastructure & Zero Public AI Training',
          paragraphs: [
            'Account data and vector embeddings are stored in PostgreSQL on Supabase with strict owner isolation and Row-Level Security (RLS). Uploaded files are stored in private Supabase Storage buckets.',
            'AI inference runs through Google Cloud / Gemini APIs under strict confidentiality terms. Private user uploads are never shared across accounts and never used to train public AI models.',
          ],
        },
        {
          id: 'rights',
          heading: '4. Your Data Subject Rights',
          paragraphs: [
            'Under Angola Law No. 22/11, GDPR, and LGPD, you have self-service control over your data:',
          ],
          bullets: [
            'Access & Portability: export your account, workspace, and document metadata in structured JSON from Settings.',
            'Rectification: update profile details and safety settings anytime.',
            'Right to Erasure: permanently delete your account, PostgreSQL records, and all Supabase Storage files using "Permanently delete account" in Settings (password-confirmed).',
          ],
        },
      ],
    },
    copyright: {
      id: 'copyright',
      shortTitle: 'Copyright & DMCA',
      title: 'Kudula Learning Studio — Copyright Policy & Infringement Reporting Channel',
      subtitle: 'Compliance with Angola Law No. 15/14 on Copyright and Related Rights and DMCA Notice-and-Takedown.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_EN,
      jurisdictions: ['Angola Law No. 15/14', 'DMCA (17 U.S.C. § 512)', 'Safe Harbor'],
      summaryCallout:
        'Upload only personal study materials or files you are legally authorized to use. Kudula enforces a responsive notice-and-takedown channel for rights holders.',
      sections: [
        {
          id: 'upload-duty',
          heading: '1. User Responsibility on Document Uploads',
          paragraphs: [
            'Documents uploaded to Kudula remain private inside your personal library and are not publicly distributed. By uploading any file, you warrant that you own the rights, hold authorization, or use it under applicable private study exceptions.',
          ],
        },
        {
          id: 'takedown',
          heading: '2. Copyright Infringement Reporting Channel (DMCA / Law 15/14)',
          paragraphs: [
            'Rights holders or authorized agents may submit formal takedown notices to copyright@nulongi.ao (cc: legal@nulongi.ao) including:',
          ],
          bullets: [
            'Full identification and contact details of the rights holder or authorized representative.',
            'Clear identification of the copyrighted work claimed to be infringed.',
            'Sufficient details to locate the material on Kudula.',
            'A good-faith statement that the use is unauthorized and an electronic or physical signature.',
          ],
        },
        {
          id: 'sla',
          heading: '3. Review SLA & Repeat Infringers',
          paragraphs: [
            'Valid notices are acknowledged within 48 business hours and acted upon expeditiously. Accounts engaging in repeat infringement will be suspended or permanently terminated.',
          ],
        },
      ],
    },
    cookies: {
      id: 'cookies',
      shortTitle: 'Cookies & KUI',
      title: 'Kudula Learning Studio — Cookies & KUI Telemetry Policy',
      subtitle: 'Clear separation between strictly necessary security cookies and optional KUI learning adaptation.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_EN,
      jurisdictions: ['Angola Law No. 22/11', 'GDPR / ePrivacy', 'LGPD'],
      summaryCallout:
        'Kudula uses ZERO third-party advertising trackers. Only one strictly necessary HttpOnly session cookie is required to keep you securely signed in.',
      sections: [
        {
          id: 'necessary',
          heading: '1. Strictly Necessary Session Cookie',
          paragraphs: [
            'Kudula sets a single HttpOnly, HMAC-SHA256 signed authentication cookie (kudula_session) with SameSite and Secure flags to protect your active session. Interface theme and locale preferences are stored locally in your browser without cross-site tracking.',
          ],
        },
        {
          id: 'kui',
          heading: '2. Optional KUI Pedagogical Telemetry',
          paragraphs: [
            'The Kudula User Intelligence (KUI) layer adapts explanations and review pacing exclusively for your learning experience. Behavioral inference is transparent, opt-in, and can be paused or wiped anytime inside Settings.',
          ],
        },
      ],
    },
    minors: {
      id: 'minors',
      shortTitle: 'Minors Protection',
      title: 'Kudula Learning Studio — Minors Protection Annex',
      subtitle: 'Special safeguards and parental authorization requirements for learners under 18.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_EN,
      jurisdictions: ['Angola Law No. 22/11', 'GDPR Art. 8', 'COPPA'],
      summaryCallout:
        'Learners under 18 must have parent or guardian authorization and automatically receive Minor Safe Mode protections with zero behavioral advertising.',
      sections: [
        {
          id: 'guardian',
          heading: '1. Parent or Legal Guardian Authorization',
          paragraphs: [
            'Creating an account for a learner under 18 requires the consent and supervision of a parent or legal guardian. Guardians may record their contact email in the learner’s safety profile.',
          ],
        },
        {
          id: 'safeguards',
          heading: '2. Automatic Minor Safe Mode',
          paragraphs: [
            'Accounts registered under 18 automatically activate Minor Safe Mode: age-appropriate AI guardrails, private non-searchable workspaces, and zero commercial profiling or targeted ads.',
          ],
        },
        {
          id: 'guardian-rights',
          heading: '3. Guardian Access & Erasure Rights',
          paragraphs: [
            'Parents or guardians may review, export, or permanently delete a minor’s account at any time in Settings or by emailing legal@nulongi.ao.',
          ],
        },
      ],
    },
  };
}

function buildFrenchDocuments(): Record<LegalDocumentId, LegalDocumentContent> {
  return {
    terms: {
      id: 'terms',
      shortTitle: 'Conditions d’Utilisation',
      title: 'Conditions Générales d’Utilisation — Kudula Learning Studio',
      subtitle: 'Règles d’utilisation de la plateforme éducative Kudula Learning Studio exploitée par Nulongi.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_FR,
      jurisdictions: ['Code Civil Angolais', 'Normes EdTech / SaaS', 'Loi n.º 22/11'],
      summaryCallout:
        'Kudula est un assistant pédagogique d’IA conçu pour soutenir l’apprentissage actif à partir de vos propres sources. Il ne remplace ni les enseignants, ni l’évaluation officielle, ni un avis médical, juridique ou financier.',
      sections: [
        {
          id: 'acceptation',
          heading: '1. Acceptation, Inscription et Éligibilité',
          paragraphs: [
            'En créant un compte sur Kudula (opéré par Nulongi), vous acceptez intégralement les présentes Conditions d’Utilisation, la Politique de Confidentialité et la Politique de Droits d’Auteur.',
            'La date exacte et la version acceptée des Conditions sont enregistrées dans votre profil à titre de preuve vérifiable de consentement.',
          ],
          bullets: [
            'Les utilisateurs majeurs (18 ans et plus) s’engagent directement.',
            'Les mineurs de moins de 18 ans doivent disposer de l’autorisation préalable d’un parent ou tuteur légal.',
          ],
        },
        {
          id: 'limites-ia',
          heading: '2. Limites de l’IA et Clause de Non-Responsabilité',
          paragraphs: [
            'Le Tutor Kudu, Kudu Voice, le Learning Studio et le Course Builder s’appuient sur vos documents avec citations précises, mais toute IA générative peut occasionnellement commettre des erreurs.',
          ],
          bullets: [
            'Kudula ne délivre pas de notes académiques officielles ni de conseils médicaux, juridiques ou financiers.',
            'Vérifiez toujours les informations critiques dans vos sources originales et auprès de vos enseignants.',
          ],
        },
        {
          id: 'ethique',
          heading: '3. Intégrité Académique et Suspension',
          paragraphs: [
            'L’utilisation frauduleuse lors d’examens, le plagiat, les abus techniques ou la violation répétée des droits d’auteur peuvent entraîner la suspension ou la résiliation du compte.',
          ],
        },
      ],
    },
    privacy: {
      id: 'privacy',
      shortTitle: 'Confidentialité',
      title: 'Politique de Confidentialité et Protection des Données — Kudula Learning Studio',
      subtitle: 'Comment Kudula Learning Studio protège vos données (Loi n.º 22/11 APD Angola, RGPD et LGPD).',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_FR,
      jurisdictions: ['Loi n.º 22/11 (APD Angola)', 'RGPD (UE)', 'LGPD'],
      summaryCallout:
        'Vos documents privés vous appartiennent. Kudula ne vend JAMAIS vos données personnelles et n’utilise JAMAIS vos PDF ou notes privés pour entraîner des modèles d’IA publics.',
      sections: [
        {
          id: 'donnees',
          heading: '1. Données Collectées et Hébergement Sécurisé',
          paragraphs: [
            'Vos données de profil, index vectoriels et fichiers sont stockés de façon isolée sur Supabase (PostgreSQL + RLS + Storage privé) et traités via Google Cloud / Gemini sous confidentialité stricte, sans réutilisation pour l’entraînement public.',
          ],
        },
        {
          id: 'droits',
          heading: '2. Vos Droits (Portabilité et Droit à l’Effacement)',
          paragraphs: [
            'Depuis Paramètres → Confidentialité, vous pouvez exporter vos données au format JSON ou supprimer définitivement votre compte (base PostgreSQL + tous les fichiers Supabase Storage) après confirmation par mot de passe. Contact DPO : legal@nulongi.ao.',
          ],
        },
      ],
    },
    copyright: {
      id: 'copyright',
      shortTitle: 'Droits d’Auteur',
      title: 'Politique de Droits d’Auteur et Signalement — Kudula Learning Studio',
      subtitle: 'Responsabilité d’importation et procédure de retrait rapide.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_FR,
      jurisdictions: ['Loi n.º 15/14 (Angola)', 'DMCA', 'Safe Harbor'],
      summaryCallout:
        'Importez uniquement des supports d’étude personnels ou pour lesquels vous disposez d’une autorisation légitime.',
      sections: [
        {
          id: 'signalement',
          heading: '1. Canal de Signalement des Atteintes aux Droits d’Auteur',
          paragraphs: [
            'Tout titulaire de droits peut adresser une notification motivée à copyright@nulongi.ao (cc : legal@nulongi.ao) précisant son identité, l’œuvre protégée, la localisation présumée et une déclaration de bonne foi. Accusé de réception sous 48 heures ouvrées et retrait diligent.',
          ],
        },
      ],
    },
    cookies: {
      id: 'cookies',
      shortTitle: 'Cookies et KUI',
      title: 'Politique de Cookies et Télémétrie KUI — Kudula Learning Studio',
      subtitle: 'Cookie technique essentiel de session vs. personnalisation pédagogique optionnelle.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_FR,
      jurisdictions: ['Loi n.º 22/11 (Angola)', 'RGPD / ePrivacy'],
      summaryCallout:
        'Aucun cookie publicitaire tiers. Seul le cookie HttpOnly sécurisé kudula_session est nécessaire à votre connexion.',
      sections: [
        {
          id: 'cookies-detail',
          heading: '1. Cookie Essentiel et Consentement KUI',
          paragraphs: [
            'Le cookie kudula_session (HttpOnly, signé HMAC-SHA256) sécurise exclusivement votre authentification. La télémétrie pédagogique KUI reste entièrement contrôlable et effaçable dans vos Paramètres.',
          ],
        },
      ],
    },
    minors: {
      id: 'minors',
      shortTitle: 'Protection des Mineurs',
      title: 'Annexe de Protection des Mineurs — Kudula Learning Studio',
      subtitle: 'Autorisation parentale et Mode Sécurisé pour les apprenants de moins de 18 ans.',
      version: CURRENT_TERMS_VERSION,
      effectiveDate: EFFECTIVE_DATE_FR,
      jurisdictions: ['Loi n.º 22/11 (Angola)', 'RGPD Art. 8', 'COPPA'],
      summaryCallout:
        'Les apprenants de moins de 18 ans doivent disposer de l’autorisation d’un parent ou tuteur légal et bénéficient automatiquement du Mode Sécurisé Mineurs.',
      sections: [
        {
          id: 'garanties-mineurs',
          heading: '1. Autorisation Parentale et Mode Sécurisé',
          paragraphs: [
            'Les comptes mineurs activent automatiquement des garde-fous pédagogiques adaptés, un espace strictement privé sans publicité ciblée et le droit d’accès ou de suppression directe par le tuteur légal via Paramètres ou legal@nulongi.ao.',
          ],
        },
      ],
    },
  };
}

export function getLegalDocuments(locale: AppLocale): Record<LegalDocumentId, LegalDocumentContent> {
  if (locale === 'en-US') return buildEnglishDocuments();
  if (locale === 'fr-FR') return buildFrenchDocuments();
  if (locale === 'pt-PT') return buildPortugueseDocuments('pt-PT');
  return buildPortugueseDocuments('pt-AO');
}
