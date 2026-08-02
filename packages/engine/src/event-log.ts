import { LamportClock } from "./lamport-clock";
import { applyEvent } from "./reducer";
import { createInitialState } from "./types";
import type { EventInput, GameEvent, GameState, PeerId } from "./types";

/**
 * Log di eventi append-only. Ogni peer tiene la propria copia, la unisce
 * con gli eventi ricevuti dagli altri e la rigioca con `applyEvent`
 * (funzione pura e deterministica). Vedi ARCHITECTURE.md — "Modello dei
 * dati: log di eventi append-only".
 */
export class EventLog {
  private readonly peerId: PeerId;
  private readonly clock = new LamportClock();
  private readonly eventsById = new Map<string, GameEvent>();

  constructor(peerId: PeerId) {
    this.peerId = peerId;
  }

  /** Genera e appende un evento locale, timbrato con l'orologio Lamport locale. */
  append(input: EventInput): GameEvent {
    const event: GameEvent = {
      ...input,
      id: crypto.randomUUID(),
      peerId: this.peerId,
      lamport: this.clock.tick(),
    } as GameEvent;
    this.eventsById.set(event.id, event);
    return event;
  }

  /** Unisce eventi ricevuti da altri peer (o riletti da IndexedDB). Idempotente. */
  merge(events: GameEvent[]): void {
    for (const event of events) {
      if (this.eventsById.has(event.id)) continue;
      this.eventsById.set(event.id, event);
      if (event.peerId !== this.peerId) {
        this.clock.receive(event.lamport);
      }
    }
  }

  /** Ordine totale deterministico: (lamport, peerId). Vedi ARCHITECTURE.md. */
  getOrderedEvents(): GameEvent[] {
    return [...this.eventsById.values()].sort(
      (a, b) => a.lamport - b.lamport || a.peerId.localeCompare(b.peerId),
    );
  }

  /** Rigioca l'intero log da zero: stesso input, stesso output su ogni peer. */
  computeState(): GameState {
    return this.getOrderedEvents().reduce(
      applyEvent,
      createInitialState(),
    );
  }
}
