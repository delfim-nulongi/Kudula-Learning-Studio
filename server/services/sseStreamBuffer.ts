/**
 * Kudula SSE Resilience Buffer (Last-Event-ID)
 *
 * Provides sequential event numbering (`id: 1, 2, ...`) and a bounded short-lived
 * in-memory replay buffer per SSE stream so clients can seamlessly resume after a
 * transient network drop via the standard `Last-Event-ID` header without losing
 * or duplicating events.
 *
 * Security:
 * - Every stream is strictly scoped to `(ownerId, workspaceId, kind)` so no other
 *   authenticated user can attach to or replay another account's stream (Anti-IDOR).
 */
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { ApiProblemError } from '../middleware/errorHandler.ts';

export type BufferedSseKind = 'tutor_ask' | 'summary_generate';

export interface BufferedSseEvent {
  id: number;
  event: string;
  data: unknown;
  createdAtMs: number;
}

interface SseSubscriber {
  res: Response;
  lastSentId: number;
  keepalive: ReturnType<typeof setInterval>;
}

const STREAM_TTL_MS = 3 * 60 * 1000; // 3 minutes post-completion / inactivity
const MAX_EVENTS_PER_STREAM = 600;
const MAX_ACTIVE_STREAMS = 250;

export class BufferedSseStream {
  public readonly id: string;
  public readonly ownerId: string;
  public readonly workspaceId: string;
  public readonly kind: BufferedSseKind;
  public readonly createdAtMs: number;
  public updatedAtMs: number;
  public completed = false;

  private nextEventId = 1;
  private events: BufferedSseEvent[] = [];
  private subscribers = new Set<SseSubscriber>();

  constructor(params: { ownerId: string; workspaceId: string; kind: BufferedSseKind }) {
    this.id = `sse_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    this.ownerId = params.ownerId;
    this.workspaceId = params.workspaceId;
    this.kind = params.kind;
    this.createdAtMs = Date.now();
    this.updatedAtMs = this.createdAtMs;

    // Event #1 announces the stream identifier so clients can resume even if proxies strip custom headers
    this.emit('stream_init', { streamId: this.id });
  }

  public emit(event: string, data: unknown): BufferedSseEvent {
    const entry: BufferedSseEvent = {
      id: this.nextEventId++,
      event,
      data,
      createdAtMs: Date.now(),
    };
    this.updatedAtMs = entry.createdAtMs;
    this.events.push(entry);
    if (this.events.length > MAX_EVENTS_PER_STREAM) {
      this.events.shift();
    }

    const isTerminal = event === 'done' || event === 'error';
    if (isTerminal) {
      this.completed = true;
    }

    for (const sub of Array.from(this.subscribers)) {
      this.writeToSubscriber(sub, entry);
      if (isTerminal) {
        this.detachSubscriber(sub, true);
      }
    }

    return entry;
  }

  public attachResponse(res: Response, lastEventId = 0): void {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('X-Stream-Id', this.id);
    res.flushHeaders?.();

    if (!res.writableEnded) {
      res.write('retry: 1500\n\n');
    }

    const keepalive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 8_000);

    const subscriber: SseSubscriber = {
      res,
      lastSentId: Math.max(0, lastEventId),
      keepalive,
    };

    // Replay strictly events with id > lastEventId (zero loss, zero duplication)
    for (const ev of this.events) {
      if (ev.id > subscriber.lastSentId) {
        this.writeToSubscriber(subscriber, ev);
      }
    }

    if (this.completed) {
      clearInterval(keepalive);
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    this.subscribers.add(subscriber);

    res.on('close', () => {
      this.detachSubscriber(subscriber, false);
    });
  }

  public closeAllSubscribers(): void {
    for (const sub of Array.from(this.subscribers)) {
      this.detachSubscriber(sub, true);
    }
  }

  private writeToSubscriber(sub: SseSubscriber, entry: BufferedSseEvent): void {
    if (sub.res.writableEnded) {
      this.detachSubscriber(sub, false);
      return;
    }
    if (entry.id <= sub.lastSentId) return;
    sub.lastSentId = entry.id;
    sub.res.write(
      `id: ${entry.id}\nevent: ${entry.event}\ndata: ${JSON.stringify(entry.data)}\n\n`,
    );
  }

  private detachSubscriber(sub: SseSubscriber, endResponse: boolean): void {
    clearInterval(sub.keepalive);
    this.subscribers.delete(sub);
    if (endResponse && !sub.res.writableEnded) {
      sub.res.end();
    }
  }
}

class SseStreamRegistry {
  private streams = new Map<string, BufferedSseStream>();

  public create(params: {
    ownerId: string;
    workspaceId: string;
    kind: BufferedSseKind;
  }): BufferedSseStream {
    this.pruneExpired();

    while (this.streams.size >= MAX_ACTIVE_STREAMS) {
      const oldestKey = this.streams.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.streams.get(oldestKey);
      oldest?.closeAllSubscribers();
      this.streams.delete(oldestKey);
    }

    const stream = new BufferedSseStream(params);
    this.streams.set(stream.id, stream);
    return stream;
  }

  public getOwnedStream(params: {
    streamId: string;
    ownerId: string;
    workspaceId: string;
    kind: BufferedSseKind;
  }): BufferedSseStream {
    this.pruneExpired();
    const stream = this.streams.get(params.streamId);
    if (!stream || stream.kind !== params.kind) {
      throw new ApiProblemError({
        status: 404,
        code: 'SSE_STREAM_NOT_FOUND',
        title: 'Canal SSE não encontrado ou expirado',
        detail: 'O fluxo em tempo real indicado já expirou ou não existe.',
      });
    }
    if (stream.ownerId !== params.ownerId || stream.workspaceId !== params.workspaceId) {
      throw new ApiProblemError({
        status: 403,
        code: 'SSE_STREAM_FORBIDDEN',
        title: 'Acesso não autorizado ao canal SSE',
        detail: 'Não tem permissão para retomar um fluxo pertencente a outra conta ou workspace.',
      });
    }
    return stream;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [id, stream] of this.streams.entries()) {
      if (now - stream.updatedAtMs > STREAM_TTL_MS) {
        stream.closeAllSubscribers();
        this.streams.delete(id);
      }
    }
  }
}

export const sseStreamRegistry = new SseStreamRegistry();

export function parseLastEventId(req: Request): number {
  const headerVal = req.header('last-event-id');
  const queryVal = typeof req.query.lastEventId === 'string' ? req.query.lastEventId : undefined;
  const raw = (headerVal ?? queryVal ?? '').trim();
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}
