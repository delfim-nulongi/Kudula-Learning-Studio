/**
 * Kudula Voice — Gemini Live API Adapter (gemini-3.8-live)
 *
 * Strictly server-side: GEMINI_API_KEY never leaves the Node backend.
 * Bridges 16 kHz PCM input audio and 24 kHz PCM output audio, live transcripts,
 * barge-in interruptions, and real-time Smart Library / Visual Aid tool calls.
 */
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import type {
  RealtimeVoiceAdapter,
  RealtimeVoiceBridge,
  RealtimeVoiceConnectOptions,
} from './types.ts';

const GEMINI_LIVE_MODEL = 'gemini-3.8-live';

function buildLiveTools(enableDocumentTools: boolean): Array<{ functionDeclarations: FunctionDeclaration[] }> {
  const displayVisualAidDecl: FunctionDeclaration = {
    name: 'display_visual_aid',
    description:
      'Mostra no ecrã do utilizador um cartão visual organizado com um conceito-chave, uma fórmula matemática/técnica ou um exemplo prático enquanto explicas por voz. Usa sempre que uma fórmula, comparação ou exemplo estruturado ajudar a compreensão visual.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: {
          type: Type.STRING,
          description: 'Tipo de apoio visual: "concept", "formula" ou "example".',
        },
        title: {
          type: Type.STRING,
          description: 'Título curto e claro do cartão visual (máx. 80 caracteres).',
        },
        subtitle: {
          type: Type.STRING,
          description: 'Subtítulo opcional de enquadramento (ex. disciplina, tema ou secção).',
        },
        body: {
          type: Type.STRING,
          description: 'Conteúdo limpo, claro e estruturado a mostrar no ecrã (fórmula, passos ou exemplo).',
        },
      },
      required: ['kind', 'title', 'body'],
    },
  };

  if (!enableDocumentTools) {
    return [{ functionDeclarations: [displayVisualAidDecl] }];
  }

  const searchLinkedDocumentsDecl: FunctionDeclaration = {
    name: 'search_linked_documents',
    description:
      'Pesquisa passagens verificadas nos documentos da Smart Library vinculados ao workspace actual do utilizador. Usa SEMPRE antes de responder a perguntas sobre os documentos, capítulos, páginas, dados ou citações específicas.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Termos-chave, conceito ou pergunta para procurar nos documentos ligados.',
        },
      },
      required: ['query'],
    },
  };

  return [{ functionDeclarations: [searchLinkedDocumentsDecl, displayVisualAidDecl] }];
}

export class GeminiLiveVoiceAdapter implements RealtimeVoiceAdapter {
  public readonly providerId = 'gemini' as const;
  public readonly modelId = GEMINI_LIVE_MODEL;

  private getApiKey(): string {
    return (process.env.GEMINI_API_KEY ?? '').trim();
  }

  public isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  public async connect(options: RealtimeVoiceConnectOptions): Promise<RealtimeVoiceBridge> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY não configurada no servidor.');
    }

    const ai = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    let closed = false;
    const tools = buildLiveTools(options.enableDocumentTools);

    const session = await ai.live.connect({
      model: GEMINI_LIVE_MODEL,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: options.voiceName,
            },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: options.systemInstruction,
        tools,
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          if (closed) return;

          const content = message.serverContent;
          if (content?.interrupted) {
            options.callbacks.onInterrupted();
          }

          if (content?.inputTranscription?.text) {
            options.callbacks.onInputTranscript(content.inputTranscription.text);
          }

          if (content?.outputTranscription?.text) {
            options.callbacks.onOutputTranscript(content.outputTranscription.text);
          }

          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              options.callbacks.onAudioChunk(part.inlineData.data);
            }
          }

          if (content?.turnComplete) {
            options.callbacks.onTurnComplete();
          }

          const functionCalls = message.toolCall?.functionCalls ?? [];
          if (functionCalls.length > 0) {
            void (async () => {
              try {
                const functionResponses = await Promise.all(
                  functionCalls.map(async (call) => {
                    const args = (call.args ?? {}) as Record<string, unknown>;
                    if (call.name === 'search_linked_documents') {
                      const query = typeof args.query === 'string' ? args.query : '';
                      const result = await options.toolsContext.searchLinkedDocuments(query);
                      for (const cit of result.citations) {
                        options.callbacks.onCitation(cit);
                      }
                      for (const aid of result.visualAids) {
                        options.callbacks.onVisualAid(aid);
                      }
                      return {
                        id: call.id,
                        name: call.name,
                        response: {
                          found: result.found,
                          passages: result.summary,
                        },
                      };
                    }

                    if (call.name === 'display_visual_aid') {
                      const rawKind = typeof args.kind === 'string' ? args.kind : 'concept';
                      const kind: 'concept' | 'formula' | 'example' =
                        rawKind === 'formula' || rawKind === 'example' ? rawKind : 'concept';
                      const title =
                        typeof args.title === 'string' && args.title.trim()
                          ? args.title.trim().slice(0, 120)
                          : 'Apoio Visual';
                      const body =
                        typeof args.body === 'string' && args.body.trim()
                          ? args.body.trim().slice(0, 1600)
                          : '';
                      const subtitle =
                        typeof args.subtitle === 'string' && args.subtitle.trim()
                          ? args.subtitle.trim().slice(0, 120)
                          : undefined;

                      if (body) {
                        const aid = options.toolsContext.projectVisualAid({
                          kind,
                          title,
                          body,
                          subtitle,
                        });
                        options.callbacks.onVisualAid(aid);
                      }

                      return {
                        id: call.id,
                        name: call.name,
                        response: {
                          displayed: true,
                          title,
                        },
                      };
                    }

                    return {
                      id: call.id,
                      name: call.name,
                      response: { error: `Ferramenta desconhecida: ${call.name}` },
                    };
                  }),
                );

                if (!closed) {
                  session.sendToolResponse({ functionResponses });
                }
              } catch (err) {
                console.warn('[Kudu Voice] Falha ao enviar resposta de ferramenta Live:', err);
              }
            })();
          }
        },
        onerror: (errEvent) => {
          if (closed) return;
          const msg =
            errEvent instanceof Error
              ? errEvent.message
              : typeof errEvent === 'object' && errEvent && 'message' in errEvent
                ? String((errEvent as { message?: unknown }).message)
                : 'Erro na ligação de áudio em tempo real.';
          options.callbacks.onError(msg, true);
        },
        onclose: (closeEvent) => {
          if (closed) return;
          closed = true;
          const reason =
            closeEvent && typeof closeEvent === 'object' && 'reason' in closeEvent
              ? String((closeEvent as { reason?: unknown }).reason || '')
              : undefined;
          options.callbacks.onClose(reason || undefined);
        },
      },
    });

    return {
      sendPcm16kAudio: (base64Pcm16k: string) => {
        if (closed || !base64Pcm16k) return;
        try {
          session.sendRealtimeInput({
            audio: {
              data: base64Pcm16k,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch (err) {
          console.warn('[Kudu Voice] Erro ao enviar bloco PCM 16kHz:', err);
        }
      },
      sendTextHint: (text: string) => {
        if (closed || !text.trim()) return;
        try {
          session.sendRealtimeInput({
            text: text.trim().slice(0, 1000),
          });
        } catch (err) {
          console.warn('[Kudu Voice] Erro ao enviar contexto textual Live:', err);
        }
      },
      close: () => {
        if (closed) return;
        closed = true;
        try {
          session.close();
        } catch {
          // Ignore close races
        }
      },
    };
  }
}

export const defaultVoiceAdapter: RealtimeVoiceAdapter = new GeminiLiveVoiceAdapter();
