import { describe, expect, it } from "vitest";
import { applyEvent } from "./reducer";
import { createInitialState, STARTING_STACK } from "./types";
import type { EventInput, GameEvent, GameState } from "./types";

let nextLamport = 1;

function event(input: EventInput, peerId = "peer-1"): GameEvent {
  return { ...input, id: `${peerId}-${nextLamport}`, peerId, lamport: nextLamport++ } as GameEvent;
}

function join(playerId: string, name: string, startingStack = STARTING_STACK): GameEvent {
  return event({ type: "player-joined", playerId, name, startingStack });
}

describe("applyEvent — player-joined", () => {
  it("adds a new player with the starting stack", () => {
    const state = applyEvent(createInitialState(), join("p1", "Tu"));
    expect(state.players).toEqual([
      { id: "p1", name: "Tu", stack: STARTING_STACK, folded: false },
    ]);
    expect(state.order).toEqual(["p1"]);
  });

  it("is a no-op if the player already joined", () => {
    const afterFirst = applyEvent(createInitialState(), join("p1", "Tu"));
    const afterDuplicate = applyEvent(afterFirst, join("p1", "Tu (impostore)"));
    expect(afterDuplicate).toEqual(afterFirst);
  });

  it("is a no-op if startingStack is not positive", () => {
    const initial = createInitialState();
    const rejected = applyEvent(initial, join("p1", "Tu", 0));
    expect(rejected).toEqual(initial);
  });

  it("uses the declared starting stack instead of a fixed default", () => {
    const state = applyEvent(createInitialState(), join("p1", "Tu", 500));
    expect(state.players[0].stack).toBe(500);
  });
});

function tableWithThreePlayers(): GameState {
  let state = createInitialState();
  state = applyEvent(state, join("p1", "Tu"));
  state = applyEvent(state, join("p2", "Marco"));
  state = applyEvent(state, join("p3", "Giulia"));
  return state;
}

describe("applyEvent — hand-started", () => {
  it("sets phase, turn order and resets the pot", () => {
    const lobby = tableWithThreePlayers();
    const started = applyEvent(
      lobby,
      event({ type: "hand-started", dealerId: "p1", order: ["p2", "p3", "p1"] }),
    );
    expect(started.phase).toBe("hand-in-progress");
    expect(started.turnPlayerId).toBe("p2");
    expect(started.dealerId).toBe("p1");
    expect(started.pot).toBe(0);
    expect(started.currentBet).toBe(0);
  });

  it("is a no-op if a hand is already in progress", () => {
    const lobby = tableWithThreePlayers();
    const started = applyEvent(
      lobby,
      event({ type: "hand-started", dealerId: "p1", order: ["p2", "p3", "p1"] }),
    );
    const startedAgain = applyEvent(
      started,
      event({ type: "hand-started", dealerId: "p2", order: ["p3", "p1", "p2"] }),
    );
    expect(startedAgain).toEqual(started);
  });

  it("is a no-op if it references a player who never joined", () => {
    const lobby = tableWithThreePlayers();
    const started = applyEvent(
      lobby,
      event({ type: "hand-started", dealerId: "ghost", order: ["p1", "p2", "ghost"] }),
    );
    expect(started).toEqual(lobby);
  });
});

function handInProgress(): GameState {
  const started = applyEvent(
    tableWithThreePlayers(),
    event({ type: "hand-started", dealerId: "p1", order: ["p2", "p3", "p1"] }),
  );
  return started; // turno di p2
}

