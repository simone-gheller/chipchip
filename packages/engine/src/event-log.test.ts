import { describe, expect, it } from "vitest";
import { EventLog } from "./event-log";

describe("EventLog", () => {
  it("dedupes events merged more than once", () => {
    const log = new EventLog("peer-a");
    const joined = log.append({ type: "player-joined", playerId: "p1", name: "Tu", startingStack: 800 });

    log.merge([joined]);
    log.merge([joined]);

    expect(log.getOrderedEvents()).toHaveLength(1);
  });

  it("converges to the same state regardless of merge order", () => {
    // Due dispositivi allo stesso tavolo: A crea la lobby, B si unisce.
    const logA = new EventLog("peer-a");
    const logB = new EventLog("peer-b");

    const aJoined = logA.append({ type: "player-joined", playerId: "p1", name: "Tu", startingStack: 800 });
    const bJoined = logB.append({ type: "player-joined", playerId: "p2", name: "Marco", startingStack: 800 });

    // A riceve l'evento di B prima di generare il proprio prossimo evento,
    // così il suo clock Lamport supera quello di B.
    logA.merge([bJoined]);
    const handStarted = logA.append({
      type: "hand-started",
      dealerId: "p1",
      order: ["p2", "p1"],
    });
    const raise = logA.append({
      type: "bet-placed",
      playerId: "p2",
      kind: "raise",
      amount: 40,
    });

    // B riceve tutto in un ordine diverso rispetto a come A l'ha generato.
    logB.merge([raise, handStarted, aJoined]);

    expect(logB.getOrderedEvents()).toEqual(logA.getOrderedEvents());
    expect(logB.computeState()).toEqual(logA.computeState());

    const finalState = logA.computeState();
    expect(finalState.phase).toBe("hand-in-progress");
    expect(finalState.pot).toBe(40);
    expect(finalState.turnPlayerId).toBe("p1");
  });

  it("replay ignores events left out of order that turn out illegitimate", () => {
    // Un peer prova a piazzare una puntata prima che la mano sia iniziata:
    // l'evento resta nel log ma il replay lo scarta come no-op.
    const log = new EventLog("peer-a");
    log.append({ type: "player-joined", playerId: "p1", name: "Tu", startingStack: 800 });
    log.append({ type: "player-joined", playerId: "p2", name: "Marco", startingStack: 800 });
    log.append({ type: "bet-placed", playerId: "p1", kind: "raise", amount: 40 });

    const state = log.computeState();
    expect(state.phase).toBe("lobby");
    expect(state.pot).toBe(0);
  });
});
