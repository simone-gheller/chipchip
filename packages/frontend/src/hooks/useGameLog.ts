import { useCallback, useEffect, useRef, useState } from "react";
import { EventLog, createInitialState } from "@chipchip/engine";
import type { EventInput, GameEvent, GameState } from "@chipchip/engine";
import { loadEvents, saveEvents } from "../persistence/db";
import { getLocalPeerId } from "../identity";

interface UseGameLogResult {
  state: GameState;
  /** Genera un evento locale, lo persiste e ritorna l'evento creato (da trasmettere via mesh). */
  dispatch: (input: EventInput) => GameEvent;
  /** Unisce eventi ricevuti da un peer remoto (via WebRTC). */
  mergeRemote: (events: GameEvent[]) => void;
  /** Log locale completo, per il catch-up di un peer appena connesso. */
  getAllEvents: () => GameEvent[];
  /** true una volta che il log persistito su IndexedDB è stato caricato e rigiocato. */
  ready: boolean;
}

/**
 * Espone lo stato del tavolo derivato dal replay del log di eventi
 * (packages/engine), caricando/salvando ogni evento su IndexedDB per
 * sopravvivere a refresh/riavvii dell'app su questo dispositivo.
 */
export function useGameLog(lobbyCode: string): UseGameLogResult {
  const logRef = useRef<EventLog | null>(null);

  const [state, setState] = useState<GameState>(createInitialState());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    const log = new EventLog(getLocalPeerId());
    logRef.current = log;

    loadEvents(lobbyCode).then((events) => {
      if (cancelled) return;
      log.merge(events);
      setState(log.computeState());
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [lobbyCode]);

  const dispatch = useCallback(
    (input: EventInput): GameEvent => {
      const event = logRef.current!.append(input);
      setState(logRef.current!.computeState());
      void saveEvents(lobbyCode, [event]);
      return event;
    },
    [lobbyCode],
  );

  const mergeRemote = useCallback(
    (events: GameEvent[]) => {
      if (events.length === 0) return;
      logRef.current!.merge(events);
      setState(logRef.current!.computeState());
      void saveEvents(lobbyCode, events);
    },
    [lobbyCode],
  );

  const getAllEvents = useCallback((): GameEvent[] => {
    return logRef.current!.getOrderedEvents();
  }, []);

  return { state, dispatch, mergeRemote, getAllEvents, ready };
}
