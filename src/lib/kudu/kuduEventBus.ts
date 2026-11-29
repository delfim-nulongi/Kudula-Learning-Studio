import type { KuduDomainEvent } from './types';

type KuduEventListener = (event: KuduDomainEvent) => void;

/**
 * Lightweight, typed application Event Bus for KUDU contextual reactions.
 * Reuses a single global event stream across Tutor Kudu, Learning Voice,
 * Smart Library, Learning Studio, Quizzes/Flashcards, Courses, and Onboarding.
 */
class KuduEventBus {
  private listeners = new Set<KuduEventListener>();

  public emit(event: KuduDomainEvent): void {
    const stamped: KuduDomainEvent = {
      ...event,
      timestamp: event.timestamp ?? Date.now(),
    };
    for (const listener of this.listeners) {
      try {
        listener(stamped);
      } catch {
        // Isolate subscriber errors so product workflows are never disrupted
      }
    }
  }

  public subscribe(listener: KuduEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const kuduEventBus = new KuduEventBus();

export function emitKuduEvent(event: KuduDomainEvent): void {
  kuduEventBus.emit(event);
}
