import type {
  AIHealthCheckResult,
  AIModelSpec,
  AIProviderDescriptor,
  AIProviderId,
} from '../../../../src/types/contracts.ts';
import { ApiProblemError } from '../../../middleware/errorHandler.ts';
import type {
  AIGenerationRequest,
  AIGenerationResponse,
  AIProviderInterface,
} from '../types.ts';

class PlannedProviderStub implements AIProviderInterface {
  public readonly id: AIProviderId;
  public readonly name: string;
  public readonly capabilities: string[];
  public readonly models: AIModelSpec[];
  private readonly envVarName: string;

  constructor(params: {
    id: AIProviderId;
    name: string;
    envVarName: string;
    capabilities: string[];
    models: AIModelSpec[];
  }) {
    this.id = params.id;
    this.name = params.name;
    this.envVarName = params.envVarName;
    this.capabilities = params.capabilities;
    this.models = params.models;
  }

  public isConfigured(): boolean {
    const val = process.env[this.envVarName]?.trim();
    return Boolean(val);
  }

  public describe(isDefault: boolean): AIProviderDescriptor {
    return {
      id: this.id,
      name: this.name,
      status: 'planned',
      isDefault,
      capabilities: this.capabilities,
      models: this.models,
    };
  }

  public async healthCheck(modelId?: string): Promise<AIHealthCheckResult> {
    return {
      provider: this.id,
      model: modelId ?? this.models[0]?.id ?? 'unassigned',
      reachable: false,
      configured: this.isConfigured(),
      latencyMs: null,
      checkedAt: new Date().toISOString(),
      summary: `Adaptador ${this.name} registado na arquitectura multi-provider (F0), preparado para activação em fases futuras.`,
    };
  }

  public async generateText(_request: AIGenerationRequest): Promise<AIGenerationResponse> {
    throw new ApiProblemError({
      status: 501,
      code: 'AI_PROVIDER_PLANNED',
      title: 'Provedor reservado para fase futura',
      detail: `O provedor ${this.name} encontra-se declarado no registo multi-modelo da F0 e será activado após a fase de fundação.`,
    });
  }
}

export const openAIProviderStub = new PlannedProviderStub({
  id: 'openai',
  name: 'OpenAI (Adaptador Multi-Provider)',
  envVarName: 'OPENAI_API_KEY',
  capabilities: ['Fallback de raciocínio', 'Extracção estruturada', 'Embeddings futuros'],
  models: [
    {
      id: 'openai-reasoning-slot',
      provider: 'openai',
      displayName: 'Slot de Raciocínio (Fases Futuras)',
      taskClasses: ['tutor_reasoning', 'structured_extraction'],
      contextWindowLabel: 'Configurável na activação',
      defaultForTasks: [],
      activeInFoundation: false,
    },
  ],
});

export const anthropicProviderStub = new PlannedProviderStub({
  id: 'anthropic',
  name: 'Anthropic (Adaptador Multi-Provider)',
  envVarName: 'ANTHROPIC_API_KEY',
  capabilities: ['Síntese académica longa', 'Revisão pedagógica', 'Fallback de escrita'],
  models: [
    {
      id: 'anthropic-synthesis-slot',
      provider: 'anthropic',
      displayName: 'Slot de Síntese Longa (Fases Futuras)',
      taskClasses: ['document_synthesis', 'tutor_reasoning'],
      contextWindowLabel: 'Configurável na activação',
      defaultForTasks: [],
      activeInFoundation: false,
    },
  ],
});
