import type { GameEvent, GameState, Player, PeerId } from "./types";

/**
 * applica(stato, evento) -> nuovoStato
 *
 * Non si valida un evento quando viene creato, si valida quando viene
 * rigiocato: se non è legittimo rispetto allo stato calcolato fino a quel
 * punto, l'evento è ignorato (no-op), non applicato.
 * Vedi ARCHITECTURE.md — "Validazione a replay-time, non alla creazione".
 */
export function applyEvent(state: GameState, event: GameEvent): GameState {
  switch (event.type) {
    case "player-joined":
      return applyPlayerJoined(state, event);
    case "player-left":
      return applyPlayerLeft(state, event);
    case "hand-started":
      return applyHandStarted(state, event);
    case "bet-placed":
      return applyBetPlaced(state, event);
    case "player-folded":
      return applyPlayerFolded(state, event);
    case "hand-won":
      return applyHandWon(state, event);
  }
}

function findPlayer(state: GameState, id: PeerId): Player | undefined {
  return state.players.find((p) => p.id === id);
}

/** Trova il prossimo giocatore non-folded nell'ordine di turno, a partire da dopo `playerId`. */
function nextTurnAfter(state: GameState, playerId: PeerId): PeerId | null {
  const { order } = state;
  const idx = order.indexOf(playerId);
  if (idx === -1) return state.turnPlayerId;

  for (let step = 1; step <= order.length; step++) {
    const candidateId = order[(idx + step) % order.length];
    const candidate = findPlayer(state, candidateId);
    if (candidate && !candidate.folded) return candidateId;
  }
  return null;
}

function applyPlayerJoined(
  state: GameState,
  event: GameEvent & { type: "player-joined" },
): GameState {
  if (findPlayer(state, event.playerId)) return state;
  if (!Number.isFinite(event.startingStack) || event.startingStack <= 0) {
    return state;
  }

  const player: Player = {
    id: event.playerId,
    name: event.name,
    stack: event.startingStack,
    folded: false,
  };

  return {
    ...state,
    players: [...state.players, player],
    order: [...state.order, event.playerId],
  };
}

function applyPlayerLeft(
  state: GameState,
  event: GameEvent & { type: "player-left" },
): GameState {
  if (!findPlayer(state, event.playerId)) return state;

  const wasTurn = state.turnPlayerId === event.playerId;
  const computedNextTurn = wasTurn
    ? nextTurnAfter(state, event.playerId)
    : state.turnPlayerId;

  return {
    ...state,
    players: state.players.filter((p) => p.id !== event.playerId),
    order: state.order.filter((id) => id !== event.playerId),
    dealerId: state.dealerId === event.playerId ? null : state.dealerId,
    turnPlayerId: computedNextTurn === event.playerId ? null : computedNextTurn,
  };
}

function applyHandStarted(
  state: GameState,
  event: GameEvent & { type: "hand-started" },
): GameState {
  if (state.phase !== "lobby") return state;
  if (event.order.length < 2) return state;
  if (!event.order.every((id) => findPlayer(state, id))) return state;
  if (!findPlayer(state, event.dealerId)) return state;

  return {
    ...state,
    phase: "hand-in-progress",
    order: event.order,
    dealerId: event.dealerId,
    turnPlayerId: event.order[0],
    pot: 0,
    currentBet: 0,
    history: [],
    players: state.players.map((p) => ({ ...p, folded: false })),
  };
}

function applyBetPlaced(
  state: GameState,
  event: GameEvent & { type: "bet-placed" },
): GameState {
  if (state.phase !== "hand-in-progress") return state;
  if (state.turnPlayerId !== event.playerId) return state;

  const player = findPlayer(state, event.playerId);
  if (!player || player.folded) return state;

  let appliedAmount: number;
  let newCurrentBet = state.currentBet;

  if (event.kind === "check") {
    if (state.currentBet !== 0) return state;
    appliedAmount = 0;
  } else if (event.kind === "call") {
    if (state.currentBet === 0) return state;
    appliedAmount = Math.min(state.currentBet, player.stack);
  } else {
    if (event.amount <= state.currentBet || event.amount > player.stack) {
      return state;
    }
    appliedAmount = event.amount;
    newCurrentBet = event.amount;
  }

  return {
    ...state,
    players: state.players.map((p) =>
      p.id === event.playerId ? { ...p, stack: p.stack - appliedAmount } : p,
    ),
    pot: state.pot + appliedAmount,
    currentBet: newCurrentBet,
    turnPlayerId: nextTurnAfter(state, event.playerId),
    history: [
      ...state.history,
      { playerId: event.playerId, type: event.kind, amount: appliedAmount },
    ],
  };
}

/**
 * Chiude la mano: il pot va a `winnerId`, si torna in fase lobby pronti per
 * la prossima mano. Condivisa tra la vittoria per fold-out (calcolabile,
 * nessuno showdown da dichiarare) e la dichiarazione manuale di vittoria.
 */
function endHand(state: GameState, winnerId: PeerId, amount: number): GameState {
  return {
    ...state,
    phase: "lobby",
    players: state.players.map((p) =>
      p.id === winnerId ? { ...p, stack: p.stack + amount, folded: false } : { ...p, folded: false },
    ),
    pot: 0,
    currentBet: 0,
    turnPlayerId: null,
    history: [],
  };
}

function applyPlayerFolded(
  state: GameState,
  event: GameEvent & { type: "player-folded" },
): GameState {
  if (state.phase !== "hand-in-progress") return state;
  if (state.turnPlayerId !== event.playerId) return state;

  const player = findPlayer(state, event.playerId);
  if (!player || player.folded) return state;

  const stateAfterFold: GameState = {
    ...state,
    players: state.players.map((p) =>
      p.id === event.playerId ? { ...p, folded: true } : p,
    ),
    history: [...state.history, { playerId: event.playerId, type: "fold" }],
  };

  // Restano tutti foldati tranne uno: chi resta vince il pot senza bisogno
  // di uno showdown dichiarato — vincitore e importo sono già determinati.
  const stillActive = stateAfterFold.players.filter((p) => !p.folded);
  if (stillActive.length === 1) {
    return endHand(stateAfterFold, stillActive[0].id, stateAfterFold.pot);
  }

  return {
    ...stateAfterFold,
    turnPlayerId: nextTurnAfter(stateAfterFold, event.playerId),
  };
}

function applyHandWon(
  state: GameState,
  event: GameEvent & { type: "hand-won" },
): GameState {
  if (state.phase !== "hand-in-progress") return state;
  if (event.amount < 0) return state;
  if (!findPlayer(state, event.playerId)) return state;

  return endHand(state, event.playerId, event.amount);
}
