export type PeerId = string;

/**
 * Ogni evento porta un Lamport clock e l'id del peer che l'ha generato:
 * l'ordine totale deterministico tra i peer è (lamport, peerId).
 * Vedi ARCHITECTURE.md — "Ordinamento".
 */
export interface EventMeta {
  id: string;
  peerId: PeerId;
  lamport: number;
}

export type EventInput =
  | { type: "player-joined"; playerId: PeerId; name: string; startingStack: number }
  | { type: "player-left"; playerId: PeerId }
  | {
      type: "hand-started";
      dealerId: PeerId;
      /** ordine di turno per la mano, order[0] è il primo a parlare */
      order: PeerId[];
    }
  | {
      type: "bet-placed";
      playerId: PeerId;
      kind: "check" | "call" | "raise";
      amount: number;
    }
  | { type: "player-folded"; playerId: PeerId }
  | { type: "hand-won"; playerId: PeerId; amount: number };

export type GameEvent = EventMeta & EventInput;

export interface Player {
  id: PeerId;
  name: string;
  stack: number;
  folded: boolean;
  /** Quanto ha già messo nel pot in questa mano — serve a calcolare il call come differenza, non come importo assoluto. */
  committed: number;
}

export type GamePhase = "lobby" | "hand-in-progress";

/**
 * L'app non gestisce le carte (sono fisiche, in mano ai giocatori): questa
 * fase è dedotta automaticamente dal reducer quando un giro di puntate si
 * chiude (tutti i giocatori attivi hanno pareggiato `currentBet` e agito),
 * non da un evento esplicito. Vedi ARCHITECTURE.md.
 */
export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";

export interface HandHistoryEntry {
  playerId: PeerId;
  type: "check" | "call" | "raise" | "fold";
  amount?: number;
}

export interface GameState {
  phase: GamePhase;
  players: Player[];
  order: PeerId[];
  dealerId: PeerId | null;
  smallBlindId: PeerId | null;
  bigBlindId: PeerId | null;
  turnPlayerId: PeerId | null;
  pot: number;
  currentBet: number;
  street: Street;
  /** Giocatori attivi che hanno già agito nel giro di puntate corrente, a parità di `currentBet`. Si azzera a ogni rilancio o cambio fase. */
  actedThisRound: PeerId[];
  history: HandHistoryEntry[];
}

export const STARTING_STACK = 800;

export function createInitialState(): GameState {
  return {
    phase: "lobby",
    players: [],
    order: [],
    dealerId: null,
    smallBlindId: null,
    bigBlindId: null,
    turnPlayerId: null,
    pot: 0,
    currentBet: 0,
    street: "preflop",
    actedThisRound: [],
    history: [],
  };
}
