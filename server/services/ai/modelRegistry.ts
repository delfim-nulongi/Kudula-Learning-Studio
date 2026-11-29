import type {
  AIHealthCheckResult,
  AIModelSpec,
  AIProviderDescriptor,
  AIProviderId,
  AITaskClass,
} from '../../../src/types/contracts.ts';
import { ApiProblemError } from '../../middleware/errorHandler.ts';
import { anthropicProviderStub, openAIProviderStub } from './providers/futureProviders.ts';
import { GeminiProviderAdapter } from './providers/geminiProvider.ts';
import type { AIProviderInterface } from './types.ts';

class AIModelRegistryAndRouter {
  private readonly providers = new Map<AIProviderId, AIProviderInterface>();
  private readonly defaultProviderId: AIProviderId = 'gemini';

  constructor() {
    const gemini = new GeminiProviderAdapter();
    this.providers.set(gemini.id, gemini);
    this.providers.set(openAIProviderStub.id, openAIProviderStub);
    this.providers.set(anthropicProviderStub.id, anthropicProviderStub);
  }

  public isPrimaryConfigured(): boolean {
    const primary = this.providers.get(this.defaultProviderId);
    return primary ? primary.isConfigured() : false;
  }

  public listProviders(): AIProviderDescriptor[] {
    return Array.from(this.providers.values()).map((provider) =>
      provider.describe(provider.id === this.defaultProviderId),
    );
  }

  public getRoutingTable(): Record<AITaskClass, { provider: AIProviderId; model: string }> {
    return {
      tutor_reasoning: { provider: 'gemini', model: 'gemini-4-hydrogen' },
      document_synthesis: { provider: 'gemini', model: 'gemini-4-hydrogen' },
      structured_extraction: { provider: 'gemini', model: 'gemini-4-hydrogen' },
      fast_classification: { provider: 'gemini', model: 'gemini-3.1-flash-lite' },
    };
  }

  public getAllModels(): AIModelSpec[] {
    const models: AIModelSpec[] = [];
    for (const provider of this.providers.values()) {
      models.push(...provider.models);
    }
    return models;
  }

  public async generateText(params: {
    taskClass: AITaskClass;
    prompt: string;
    systemInstruction?: string;
    maxOutputTokens?: number;
    responseMimeType?: 'application/json' | 'text/plain';
    timeoutMs?: number;
    providerOverride?: AIProviderId;
    modelOverride?: string;
  }) {
    const route = this.getRoutingTable()[params.taskClass];
    const providerId = params.providerOverride ?? route.provider;
    const model = params.modelOverride ?? route.model;
    const provider = this.providers.get(providerId);

    if (!provider) {
      throw new ApiProblemError({
        status: 404,
        code: 'AI_PROVIDER_NOT_FOUND',
        title: 'Provedor de IA não encontrado',
        detail: `O provedor "${providerId}" não está registado na camada de orquestração.`,
      });
    }

    return provider.generateText({
      model,
      prompt: params.prompt,
      systemInstruction: params.systemInstruction,
      maxOutputTokens: params.maxOutputTokens,
      responseMimeType: params.responseMimeType,
      timeoutMs: params.timeoutMs,
    });
  }

  public async generateTextStream(params: {
    taskClass: AITaskClass;
    prompt: string;
    systemInstruction?: string;
    maxOutputTokens?: number;
    providerOverride?: AIProviderId;
    modelOverride?: string;
    onDelta: (chunkText: string) => void;
    onModelFallback?: (fromModel: string, toModel: string, reason: string) => void;
    signal?: AbortSignal;
  }) {
    const route = this.getRoutingTable()[params.taskClass];
    const providerId = params.providerOverride ?? route.provider;
    const model = params.modelOverride ?? route.model;
    const provider = this.providers.get(providerId);

    if (!provider) {
      throw new ApiProblemError({
        status: 404,
        code: 'AI_PROVIDER_NOT_FOUND',
        title: 'Provedor de IA não encontrado',
        detail: `O provedor "${providerId}" não está registado na camada de orquestração.`,
      });
    }

    if (provider.generateTextStream) {
      return provider.generateTextStream({
        model,
        prompt: params.prompt,
        systemInstruction: params.systemInstruction,
        maxOutputTokens: params.maxOutputTokens,
        onDelta: params.onDelta,
        onModelFallback: params.onModelFallback,
        signal: params.signal,
      });
    }

    const res = await provider.generateText({
      model,
      prompt: params.prompt,
      systemInstruction: params.systemInstruction,
      maxOutputTokens: params.maxOutputTokens,
    });
    if (res.text) params.onDelta(res.text);
    return res;
  }

