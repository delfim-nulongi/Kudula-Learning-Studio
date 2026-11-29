/**
 * Kudula Server AI — Locale & Native Voice Profile Directives
 * Synchronizes Tutor Kudu, F3 Intelligence generators, Kudu Voice, and Gemini TTS
 * with the user's selected platform language while strictly separating
 * Source Document Language from Selected Output Language.
 */
import type { AppLocale, ListenVoiceProfileId } from '../../../src/types/contracts.ts';

export interface TtsVoiceProfileSpec {
  id: ListenVoiceProfileId;
  name: string;
  gender: 'female' | 'male';
  accent: 'pt-AO' | 'pt-PT' | 'pt-BR';
  prebuiltVoice: 'Zephyr' | 'Kore' | 'Charon' | 'Puck' | 'Fenrir';
  /** Native-language prosody instruction passed to Gemini TTS */
  stylePromptPt: string;
  /** Optional native language prefix hint when user switches UI to EN/FR */
  localeTag: 'pt-PT' | 'pt-BR';
}

export const TTS_VOICE_PROFILES: Record<ListenVoiceProfileId, TtsVoiceProfileSpec> = {
  nadia_pt_ao: {
    id: 'nadia_pt_ao',
    name: 'Nádia',
    gender: 'female',
    accent: 'pt-AO',
    prebuiltVoice: 'Zephyr',
    localeTag: 'pt-PT',
    stylePromptPt:
      'Voz feminina nativa de língua portuguesa (variante angolana e europeia, pt-AO/pt-PT), muito suave, calorosa, natural e acolhedora. Pronuncia cada palavra em português fluente e autêntico, sem qualquer sotaque inglês ou americano, com ritmo calmo de tutora académica.',
  },
  ines_pt_pt: {
    id: 'ines_pt_pt',
    name: 'Inês',
    gender: 'female',
    accent: 'pt-PT',
    prebuiltVoice: 'Kore',
    localeTag: 'pt-PT',
    stylePromptPt:
      'Voz feminina nativa de português europeu (pt-PT), clara, serena, expressiva e didáctica. Articula vogais e consoantes em português nativo autêntico, sem sotaque estrangeiro, com pausas respiratórias naturais.',
  },
  sofia_pt_br: {
    id: 'sofia_pt_br',
    name: 'Sofia',
    gender: 'female',
    accent: 'pt-BR',
    prebuiltVoice: 'Zephyr',
    localeTag: 'pt-BR',
    stylePromptPt:
      'Voz feminina nativa de português do Brasil (pt-BR), suave, natural, envolvente e humana. Fala em português brasileiro fluido e contemporâneo, sem qualquer traço de sotaque inglês, com entoação leve e agradável para estudo.',
  },
  clara_pt_br: {
    id: 'clara_pt_br',
    name: 'Clara',
    gender: 'female',
    accent: 'pt-BR',
    prebuiltVoice: 'Kore',
    localeTag: 'pt-BR',
    stylePromptPt:
      'Voz feminina nativa de português do Brasil (pt-BR), calma, equilibrada e cristalina. Leitura pedagógica natural e suave, com pronúncia brasileira autêntica e dicção limpa.',
  },
  mateus_pt_ao: {
    id: 'mateus_pt_ao',
    name: 'Mateus',
    gender: 'male',
    accent: 'pt-AO',
    prebuiltVoice: 'Charon',
    localeTag: 'pt-PT',
    stylePromptPt:
      'Voz masculina nativa de língua portuguesa (variante angolana e europeia, pt-AO/pt-PT), serena, segura, natural e expositiva. Pronúncia portuguesa autêntica sem sotaque anglo-saxónico, ideal para narração académica.',
  },
  lucas_pt_br: {
    id: 'lucas_pt_br',
    name: 'Lucas',
    gender: 'male',
    accent: 'pt-BR',
    prebuiltVoice: 'Puck',
    localeTag: 'pt-BR',
    stylePromptPt:
      'Voz masculina nativa de português do Brasil (pt-BR), natural, fluida, acessível e didáctica. Fala em português brasileiro espontâneo sem sotaque inglês, com cadência confortável para audição prolongada.',
  },
};

export function normalizeAppLocale(raw?: string | null): AppLocale {
  if (!raw) return 'pt-AO';
  const trimmed = raw.trim();
  if (trimmed === 'pt-PT' || trimmed === 'en-US' || trimmed === 'fr-FR' || trimmed === 'pt-AO') {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('en')) return 'en-US';
  if (lower.startsWith('fr')) return 'fr-FR';
  if (lower.startsWith('pt-pt')) return 'pt-PT';
  if (lower.startsWith('pt')) return 'pt-AO';
  return 'pt-AO';
}

export function resolveRequestLocale(
  bodyLocale?: string | null,
  headerLocale?: string | null,
  userLocale?: string | null,
): AppLocale {
  const candidate = bodyLocale || headerLocale || userLocale;
  return normalizeAppLocale(candidate);
}

export function pickServerLocale<T>(
  localeRaw: string | null | undefined,
  map: { pt: T; ptPT?: T; en: T; fr: T },
): T {
  const locale = normalizeAppLocale(localeRaw);
  switch (locale) {
    case 'en-US':
      return map.en;
    case 'fr-FR':
      return map.fr;
    case 'pt-PT':
      return map.ptPT ?? map.pt;
    case 'pt-AO':
    default:
      return map.pt;
  }
}

