/**
 * Kudula Voice — Browser Real-Time Audio & WebSocket Client
 *
 * Handles:
 * - Microphone capture via Web Audio API with echo cancellation & noise suppression
 * - Exact linear resampling from browser native sample rate (e.g. 48 kHz) to 16 kHz 16-bit PCM LE
 * - Gapless 24 kHz 16-bit PCM LE playback using scheduled AudioBufferSourceNodes
 * - Instantaneous barge-in cancellation when user interrupts Kudu
 * - Real-time RMS amplitude levels (0..1) for organic voice visualization
 * - Clean resource disposal (MediaStream tracks, AudioContexts, WebSocket)
 */
import { getApiLocale } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import type {
  KuduVoiceTranscriptTurn,
  KuduVoiceVisualAid,
  StudioCitation,
} from '@/src/types/contracts';

const voiceMsg = (map: { pt: string; en: string; fr: string }) =>
  pickLocale(getApiLocale(), map);

const TARGET_INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

export interface KuduVoiceClientCallbacks {
  onReady: (info: { linkedDocumentsCount: number }) => void;
  onStatus: (state: 'connecting' | 'listening' | 'thinking' | 'speaking' | 'paused') => void;
  onInputTranscript: (fullText: string) => void;
  onOutputTranscript: (fullText: string) => void;
  onTurnCommitted: (turn: KuduVoiceTranscriptTurn) => void;
  onVisualAid: (aid: KuduVoiceVisualAid) => void;
  onCitation: (citation: StudioCitation) => void;
  onInterrupted: () => void;
  onAudioLevel: (levels: { mic: number; output: number }) => void;
  onError: (message: string, recoverable: boolean) => void;
  onClosed: (reason?: string) => void;
}

function resampleTo16kPcm16(input: Float32Array, sourceRate: number): Int16Array {
  if (sourceRate === TARGET_INPUT_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const clamped = Math.max(-1, Math.min(1, input[i]));
      out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    }
    return out;
  }

  const ratio = sourceRate / TARGET_INPUT_SAMPLE_RATE;
  const targetLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(targetLen);
  for (let i = 0; i < targetLen; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    const sample = s0 + (s1 - s0) * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
  return out;
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const SLICE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += SLICE) {
    const sub = bytes.subarray(i, Math.min(i + SLICE, bytes.length));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

function base64Pcm24kToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLen = binary.length;
  const sampleCount = Math.floor(byteLen / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const view = new DataView(new ArrayBuffer(byteLen));
  for (let i = 0; i < byteLen; i++) {
    view.setUint8(i, binary.charCodeAt(i));
  }
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    float32[i] = int16 / 32768;
  }
  return float32;
}

function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.min(1, Math.sqrt(sum / samples.length) * 3.2);
}

export class KuduVoiceRealtimeClient {
  private ws: WebSocket | null = null;
  private mediaStream: MediaStream | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;
  private activePlaybackNodes = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private paused = false;
  private closed = false;
  private isSpeaking = false;
  private lastMicLevel = 0;
  private lastOutputLevel = 0;
  private pingTimer: number | null = null;

  constructor(private readonly callbacks: KuduVoiceClientCallbacks) {}

