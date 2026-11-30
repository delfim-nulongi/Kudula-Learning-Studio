/**
 * Kudula Voice — Authenticated WebSocket Relay Server
 *
 * Mounts on Express HTTP server (port 3000) strictly on `/api/v1/voice/live`.
 * Validates single-use short-lived tickets issued by authenticated REST endpoints,
 * opens a server-side Gemini Live API session via RealtimeVoiceAdapter,
 * and relays audio, live transcription, barge-in events, citations, and visual aids.
 */
import crypto from 'node:crypto';
import type http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  KuduVoiceTranscriptTurn,
  KuduVoiceVisualAid,
  StudioCitation,
} from '../../../src/types/contracts.ts';
import { defaultVoiceAdapter } from './geminiLiveAdapter.ts';
import {
  buildKuduVoiceSessionContext,
  consumeVoiceTicket,
  updateActiveVoiceSessionProgress,
  type VoiceTicketPayload,
} from './kuduVoiceService.ts';
import { recordLearningVoiceTelemetry } from './learningVoiceOrchestrator.ts';
import type { RealtimeVoiceBridge } from './types.ts';

const VOICE_WS_PATH = '/api/v1/voice/live';
const MAX_WS_PAYLOAD_BYTES = 256 * 1024; // 256 KB per audio chunk frame

