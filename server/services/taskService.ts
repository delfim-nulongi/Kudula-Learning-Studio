import crypto from 'node:crypto';
import type { Response } from 'express';
import type { AsyncTask, TaskSseEvent, TaskStep } from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { foundationStore, type StoredTask } from '../repositories/store.ts';

interface BufferedTaskEvent {
  id: number;
  event: TaskSseEvent;
  createdAtMs: number;
}

type SseListener = (entry: BufferedTaskEvent) => void;

const TASK_BUFFER_MAX_EVENTS = 100;
const TASK_BUFFER_TTL_MS = 10 * 60 * 1000;

class AsyncTaskEngine {
  private listeners = new Map<string, Set<SseListener>>();
  private timers = new Map<string, ReturnType<typeof setTimeout>[]>();
  private eventBuffers = new Map<string, BufferedTaskEvent[]>();
  private eventCounters = new Map<string, number>();

  public stripOwner(task: StoredTask): AsyncTask {
    const { ownerId: _ownerId, ...publicTask } = task;
    return publicTask;
  }

  public listForUser(ownerId: string): AsyncTask[] {
    return foundationStore.taskRepo.listByOwner(ownerId).map((t) => this.stripOwner(t));
  }

  public getForUser(taskId: string, ownerId: string): AsyncTask {
    const task = foundationStore.taskRepo.findById(taskId);
    if (!task || task.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 404,
        code: 'TASK_NOT_FOUND',
        title: 'Tarefa não encontrada',
        detail: 'A tarefa solicitada não existe ou não pertence ao utilizador autenticado.',
      });
    }
    return this.stripOwner(task);
  }

  public createAndRun(params: {
    ownerId: string;
    workspaceId: string;
    title: string;
    kind: AsyncTask['kind'];
    requiresApproval: boolean;
  }): AsyncTask {
    const now = new Date().toISOString();
    const steps: TaskStep[] = [
      { id: 'step_plan', label: 'Validar contrato e contexto do workspace', status: 'active' },
      { id: 'step_exec', label: 'Executar verificação assíncrona no servidor', status: 'pending' },
      ...(params.requiresApproval
        ? [{ id: 'step_approval', label: 'Aguardar aprovação humana explícita', status: 'pending' as const }]
        : []),
      { id: 'step_validate', label: 'Consolidar resultado e emitir evento final', status: 'pending' },
    ];

    const stored: StoredTask = {
      id: `tsk_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      ownerId: params.ownerId,
      workspaceId: params.workspaceId,
      title: params.title,
      kind: params.kind,
      state: 'planning',
      progress: 15,
      requiresApproval: params.requiresApproval,
      approvalPrompt: params.requiresApproval
        ? 'Confirme se pretende concluir a validação estrutural deste fluxo no workspace activo.'
        : undefined,
      steps,
      createdAt: now,
      updatedAt: now,
    };

    foundationStore.taskRepo.save(stored);
    this.emit(stored.id, 'task.snapshot', stored);
    this.scheduleInitialPhase(stored.id);
    return this.stripOwner(stored);
  }

  public approve(taskId: string, ownerId: string): AsyncTask {
    const task = foundationStore.taskRepo.findById(taskId);
    if (!task || task.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 404,
        code: 'TASK_NOT_FOUND',
        title: 'Tarefa não encontrada',
        detail: 'Não foi possível localizar a tarefa para aprovação.',
      });
    }
    if (task.state !== 'awaiting_approval') {
      throw new ApiProblemError({
        status: 409,
        code: 'TASK_INVALID_STATE',
        title: 'Estado incompatível com aprovação',
        detail: `A tarefa encontra-se no estado "${task.state}" e não aguarda aprovação.`,
      });
    }

    const updated = this.updateTask(task, {
      state: 'validating',
      progress: 82,
      steps: task.steps.map((s) =>
        s.id === 'step_approval'
          ? { ...s, status: 'done', detail: 'Aprovado pelo utilizador' }
          : s.id === 'step_validate'
            ? { ...s, status: 'active' }
            : s,
      ),
    });
    this.emit(updated.id, 'task.updated', updated);
    this.scheduleCompletion(updated.id);
    return this.stripOwner(updated);
  }

  public cancel(taskId: string, ownerId: string): AsyncTask {
    const task = foundationStore.taskRepo.findById(taskId);
    if (!task || task.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 404,
        code: 'TASK_NOT_FOUND',
        title: 'Tarefa não encontrada',
        detail: 'Não foi possível localizar a tarefa para cancelamento.',
      });
    }
    if (task.state === 'completed' || task.state === 'cancelled' || task.state === 'failed') {
      return this.stripOwner(task);
    }

    this.clearTimers(taskId);
    const updated = this.updateTask(task, {
      state: 'cancelled',
      resultSummary: 'Execução cancelada explicitamente pelo utilizador.',
      steps: task.steps.map((s) => (s.status === 'active' ? { ...s, status: 'error', detail: 'Cancelado' } : s)),
    });
    this.emit(updated.id, 'task.cancelled', updated);
    return this.stripOwner(updated);
  }

  public subscribeSse(
    taskId: string,
    ownerId: string,
    res: Response,
    lastEventId = 0,
  ): void {
    const task = foundationStore.taskRepo.findById(taskId);
    if (!task || task.ownerId !== ownerId) {
      throw new ApiProblemError({
        status: 404,
        code: 'TASK_NOT_FOUND',
        title: 'Tarefa não encontrada',
        detail: 'Não foi possível iniciar o stream de eventos para esta tarefa.',
      });
    }

    this.pruneOldBuffers();

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write('retry: 1500\n\n');

    let highestSentId = Math.max(0, lastEventId);

    const writeEntry = (entry: BufferedTaskEvent) => {
      if (res.writableEnded) return;
      if (entry.id <= highestSentId) return;
      highestSentId = entry.id;
      res.write(
        `id: ${entry.id}\nevent: ${entry.event.type}\ndata: ${JSON.stringify(entry.event)}\n\n`,
      );
    };

    let buffered = this.eventBuffers.get(taskId);
    if (!buffered || buffered.length === 0) {
      // Task loaded from persistent storage after server restart without in-memory event log
      const fallbackType: TaskSseEvent['type'] =
        task.state === 'completed'
          ? 'task.completed'
          : task.state === 'failed'
            ? 'task.failed'
            : task.state === 'cancelled'
              ? 'task.cancelled'
              : 'task.snapshot';
      const fallbackEntry: BufferedTaskEvent = {
        id: this.nextSeq(taskId),
        event: {
          type: fallbackType,
          task: this.stripOwner(task),
          timestamp: new Date().toISOString(),
        },
        createdAtMs: Date.now(),
      };
      buffered = [fallbackEntry];
      this.eventBuffers.set(taskId, buffered);
    }

    for (const entry of buffered) {
      if (entry.id > highestSentId) {
        writeEntry(entry);
      }
    }

    if (task.state === 'completed' || task.state === 'failed' || task.state === 'cancelled') {
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    const listener: SseListener = (entry) => {
      writeEntry(entry);
      if (
        entry.event.type === 'task.completed' ||
        entry.event.type === 'task.failed' ||
        entry.event.type === 'task.cancelled'
      ) {
        this.removeListener(taskId, listener);
        if (!res.writableEnded) {
          res.end();
        }
      }
    };

    const set = this.listeners.get(taskId) ?? new Set<SseListener>();
    set.add(listener);
    this.listeners.set(taskId, set);

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keep-alive\n\n');
      }
    }, 15000);

    res.on('close', () => {
      clearInterval(heartbeat);
      this.removeListener(taskId, listener);
    });
  }

  private scheduleInitialPhase(taskId: string): void {
    const t1 = setTimeout(() => {
      const current = foundationStore.taskRepo.findById(taskId);
      if (!current || current.state === 'cancelled') return;
      const running = this.updateTask(current, {
        state: 'running',
        progress: 45,
        steps: current.steps.map((s) =>
          s.id === 'step_plan'
            ? { ...s, status: 'done' }
            : s.id === 'step_exec'
              ? { ...s, status: 'active' }
              : s,
        ),
      });
      this.emit(taskId, 'task.updated', running);
    }, 650);

    const t2 = setTimeout(() => {
      const current = foundationStore.taskRepo.findById(taskId);
      if (!current || current.state === 'cancelled') return;

      if (current.requiresApproval) {
        const waiting = this.updateTask(current, {
          state: 'awaiting_approval',
          progress: 68,
          steps: current.steps.map((s) =>
            s.id === 'step_exec'
              ? { ...s, status: 'done' }
              : s.id === 'step_approval'
                ? { ...s, status: 'active' }
                : s,
          ),
        });
        this.emit(taskId, 'task.updated', waiting);
      } else {
        const validating = this.updateTask(current, {
          state: 'validating',
          progress: 82,
          steps: current.steps.map((s) =>
            s.id === 'step_exec'
              ? { ...s, status: 'done' }
              : s.id === 'step_validate'
                ? { ...s, status: 'active' }
                : s,
          ),
        });
        this.emit(taskId, 'task.updated', validating);
        this.scheduleCompletion(taskId);
      }
    }, 1500);

    this.timers.set(taskId, [t1, t2]);
  }

  private scheduleCompletion(taskId: string): void {
    const t = setTimeout(() => {
      const current = foundationStore.taskRepo.findById(taskId);
      if (!current || current.state === 'cancelled') return;
      const done = this.updateTask(current, {
        state: 'completed',
        progress: 100,
        resultSummary: 'Fluxo assíncrono validado com sucesso via contrato REST + SSE.',
        steps: current.steps.map((s) => ({ ...s, status: 'done' })),
      });
      this.emit(taskId, 'task.completed', done);
      this.clearTimers(taskId);
    }, 850);

    const existing = this.timers.get(taskId) ?? [];
    existing.push(t);
    this.timers.set(taskId, existing);
  }

  private updateTask(task: StoredTask, patch: Partial<StoredTask>): StoredTask {
    const next: StoredTask = {
      ...task,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return foundationStore.taskRepo.save(next);
  }

  private nextSeq(taskId: string): number {
    const next = (this.eventCounters.get(taskId) ?? 0) + 1;
    this.eventCounters.set(taskId, next);
    return next;
  }

  private emit(taskId: string, type: TaskSseEvent['type'], task: StoredTask): void {
    const entry: BufferedTaskEvent = {
      id: this.nextSeq(taskId),
      event: {
        type,
        task: this.stripOwner(task),
        timestamp: new Date().toISOString(),
      },
      createdAtMs: Date.now(),
    };

    const buffer = this.eventBuffers.get(taskId) ?? [];
    buffer.push(entry);
    if (buffer.length > TASK_BUFFER_MAX_EVENTS) {
      buffer.shift();
    }
    this.eventBuffers.set(taskId, buffer);

    const set = this.listeners.get(taskId);
    if (!set) return;
    for (const listener of Array.from(set)) {
      listener(entry);
    }
  }

  private pruneOldBuffers(): void {
    const now = Date.now();
    for (const [taskId, entries] of this.eventBuffers.entries()) {
      const last = entries[entries.length - 1];
      const hasListeners = (this.listeners.get(taskId)?.size ?? 0) > 0;
      if (!hasListeners && last && now - last.createdAtMs > TASK_BUFFER_TTL_MS) {
        this.eventBuffers.delete(taskId);
        this.eventCounters.delete(taskId);
      }
    }
  }

  private removeListener(taskId: string, listener: SseListener): void {
    const set = this.listeners.get(taskId);
    if (!set) return;
    set.delete(listener);
    if (set.size === 0) {
      this.listeners.delete(taskId);
    }
  }

  private clearTimers(taskId: string): void {
    const list = this.timers.get(taskId);
    if (!list) return;
    for (const timer of list) {
      clearTimeout(timer);
    }
    this.timers.delete(taskId);
  }
}

export const taskEngine = new AsyncTaskEngine();