  public async start(wsPath: string, ticket: string): Promise<void> {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        voiceMsg({
          pt: 'O seu navegador não disponibiliza captura de microfone neste ambiente. Pode continuar em modo texto.',
          en: 'Your browser does not support microphone capture in this environment. You can continue in text mode.',
          fr: 'Votre navigateur ne prend pas en charge la capture micro dans cet environnement. Vous pouvez continuer en mode texte.',
        }),
      );
    }

    this.callbacks.onStatus('connecting');

    // 1. Acquire microphone with hardware echo cancellation (essential for smooth barge-in)
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw new Error(
          voiceMsg({
            pt: 'Permissão de microfone recusada. Autorize o microfone nas definições do navegador ou continue por texto.',
            en: 'Microphone permission denied. Allow microphone access in your browser settings or continue via text.',
            fr: 'Autorisation du microphone refusée. Autorisez le micro dans les paramètres du navigateur ou continuez par texte.',
          }),
        );
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new Error(
          voiceMsg({
            pt: 'Nenhum microfone foi detectado neste dispositivo. Pode continuar a estudar por texto.',
            en: 'No microphone was detected on this device. You can continue studying via text.',
            fr: 'Aucun microphone n’a été détecté sur cet appareil. Vous pouvez continuer à étudier par texte.',
          }),
        );
      }
      throw new Error(
        voiceMsg({
          pt: 'Não foi possível aceder ao microfone neste momento. Pode continuar a conversar por texto.',
          en: 'Unable to access the microphone right now. You can continue chatting via text.',
          fr: 'Impossible d’accéder au microphone pour le moment. Vous pouvez continuer par texte.',
        }),
      );
    }

    // 2. Initialize separate input (16kHz preferred) and output (24kHz) AudioContexts
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.inputCtx = new AudioCtx({ sampleRate: TARGET_INPUT_SAMPLE_RATE });
    this.outputCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });

    if (this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume();
    }
    if (this.outputCtx.state === 'suspended') {
      await this.outputCtx.resume();
    }

    // 3. Connect authenticated WebSocket relay on same origin (wss on https, ws on http)
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}${wsPath}?ticket=${encodeURIComponent(ticket)}`;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      const connectTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(
            new Error(
              voiceMsg({
                pt: 'Tempo esgotado ao estabelecer ligação de voz em tempo real.',
                en: 'Timed out while establishing the real-time voice connection.',
                fr: 'Délai dépassé lors de l’établissement de la connexion vocale en temps réel.',
              }),
            ),
          );
          this.stop(false);
        }
      }, 15_000);

      ws.onopen = () => {
        this.startMicPipeline();
        this.pingTimer = window.setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20_000);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type || '');
        if (type === 'ready') {
          window.clearTimeout(connectTimeout);
          if (!settled) {
            settled = true;
            resolve();
          }
          this.callbacks.onReady({
            linkedDocumentsCount: Number(msg.linkedDocumentsCount ?? 0),
          });
          this.callbacks.onStatus('listening');
          return;
        }

        if (type === 'audio' && typeof msg.audio === 'string') {
          this.enqueueOutputAudio(msg.audio);
          return;
        }

        if (type === 'input_transcript' && typeof msg.fullText === 'string') {
          this.callbacks.onInputTranscript(msg.fullText);
          return;
        }

        if (type === 'output_transcript' && typeof msg.fullText === 'string') {
          this.callbacks.onOutputTranscript(msg.fullText);
          return;
        }

        if (type === 'turn_committed' && msg.turn) {
          this.callbacks.onTurnCommitted(msg.turn as KuduVoiceTranscriptTurn);
          return;
        }

        if (type === 'visual_aid' && msg.aid) {
          this.callbacks.onVisualAid(msg.aid as KuduVoiceVisualAid);
          return;
        }

        if (type === 'citation' && msg.citation) {
          this.callbacks.onCitation(msg.citation as StudioCitation);
          return;
        }

        if (type === 'interrupted') {
          this.clearPlaybackQueue();
          this.callbacks.onInterrupted();
          if (!this.paused) {
            this.callbacks.onStatus('listening');
          }
          return;
        }

        if (type === 'turn_complete') {
          if (!this.isSpeaking && !this.paused) {
            this.callbacks.onStatus('listening');
          }
          return;
        }

        if (type === 'status' && typeof msg.state === 'string') {
          const st = msg.state as 'connecting' | 'listening' | 'thinking' | 'speaking' | 'paused';
          this.callbacks.onStatus(st);
          return;
        }

        if (type === 'error') {
          window.clearTimeout(connectTimeout);
          const errMsg =
            typeof msg.message === 'string'
              ? msg.message
              : voiceMsg({
                  pt: 'Erro temporário na ligação Kudu Voice.',
                  en: 'Temporary error in Kudu Voice connection.',
                  fr: 'Erreur temporaire de connexion Kudu Voice.',
                });
          const recoverable = Boolean(msg.recoverable);
          if (!settled) {
            settled = true;
            reject(new Error(errMsg));
          } else {
            this.callbacks.onError(errMsg, recoverable);
          }
          return;
        }

        if (type === 'closed') {
          const reason = typeof msg.reason === 'string' ? msg.reason : undefined;
          this.cleanupResources();
          this.callbacks.onClosed(reason);
        }
      };

      ws.onerror = () => {
        window.clearTimeout(connectTimeout);
        const msg = voiceMsg({
          pt: 'A ligação em tempo real do Kudu Voice foi interrompida.',
          en: 'The real-time Kudu Voice connection was interrupted.',
          fr: 'La connexion en temps réel Kudu Voice a été interrompue.',
        });
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        } else if (!this.closed) {
          this.callbacks.onError(msg, false);
        }
      };

      ws.onclose = (ev) => {
        window.clearTimeout(connectTimeout);
        if (!settled) {
          settled = true;
          reject(
            new Error(
              ev.code === 4401
                ? voiceMsg({
                    pt: 'Sessão expirada ao iniciar o Kudu Voice. Tente novamente.',
                    en: 'Session expired while starting Kudu Voice. Please try again.',
                    fr: 'Session expirée au démarrage de Kudu Voice. Veuillez réessayer.',
                  })
                : voiceMsg({
                    pt: 'Ligação de voz encerrada antes de completar o arranque.',
                    en: 'Voice connection closed before startup completed.',
                    fr: 'Connexion vocale fermée avant la fin du démarrage.',
                  }),
            ),
          );
        }
        if (!this.closed) {
          this.cleanupResources();
          this.callbacks.onClosed(ev.reason || undefined);
        }
      };
    });
  }

  private startMicPipeline(): void {
    if (!this.inputCtx || !this.mediaStream) return;

    const source = this.inputCtx.createMediaStreamSource(this.mediaStream);
    // 4096 frames at 48kHz (~85ms) or 16kHz (~256ms): low-latency smooth streaming
    const bufferSize = this.inputCtx.sampleRate > 24000 ? 4096 : 2048;
    const processor = this.inputCtx.createScriptProcessor(bufferSize, 1, 1);

    // Connect through a zero-gain node so mic audio never echoes into speakers
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);

    processor.onaudioprocess = (event) => {
      if (this.closed) return;
      if (this.muted || this.paused) {
        if (this.lastMicLevel > 0.01) {
          this.lastMicLevel = 0;
          this.callbacks.onAudioLevel({ mic: 0, output: this.lastOutputLevel });
        }
        return;
      }

      const channelData = event.inputBuffer.getChannelData(0);
      const rms = computeRms(channelData);
      this.lastMicLevel = rms;
      this.callbacks.onAudioLevel({ mic: rms, output: this.lastOutputLevel });

      if (this.ws?.readyState === WebSocket.OPEN) {
        const pcm16 = resampleTo16kPcm16(channelData, this.inputCtx?.sampleRate ?? TARGET_INPUT_SAMPLE_RATE);
        const base64 = int16ToBase64(pcm16);
        this.ws.send(JSON.stringify({ type: 'audio', audio: base64 }));
      }
    };

    this.inputSource = source;
    this.processorNode = processor;
    this.silentGainNode = silentGain;
  }

  private enqueueOutputAudio(base64Pcm24k: string): void {
    if (!this.outputCtx || this.closed || this.paused) return;

    const samples = base64Pcm24kToFloat32(base64Pcm24k);
    if (samples.length === 0) return;

    const rms = computeRms(samples);
    this.lastOutputLevel = rms;
    this.callbacks.onAudioLevel({ mic: this.lastMicLevel, output: rms });

    const audioBuffer = this.outputCtx.createBuffer(1, samples.length, OUTPUT_SAMPLE_RATE);
    audioBuffer.copyToChannel(samples, 0);

    const source = this.outputCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.outputCtx.destination);

    const now = this.outputCtx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.03;
    }

    const startAt = this.nextStartTime;
    this.nextStartTime += audioBuffer.duration;

    if (!this.isSpeaking) {
      this.isSpeaking = true;
      this.callbacks.onStatus('speaking');
    }

    this.activePlaybackNodes.add(source);
    source.onended = () => {
      this.activePlaybackNodes.delete(source);
      if (this.activePlaybackNodes.size === 0) {
        this.isSpeaking = false;
        this.lastOutputLevel = 0;
        this.callbacks.onAudioLevel({ mic: this.lastMicLevel, output: 0 });
        if (!this.closed && !this.paused) {
          this.callbacks.onStatus('listening');
        }
      }
    };

    source.start(startAt);
  }

  public clearPlaybackQueue(): void {
    for (const node of this.activePlaybackNodes) {
      try {
        node.onended = null;
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activePlaybackNodes.clear();
    this.isSpeaking = false;
    this.lastOutputLevel = 0;
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    }
    this.callbacks.onAudioLevel({ mic: this.lastMicLevel, output: 0 });
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.lastMicLevel = 0;
      this.callbacks.onAudioLevel({ mic: 0, output: this.lastOutputLevel });
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clearPlaybackQueue();
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'pause' }));
      }
      this.callbacks.onStatus('paused');
    } else {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'resume' }));
      }
      this.callbacks.onStatus('listening');
    }
  }

  public sendTextHint(text: string): void {
    if (this.closed || !text.trim()) return;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'text_hint', text: text.trim() }));
      this.callbacks.onStatus('thinking');
    }
  }

  public stop(notifyServer = true): void {
    if (this.closed) return;
    this.closed = true;
    if (notifyServer && this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'end' }));
      } catch {
        // Ignore send errors during shutdown
      }
    }
    this.cleanupResources();
  }

  private cleanupResources(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }

    this.clearPlaybackQueue();

    if (this.processorNode) {
      try {
        this.processorNode.onaudioprocess = null;
        this.processorNode.disconnect();
      } catch {
        // Ignore
      }
      this.processorNode = null;
    }
    if (this.inputSource) {
      try {
        this.inputSource.disconnect();
      } catch {
        // Ignore
      }
      this.inputSource = null;
    }
    if (this.silentGainNode) {
      try {
        this.silentGainNode.disconnect();
      } catch {
        // Ignore
      }
      this.silentGainNode = null;
    }

    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }

    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => undefined);
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => undefined);
      this.outputCtx = null;
    }

    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close(1000, 'Client stopped');
        }
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