interface ClientMessage {
  type: 'audio' | 'text_hint' | 'pause' | 'resume' | 'end' | 'ping';
  audio?: string;
  text?: string;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachKuduVoiceWebSocketServer(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  httpServer.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url ?? '';
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl, 'http://localhost');
    } catch {
      return;
    }

    if (parsedUrl.pathname !== VOICE_WS_PATH) {
      // Leave other upgrade paths untouched
      return;
    }

    const originHeader = req.headers.origin;
    if (originHeader) {
      try {
        const originUrl = new URL(originHeader);
        const reqHost = (
          (Array.isArray(req.headers['x-forwarded-host'])
            ? req.headers['x-forwarded-host'][0]
            : req.headers['x-forwarded-host']) ||
          req.headers.host ||
          ''
        )
          .split(',')[0]
          .trim()
          .toLowerCase();
        const allowedEnvOrigins = [
          process.env.APP_URL,
          ...(process.env.ALLOWED_ORIGINS?.split(',') ?? []),
        ]
          .map((o) => {
            try {
              return o ? new URL(o.trim()).origin.toLowerCase() : null;
            } catch {
              return null;
            }
          })
          .filter(Boolean);
        const originMatchesHost = reqHost && originUrl.host.toLowerCase() === reqHost;
        const originInAllowlist = allowedEnvOrigins.includes(originUrl.origin.toLowerCase());
        const isDevLocalOrigin =
          process.env.NODE_ENV !== 'production' &&
          (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1');
        if (!originMatchesHost && !originInAllowlist && !isDevLocalOrigin) {
          socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
          socket.destroy();
          return;
        }
      } catch {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    const ticket = parsedUrl.searchParams.get('ticket') ?? '';
    const payload = ticket ? consumeVoiceTicket(ticket) : null;
    if (!payload) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, payload);
    });
  });

  wss.on('connection', async (clientWs: WebSocket, _req: http.IncomingMessage, payload: VoiceTicketPayload) => {
    const startedMs = Date.now();
    let paused = false;
    let bridge: RealtimeVoiceBridge | null = null;
    let isAlive = true;

    let currentInputTurnBuffer = '';
    let currentOutputTurnBuffer = '';
    let currentTurnCitations: StudioCitation[] = [];

    const transcript: KuduVoiceTranscriptTurn[] = [];
    const visualAids: KuduVoiceVisualAid[] = [];
    const citations: StudioCitation[] = [];

    const flushPendingTurns = () => {
      const nowIso = new Date().toISOString();
      if (currentInputTurnBuffer.trim()) {
        const userTurn: KuduVoiceTranscriptTurn = {
          id: `trn_u_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`,
          role: 'user',
          text: currentInputTurnBuffer.trim(),
          timestamp: nowIso,
        };
        transcript.push(userTurn);
        currentInputTurnBuffer = '';
        sendJson(clientWs, { type: 'turn_committed', turn: userTurn });
        if (payload.mode === 'oral_assessment' && payload.learningVoice) {
          const ctx = payload.learningVoice.context;
          recordLearningVoiceTelemetry({
            userId: payload.ownerId,
            eventType: 'learning_voice_student_response',
            courseId: ctx.courseId,
            moduleId: ctx.moduleId,
            lessonId: ctx.lessonId,
            exerciseId: ctx.exerciseId,
            result: `${payload.learningVoice.activityType}:turn_${transcript.filter((t) => t.role === 'user').length}`,
          });
        }
      }
      if (currentOutputTurnBuffer.trim()) {
        const tutorTurn: KuduVoiceTranscriptTurn = {
          id: `trn_t_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`,
          role: 'tutor',
          text: currentOutputTurnBuffer.trim(),
          timestamp: nowIso,
          citations: currentTurnCitations.length > 0 ? [...currentTurnCitations] : undefined,
        };
        transcript.push(tutorTurn);
        currentOutputTurnBuffer = '';
        currentTurnCitations = [];
        sendJson(clientWs, { type: 'turn_committed', turn: tutorTurn });
      }
    };

    const persistProgress = (status?: 'active' | 'completed' | 'error') => {
      const durationSeconds = Math.max(0, Math.round((Date.now() - startedMs) / 1000));
      updateActiveVoiceSessionProgress(payload.voiceSessionId, {
        durationSeconds,
        transcript,
        visualAids,
        citations,
        status,
      });
    };

    // Heartbeat to detect stale sockets cleanly
    const heartbeatTimer = setInterval(() => {
      if (!isAlive) {
        clientWs.terminate();
        return;
      }
      isAlive = false;
      try {
        clientWs.ping();
      } catch {
        // Ignore ping errors
      }
    }, 25_000);

    clientWs.on('pong', () => {
      isAlive = true;
    });

    const cleanup = (status: 'completed' | 'error' = 'completed') => {
      clearInterval(heartbeatTimer);
      flushPendingTurns();
      persistProgress(status);
      if (bridge) {
        bridge.close();
        bridge = null;
      }
    };

    if (!defaultVoiceAdapter.isConfigured()) {
      sendJson(clientWs, {
        type: 'error',
        code: 'VOICE_PROVIDER_UNCONFIGURED',
        message:
          'O serviço de voz em tempo real não está configurado no servidor. Pode continuar a estudar por texto.',
        recoverable: false,
      });
      clientWs.close(4503, 'Provider unconfigured');
      cleanup('error');
      return;
    }

    try {
      const ctx = buildKuduVoiceSessionContext(payload);

      sendJson(clientWs, {
        type: 'status',
        state: 'connecting',
        voiceSessionId: payload.voiceSessionId,
        mode: payload.mode,
        linkedDocumentsCount: ctx.linkedDocuments.length,
      });

      bridge = await defaultVoiceAdapter.connect({
        voiceName: payload.voiceName,
        locale: payload.locale,
        systemInstruction: ctx.systemInstruction,
        enableDocumentTools:
          (payload.mode === 'document_study' || payload.mode === 'oral_assessment') &&
          ctx.linkedDocuments.length > 0,
        toolsContext: ctx.toolsContext,
        callbacks: {
          onAudioChunk: (base64Pcm24k) => {
            sendJson(clientWs, { type: 'audio', audio: base64Pcm24k });
          },
          onInputTranscript: (delta) => {
            if (!delta) return;
            // If Tutor was still finishing an output buffer, flush it first
            if (currentOutputTurnBuffer.trim()) {
              const tutorTurn: KuduVoiceTranscriptTurn = {
                id: `trn_t_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`,
                role: 'tutor',
                text: currentOutputTurnBuffer.trim(),
                timestamp: new Date().toISOString(),
                citations: currentTurnCitations.length > 0 ? [...currentTurnCitations] : undefined,
              };
              transcript.push(tutorTurn);
              currentOutputTurnBuffer = '';
              currentTurnCitations = [];
              sendJson(clientWs, { type: 'turn_committed', turn: tutorTurn });
            }
            currentInputTurnBuffer += delta;
            sendJson(clientWs, {
              type: 'input_transcript',
              delta,
              fullText: currentInputTurnBuffer.trim(),
            });
          },
          onOutputTranscript: (delta) => {
            if (!delta) return;
            if (currentInputTurnBuffer.trim()) {
              const userTurn: KuduVoiceTranscriptTurn = {
                id: `trn_u_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`,
                role: 'user',
                text: currentInputTurnBuffer.trim(),
                timestamp: new Date().toISOString(),
              };
              transcript.push(userTurn);
              currentInputTurnBuffer = '';
              sendJson(clientWs, { type: 'turn_committed', turn: userTurn });
              if (payload.mode === 'oral_assessment' && payload.learningVoice) {
                const ctx = payload.learningVoice.context;
                recordLearningVoiceTelemetry({
                  userId: payload.ownerId,
                  eventType: 'learning_voice_student_response',
                  courseId: ctx.courseId,
                  moduleId: ctx.moduleId,
                  lessonId: ctx.lessonId,
                  exerciseId: ctx.exerciseId,
                  result: `${payload.learningVoice.activityType}:turn_${transcript.filter((t) => t.role === 'user').length}`,
                });
              }
            }
            currentOutputTurnBuffer += delta;
            sendJson(clientWs, {
              type: 'output_transcript',
              delta,
              fullText: currentOutputTurnBuffer.trim(),
            });
          },
          onTurnComplete: () => {
            flushPendingTurns();
            persistProgress('active');
            sendJson(clientWs, { type: 'turn_complete' });
          },
          onInterrupted: () => {
            flushPendingTurns();
            sendJson(clientWs, { type: 'interrupted' });
          },
          onVisualAid: (aid) => {
            visualAids.unshift(aid);
            if (visualAids.length > 25) visualAids.pop();
            sendJson(clientWs, { type: 'visual_aid', aid });
          },
          onCitation: (cit) => {
            citations.push(cit);
            currentTurnCitations.push(cit);
            sendJson(clientWs, { type: 'citation', citation: cit });
          },
          onError: (message, recoverable) => {
            sendJson(clientWs, {
              type: 'error',
              code: 'LIVE_UPSTREAM_ERROR',
              message,
              recoverable,
            });
          },
          onClose: (reason) => {
            flushPendingTurns();
            persistProgress('completed');
            sendJson(clientWs, {
              type: 'closed',
              reason: reason || 'Sessão de voz terminada pelo servidor de áudio.',
            });
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close(1000, 'Upstream closed');
            }
          },
        },
      });

      sendJson(clientWs, {
        type: 'ready',
        voiceSessionId: payload.voiceSessionId,
        mode: payload.mode,
        voiceName: payload.voiceName,
        locale: payload.locale,
        linkedDocumentsCount: ctx.linkedDocuments.length,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Não foi possível ligar à sessão Gemini Live.';
      console.error('[Kudu Voice WS] Falha ao iniciar ponte Live:', err);
      sendJson(clientWs, {
        type: 'error',
        code: 'LIVE_CONNECT_FAILED',
        message: `Não foi possível iniciar o Kudu Voice (${msg}). Pode continuar a conversar por texto.`,
        recoverable: false,
      });
      clientWs.close(4502, 'Connect failed');
      cleanup('error');
      return;
    }

    clientWs.on('message', (rawData) => {
      isAlive = true;
      let msg: ClientMessage;
      try {
        msg = JSON.parse(rawData.toString()) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendJson(clientWs, { type: 'pong', ts: Date.now() });
        return;
      }

      if (msg.type === 'pause') {
        paused = true;
        sendJson(clientWs, { type: 'status', state: 'paused' });
        return;
      }

      if (msg.type === 'resume') {
        paused = false;
        sendJson(clientWs, { type: 'status', state: 'listening' });
        return;
      }

      if (msg.type === 'end') {
        cleanup('completed');
        sendJson(clientWs, { type: 'closed', reason: 'user_ended' });
        clientWs.close(1000, 'Ended by user');
        return;
      }

      if (msg.type === 'audio' && !paused && typeof msg.audio === 'string' && msg.audio.length > 0) {
        bridge?.sendPcm16kAudio(msg.audio);
        return;
      }

      if (msg.type === 'text_hint' && typeof msg.text === 'string' && msg.text.trim().length > 0) {
        bridge?.sendTextHint(msg.text.trim());
      }
    });

    clientWs.on('close', () => {
      cleanup('completed');
    });

    clientWs.on('error', () => {
      cleanup('error');
    });
  });

  return wss;
}