export function buildLocaleAiDirective(localeRaw?: string | null): string {
  const locale = normalizeAppLocale(localeRaw);
  switch (locale) {
    case 'en-US':
      return [
        'STRICT OUTPUT LANGUAGE REQUIREMENT (HIGHEST PRIORITY):',
        '- You MUST write 100% of your output in clear, natural, academic English (en-US).',
        '- SEPARATION OF SOURCE VS. OUTPUT LANGUAGE: Even if the uploaded source documents, passages, or prompt schema labels are written in Portuguese, French, or another language, ALL generated text (titles, headings, summaries, explanations, Socratic questions, hints, feedback, comparison tables, graph node labels, practical cases, study modules, and JSON string values) MUST be in English.',
        '- Never slip into Portuguese or mix languages. You may preserve brief verbatim quotes or proper technical terms in quotation marks only when citing the original source.',
      ].join('\n');
    case 'fr-FR':
      return [
        'EXIGENCE STRICTE DE LANGUE DE SORTIE (PRIORITÉ ABSOLUE) :',
        '- Tu DOIS rédiger 100 % de ta réponse dans un français clair, naturel et académique (fr-FR).',
        '- SÉPARATION LANGUE SOURCE / LANGUE DE SORTIE : Même si les documents sources importés ou certains libellés du schéma sont en portugais, en anglais ou dans une autre langue, TOUT le texte généré (titres, résumés, explications, questions socratiques, indices, tableaux comparatifs, étiquettes de graphes, cas pratiques, modules d’étude et valeurs textuelles JSON) DOIT être rédigé en français.',
        '- Ne bascule jamais en portugais et ne mélange pas les langues. Tu peux conserver de courtes citations exactes entre guillemets uniquement pour citer la source originale.',
      ].join('\n');
    case 'pt-PT':
      return [
        'REQUISITO ESTRITO DE IDIOMA DE SAÍDA (PRIORIDADE MÁXIMA):',
        '- Deves escrever 100% da tua resposta em Português Europeu (pt-PT) claro, natural e académico.',
        '- SEPARAÇÃO ENTRE IDIOMA DA FONTE E IDIOMA DE SAÍDA: Mesmo que os documentos carregados estejam em inglês, francês ou outro idioma, todo o texto gerado (títulos, resumos, explicações, perguntas socráticas, pistas, tabelas comparativas, nós de grafos, casos práticos e valores textuais JSON) DEVE ser produzido em Português Europeu.',
        '- Mantém citações textuais curtas entre aspas apenas quando referenciares termos técnicos ou excertos originais.',
      ].join('\n');
    case 'pt-AO':
    default:
      return [
        'REQUISITO ESTRITO DE IDIOMA DE SAÍDA (PRIORIDADE MÁXIMA):',
        '- Deves escrever 100% da tua resposta em Português claro (variante angolana / lusófona, pt-AO/pt-PT), natural, preciso e acessível.',
        '- SEPARAÇÃO ENTRE IDIOMA DA FONTE E IDIOMA DE SAÍDA: Mesmo que os documentos carregados estejam em inglês, francês ou outro idioma, todo o texto gerado (títulos, resumos, explicações, perguntas socráticas, pistas, tabelas comparativas, nós de grafos, casos práticos e valores textuais JSON) DEVE ser produzido em Português.',
        '- Mantém citações textuais curtas entre aspas apenas quando referenciares termos técnicos ou excertos originais.',
      ].join('\n');
  }
}

/**
 * Short recency-bias reminder appended at the end of user prompts so structured JSON
 * and multi-document outputs strictly respect the user's selected output language.
 */
export function buildOutputLanguageFooter(localeRaw?: string | null): string {
  const locale = normalizeAppLocale(localeRaw);
  switch (locale) {
    case 'en-US':
      return 'FINAL LANGUAGE CHECK: Respond strictly in English (en-US). Every title, heading, bullet, label, question, and JSON string value MUST be in English, even if the source documents are in another language.';
    case 'fr-FR':
      return 'VÉRIFICATION FINALE DE LANGUE : Réponds strictement en français (fr-FR). Chaque titre, résumé, étiquette, question et valeur textuelle JSON DOIT être en français, même si les documents sources sont dans une autre langue.';
    case 'pt-PT':
      return 'VERIFICAÇÃO FINAL DE IDIOMA: Responde estritamente em Português Europeu (pt-PT), independentemente do idioma dos documentos fonte.';
    case 'pt-AO':
    default:
      return 'VERIFICAÇÃO FINAL DE IDIOMA: Responde estritamente em Português (pt-AO), independentemente do idioma dos documentos fonte.';
  }
}

export function resolveTtsStyleForLocale(
  profile: TtsVoiceProfileSpec,
  localeRaw?: string | null,
): string {
  const locale = normalizeAppLocale(localeRaw);
  if (locale === 'en-US') {
    return profile.gender === 'female'
      ? 'Warm, gentle, natural native English female academic tutor voice with clear articulation and relaxed pacing.'
      : 'Calm, clear, natural native English male academic narrator with steady, engaging pacing.';
  }
  if (locale === 'fr-FR') {
    return profile.gender === 'female'
      ? 'Voix féminine native française, douce, chaleureuse, naturelle et pédagogique, avec une prononciation française authentique et un rythme posé.'
      : 'Voix masculine native française, calme, claire et naturelle, avec une diction académique fluide.';
  }
  return profile.stylePromptPt;
}
