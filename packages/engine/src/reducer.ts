import type { GameEvent, GameState, Player, PeerId, Street } from "./types";

const STREET_ORDER: Street[] = ["preflop", "flop", "turn", "river", "showdown"];

function nextStreet(street: Street): Street {
  return STREET_ORDER[Math.min(STREET_ORDER.indexOf(street) + 1, STREET_ORDER.length - 1)];
}

/**
 * Apre una nuova fase della mano: nessuno ha ancora agito, `currentBet` e
 * `committed` ripartono da zero (si può pareggiare/rilanciare rispetto al
 * nuovo giro, non a quanto messo nelle fasi precedenti), e ad agire per
 * primo è il primo giocatore attivo nell'ordine di turno. A showdown non
 * c'è più nessuno da far agire.
 */
function beginStreet(state: GameState, street: Street): GameState {
  const firstActive =
    street === "showdown"
      ? null
      : (state.order.find((id) => {
          const p = findPlayer(state, id);
          return p && !p.folded;
        }) ?? null);

  return {
    ...state,
    street,
    currentBet: 0,
    actedThisRound: [],
    turnPlayerId: firstActive,
    players: state.players.map((p) => ({ ...p, committed: 0 })),
  };
}

/** Il giro è chiuso quando ogni giocatore attivo ha pareggiato `currentBet` e ha agito almeno una volta a quel livello. */
function isRoundComplete(state: GameState): boolean {
  const active = state.players.filter((p) => !p.folded);
  if (active.length <= 1) return false;
  return active.every(
    (p) => p.committed === state.currentBet && state.actedThisRound.includes(p.id),
  );
}

function advanceStreetIfRoundComplete(state: GameState): GameState {
  if (state.street === "showdown" || !isRoundComplete(state)) return state;
  return beginStreet(state, nextStreet(state.street));
}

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
    committed: 0,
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

/**
 * Deriva small e big blind dalla posizione del dealer nell'ordine dei
 * seat, per il solo scopo di marcare i seat in UI (regola standard:
 * heads-up il dealer è anche small blind; con 3+ giocatori i due bui sono
 * i due seat successivi al dealer). Non influenza chi agisce per primo:
 * quello resta `order[0]`, invariato.
 */
function deriveBlinds(
  order: PeerId[],
  dealerId: PeerId,
): { smallBlindId: PeerId | null; bigBlindId: PeerId | null } {
  const dealerIdx = order.indexOf(dealerId);
  if (dealerIdx === -1) return { smallBlindId: null, bigBlindId: null };

  if (order.length === 2) {
    return { smallBlindId: dealerId, bigBlindId: order[(dealerIdx + 1) % 2] };
  }
  if (order.length >= 3) {
    return {
      smallBlindId: order[(dealerIdx + 1) % order.length],
      bigBlindId: order[(dealerIdx + 2) % order.length],
    };
  }
  return { smallBlindId: null, bigBlindId: null };
}

function applyHandStarted(
  state: GameState,
  event: GameEvent & { type: "hand-started" },
): GameState {
  if (state.phase !== "lobby") return state;
  if (event.order.length < 2) return state;
  if (!event.order.every((id) => findPlayer(state, id))) return state;
  if (!findPlayer(state, event.dealerId)) return state;

  const { smallBlindId, bigBlindId } = deriveBlinds(event.order, event.dealerId);

  return {
    ...state,
    phase: "hand-in-progress",
    order: event.order,
    dealerId: event.dealerId,
    smallBlindId,
    bigBlindId,
    turnPlayerId: event.order[0],
    pot: 0,
    currentBet: 0,
    street: "preflop",
    actedThisRound: [],
    history: [],
    players: state.players.map((p) => ({ ...p, folded: false, committed: 0 })),
  };
}

/**
 * `currentBet` è il livello totale da raggiungere in questa mano, non
 * l'importo da pagare adesso: ogni giocatore paga solo la differenza tra
 * quel livello e quanto ha già messo (`committed`). Senza questo, un
 * giocatore che ha già puntato e si ritrova a dover pareggiare un rilancio
 * pagherebbe di nuovo l'intero importo invece del solo di più.
 */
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
    // Valido non solo quando nessuno ha ancora puntato, ma anche quando
    // questo giocatore ha già pareggiato in una sua mossa precedente.
    if (state.currentBet - player.committed > 0) return state;
    appliedAmount = 0;
  } else if (event.kind === "call") {
    const owed = state.currentBet - player.committed;
    if (owed <= 0) return state;
    appliedAmount = Math.min(owed, player.stack);
  } else {
    if (event.amount <= state.currentBet) return state;
    const owed = event.amount - player.committed;
    if (owed <= 0 || owed > player.stack) return state;
    appliedAmount = owed;
    newCurrentBet = event.amount;
  }

  const newActedThisRound =
    event.kind === "raise"
      ? [event.playerId]
      : state.actedThisRound.includes(event.playerId)
        ? state.actedThisRound
        : [...state.actedThisRound, event.playerId];

  const afterBet: GameState = {
    ...state,
    players: state.players.map((p) =>
      p.id === event.playerId
        ? { ...p, stack: p.stack - appliedAmount, committed: p.committed + appliedAmount }
        : p,
    ),
    pot: state.pot + appliedAmount,
    currentBet: newCurrentBet,
    actedThisRound: newActedThisRound,
    turnPlayerId: nextTurnAfter(state, event.playerId),
    history: [
      ...state.history,
      { playerId: event.playerId, type: event.kind, amount: appliedAmount },
    ],
  };

  return advanceStreetIfRoundComplete(afterBet);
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
      p.id === winnerId
        ? { ...p, stack: p.stack + amount, folded: false, committed: 0 }
        : { ...p, folded: false, committed: 0 },
    ),
    pot: 0,
    currentBet: 0,
    street: "preflop",
    actedThisRound: [],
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

  return advanceStreetIfRoundComplete({
    ...stateAfterFold,
    turnPlayerId: nextTurnAfter(stateAfterFold, event.playerId),
  });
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
