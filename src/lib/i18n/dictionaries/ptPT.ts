import { PT_AO_DICTIONARY, type TranslationDictionary } from './ptAO';

/**
 * European Portuguese (pt-PT) Translation Dictionary
 * Inherits canonical structure from pt-AO with European Portuguese tone & phrasing overrides.
 */
export const PT_PT_DICTIONARY: TranslationDictionary = {
  ...PT_AO_DICTIONARY,
  'shell.searchPlaceholder': 'Pesquisar documentos, conceitos ou apontamentos...',
  'shell.workspace': 'Espaço de Trabalho',
  'import.heroTitle': 'Traga o que quer aprender.',
  'import.heroSub':
    'Carregue documentos PDF, Texto (.txt), Excel (.xlsx/.xls/.csv) ou PowerPoint (.pptx). A Kudula valida o ficheiro, extrai o conteúdo e guarda na sua biblioteca pessoal.',
  'import.step1Title': 'Escolha o tipo de fonte',
  'import.step2Title': 'Carregue o ficheiro ou cole texto',
  'import.step4Title': 'Estude de todas as formas',
  'import.step4Sub': '(Destinos ligados à sua biblioteca)',
  'import.pasteCardDesc': 'Cole apontamentos, artigos ou excertos directamente para análise imediata.',
  'tutor.placeholder': 'Pergunte ao Tutor Kudu ou peça uma explicação...',
  'tutor.quickExplain': 'Explique de forma mais simples',
  'tutor.quickExample': 'Dê um exemplo prático',
  'tutor.quickQuiz': 'Faça-me uma pergunta socrática',
  'settings.languageAppliedDesc': 'Toda a plataforma e as respostas da IA usam agora {{language}}.',
};