  public async extractPdfTextMultimodal(params: {
    pdfBuffer: Buffer;
    filename: string;
    maxOutputTokens?: number;
    pageStart?: number;
    pageEnd?: number;
    totalPages?: number;
    timeoutMs?: number;
  }) {
    const route = this.getRoutingTable().structured_extraction;
    const provider = this.providers.get(route.provider);
    if (!provider || !provider.isConfigured() || !provider.extractPdfText) {
      throw new ApiProblemError({
        status: 503,
        code: 'AI_OCR_UNAVAILABLE',
        title: 'Leitura multimodal de PDF indisponível',
        detail:
          'O adaptador multimodal de leitura de slides/imagens não está configurado no servidor.',
      });
    }

    return provider.extractPdfText({
      model: route.model,
      pdfBuffer: params.pdfBuffer,
      filename: params.filename,
      maxOutputTokens: params.maxOutputTokens ?? 8192,
      pageStart: params.pageStart,
      pageEnd: params.pageEnd,
      totalPages: params.totalPages,
      timeoutMs: params.timeoutMs,
    });
  }

  public async extractImagesTextMultimodal(params: {
    images: Array<{ mimeType: string; data: Buffer; label?: string }>;
    filename: string;
    maxOutputTokens?: number;
    timeoutMs?: number;
  }) {
    const route = this.getRoutingTable().structured_extraction;
    const provider = this.providers.get(route.provider);
    if (!provider || !provider.isConfigured() || !provider.extractImagesText) {
      throw new ApiProblemError({
        status: 503,
        code: 'AI_OCR_UNAVAILABLE',
        title: 'Leitura multimodal de imagens indisponível',
        detail:
          'O adaptador multimodal de leitura de imagens não está configurado no servidor.',
      });
    }

    return provider.extractImagesText({
      model: route.model,
      images: params.images,
      filename: params.filename,
      maxOutputTokens: params.maxOutputTokens ?? 8192,
      timeoutMs: params.timeoutMs,
    });
  }

  public async embedTexts(texts: string[], model = 'gemini-embedding-2') {
    const provider = this.providers.get(this.defaultProviderId);
    if (!provider || !provider.isConfigured() || !provider.embedTexts) {
      throw new ApiProblemError({
        status: 503,
        code: 'AI_EMBEDDINGS_UNAVAILABLE',
        title: 'Motor de embeddings indisponível',
        detail: 'O adaptador de embeddings semânticos não está configurado no servidor.',
      });
    }
    return provider.embedTexts(texts, model);
  }

  public async synthesizeSpeech(params: {
    text: string;
    voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    style?: string;
    model?: string;
  }) {
    const provider = this.providers.get(this.defaultProviderId);
    if (!provider || !provider.isConfigured() || !provider.synthesizeSpeech) {
      throw new ApiProblemError({
        status: 503,
        code: 'AI_TTS_UNAVAILABLE',
        title: 'Motor de voz Gemini TTS indisponível',
        detail: 'O adaptador de síntese de voz não está configurado no servidor.',
      });
    }
    return provider.synthesizeSpeech({
      model: params.model ?? 'gemini-3.8-flash-lite-tts',
      text: params.text,
      voiceName: params.voiceName,
      style: params.style,
    });
  }

  public async runHealthCheck(
    providerId: AIProviderId = 'gemini',
    modelId?: string,
  ): Promise<AIHealthCheckResult> {
    const provider = this.providers.get(providerId);
    if (!provider) {
      throw new ApiProblemError({
        status: 404,
        code: 'AI_PROVIDER_NOT_FOUND',
        title: 'Provedor de IA não encontrado',
        detail: `O provedor "${providerId}" não está registado na camada de orquestração.`,
      });
    }
    return provider.healthCheck(modelId);
  }
}

export const aiOrchestrator = new AIModelRegistryAndRouter();