describe("applyEvent — bet-placed", () => {
  it("is a no-op when it is not the player's turn", () => {
    const state = handInProgress();
    const next = applyEvent(
      state,
      event({ type: "bet-placed", playerId: "p3", kind: "raise", amount: 40 }),
    );
    expect(next).toEqual(state);
  });

  it("applies a raise, moves the pot and advances the turn", () => {
    const state = handInProgress();
    const next = applyEvent(
      state,
      event({ type: "bet-placed", playerId: "p2", kind: "raise", amount: 40 }),
    );
    expect(next.pot).toBe(40);
    expect(next.currentBet).toBe(40);
    expect(next.players.find((p) => p.id === "p2")?.stack).toBe(STARTING_STACK - 40);
    expect(next.turnPlayerId).toBe("p3");
  });

  it("rejects a raise that does not exceed the current bet", () => {
    const state = applyEvent(
      handInProgress(),
      event({ type: "bet-placed", playerId: "p2", kind: "raise", amount: 40 }),
    );
    const rejected = applyEvent(
      state,
      event({ type: "bet-placed", playerId: "p3", kind: "raise", amount: 40 }),
    );
    expect(rejected).toEqual(state);
  });

  it("rejects a check once a bet is already open", () => {
    const state = applyEvent(
      handInProgress(),
      event({ type: "bet-placed", playerId: "p2", kind: "raise", amount: 40 }),
    );
    const rejected = applyEvent(
      state,
      event({ type: "bet-placed", playerId: "p3", kind: "check", amount: 0 }),
    );
    expect(rejected).toEqual(state);
  });

  it("a call matches the current bet", () => {
    const afterRaise = applyEvent(
      handInProgress(),
      event({ type: "bet-placed", playerId: "p2", kind: "raise", amount: 40 }),
    );
    const afterCall = applyEvent(
      afterRaise,
      event({ type: "bet-placed", playerId: "p3", kind: "call", amount: 40 }),
    );
    expect(afterCall.pot).toBe(80);
    expect(afterCall.players.find((p) => p.id === "p3")?.stack).toBe(
      STARTING_STACK - 40,
    );
    expect(afterCall.turnPlayerId).toBe("p1");
  });
});

describe("applyEvent — player-folded", () => {
  it("marks the player folded and skips them on future turns", () => {
    const afterFold = applyEvent(
      handInProgress(),
      event({ type: "player-folded", playerId: "p2" }),
    );
    expect(afterFold.players.find((p) => p.id === "p2")?.folded).toBe(true);
    expect(afterFold.turnPlayerId).toBe("p3");
  });

  it("auto-resolves the hand when a fold leaves only one active player, paying them the pot", () => {
    const afterRaise = applyEvent(
      handInProgress(),
      event({ type: "bet-placed", playerId: "p2", kind: "raise", amount: 40 }),
    );
    // turno di p3
    const afterP3Fold = applyEvent(
      afterRaise,
      event({ type: "player-folded", playerId: "p3" }),
    );
    // turno di p1: restano attivi solo p1 e p2, il fold di p3 non chiude ancora la mano
    expect(afterP3Fold.phase).toBe("hand-in-progress");

    // turno di p1: fold, resta attivo solo p2 -> vittoria automatica, nessuno showdown
    const afterP1Fold = applyEvent(
      afterP3Fold,
      event({ type: "player-folded", playerId: "p1" }),
    );
    expect(afterP1Fold.phase).toBe("lobby");
    expect(afterP1Fold.pot).toBe(0);
    expect(afterP1Fold.turnPlayerId).toBeNull();
    expect(afterP1Fold.players.find((p) => p.id === "p2")?.stack).toBe(
      STARTING_STACK - 40 + 40,
    );
  });

  it("is a no-op for a player who already folded", () => {
    const afterFold = applyEvent(
      handInProgress(),
      event({ type: "player-folded", playerId: "p2" }),
    );
    const rejected = applyEvent(
      afterFold,
      event({ type: "player-folded", playerId: "p2" }),
    );
    expect(rejected).toEqual(afterFold);
  });
});

describe("applyEvent — hand-won", () => {
  it("pays out the pot to the winner and returns to lobby phase", () => {
    const afterRaise = applyEvent(
      handInProgress(),
      event({ type: "bet-placed", playerId: "p2", kind: "raise", amount: 40 }),
    );
    const afterWin = applyEvent(
      afterRaise,
      event({ type: "hand-won", playerId: "p2", amount: 40 }),
    );
    expect(afterWin.phase).toBe("lobby");
    expect(afterWin.pot).toBe(0);
    expect(afterWin.turnPlayerId).toBeNull();
    expect(afterWin.players.find((p) => p.id === "p2")?.stack).toBe(
      STARTING_STACK - 40 + 40,
    );
  });
});
