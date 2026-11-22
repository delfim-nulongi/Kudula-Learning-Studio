import type {
  AIHealthCheckResult,
  AIModelSpec,
  AIProviderDescriptor,
  AIProviderId,
} from '../../../src/types/contracts.ts';

export interface AIGenerationRequest {
  model: string;
  prompt: string;
  systemInstruction?: string;
  maxOutputTokens?: number;
}

export interface AIPdfExtractionRequest {
  model: string;
  pdfBuffer: Buffer;
  filename: string;
  maxOutputTokens?: number;
}

export interface AIGenerationResponse {
  provider: AIProviderId;
  model: string;
  text: string;
  latencyMs: number;
}

export interface AIEmbeddingResponse {
  provider: AIProviderId;
  model: string;
  dimensions: number;
  embeddings: number[][];
  latencyMs: number;
}

export interface AISpeechRequest {
  model: string;
  text: string;
  voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  style?: string;
}

export interface AISpeechResponse {
  provider: AIProviderId;
  model: string;
  mimeType: 'audio/wav';
  audioBase64: string;
  latencyMs: number;
}

export interface AIProviderInterface {
  readonly id: AIProviderId;
  readonly name: string;
  readonly capabilities: string[];
  readonly models: AIModelSpec[];
  isConfigured(): boolean;
  describe(isDefault: boolean): AIProviderDescriptor;
  healthCheck(modelId?: string): Promise<AIHealthCheckResult>;
  generateText(request: AIGenerationRequest): Promise<AIGenerationResponse>;
  extractPdfText?(request: AIPdfExtractionRequest): Promise<AIGenerationResponse>;
  embedTexts?(texts: string[], model?: string): Promise<AIEmbeddingResponse>;
  synthesizeSpeech?(request: AISpeechRequest): Promise<AISpeechResponse>;
}
