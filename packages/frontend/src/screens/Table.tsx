import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { STARTING_STACK } from "@chipchip/engine";
import type { GameState, Player as EnginePlayer } from "@chipchip/engine";
import PrimaryButton from "../components/PrimaryButton";
import PlayerSeat from "../components/PlayerSeat";
import { useGameLog } from "../hooks/useGameLog";
import { useLobbyMesh } from "../hooks/useLobbyMesh";
import { getLocalPeerId } from "../identity";
import { getLobbyHandoff } from "../lobbyHandoff";
import type { Player as ViewPlayer } from "../types";
import "./Table.css";

function toViewPlayer(player: EnginePlayer, state: GameState): ViewPlayer {
  return {
    id: player.id,
    name: player.name,
    stack: player.stack,
    folded: player.folded,
    isTurn: state.turnPlayerId === player.id,
    isDealer: state.dealerId === player.id,
  };
}

function rotateOrderForNextHand(state: GameState): {
  dealerId: string;
  order: string[];
} {
  const ids = state.players.map((p) => p.id);
  const currentIdx = state.dealerId ? ids.indexOf(state.dealerId) : -1;
  const nextDealerIdx = (currentIdx + 1 + ids.length) % ids.length;
  const dealerId = ids[nextDealerIdx];
  const order = [...ids.slice(nextDealerIdx), ...ids.slice(0, nextDealerIdx)];
  return { dealerId, order };
}

export default function Table() {
  const navigate = useNavigate();
  const { lobbyCode = "" } = useParams<{ lobbyCode: string }>();
  const [myPeerId] = useState(() => getLocalPeerId());
  const [handoff] = useState(
    () => getLobbyHandoff(lobbyCode) ?? { name: "Giocatore", startingStack: STARTING_STACK },
  );

  const { state, dispatch: dispatchLocal, mergeRemote, getAllEvents, ready } = useGameLog(lobbyCode);
  const { broadcast } = useLobbyMesh(lobbyCode, myPeerId, handoff.name, {
    onRemoteEvents: mergeRemote,
    getSyncEvents: getAllEvents,
    enabled: true,
  });

  const joinedRef = useRef(false);
  const [raiseAmount, setRaiseAmount] = useState("");
  const [winnerId, setWinnerId] = useState(myPeerId);
  const [winAmount, setWinAmount] = useState("");

  function dispatch(input: Parameters<typeof dispatchLocal>[0]) {
    const event = dispatchLocal(input);
    broadcast(event);
  }

  // Ci registriamo nel log condiviso solo la prima volta che non ci troviamo
  // già tra i giocatori (es. un refresh non deve farci "entrare" di nuovo).
  useEffect(() => {
    if (!ready || joinedRef.current) return;
    if (state.players.some((p) => p.id === myPeerId)) {
      joinedRef.current = true;
      return;
    }
    joinedRef.current = true;
    dispatch({
      type: "player-joined",
      playerId: myPeerId,
      name: handoff.name,
      startingStack: handoff.startingStack,
    });
  }, [ready, state.players.length, myPeerId]);

  if (!ready) {
    return (
      <div className="screen table-screen">
        <p className="text-muted">Carico il tavolo…</p>
      </div>
    );
  }

  const isYourTurn = state.turnPlayerId === myPeerId;
  const activePlayers = state.players.filter((p) => !p.folded);

  function handleFold() {
    dispatch({ type: "player-folded", playerId: myPeerId });
  }

  function handleCheck() {
    dispatch({ type: "bet-placed", playerId: myPeerId, kind: "check", amount: 0 });
  }

  function handleCall() {
    dispatch({
      type: "bet-placed",
      playerId: myPeerId,
      kind: "call",
      amount: state.currentBet,
    });
  }

  function handleRaise() {
    const amount = Number(raiseAmount);
    if (!amount) return;
    dispatch({ type: "bet-placed", playerId: myPeerId, kind: "raise", amount });
    setRaiseAmount("");
  }

  function handleDeclareWinner() {
    const amount = Number(winAmount);
    if (!amount) return;
    dispatch({ type: "hand-won", playerId: winnerId, amount });
    setWinAmount("");
  }

  function handleNextHand() {
    const { dealerId, order } = rotateOrderForNextHand(state);
    dispatch({ type: "hand-started", dealerId, order });
  }

  return (
    <div className="screen table-screen">
      <div className="table-screen__header">
        <span className="table-screen__code">{lobbyCode}</span>
        <PrimaryButton variant="secondary" style={{ width: "auto" }} onClick={() => navigate("/")}>
          Pausa
        </PrimaryButton>
      </div>

      <div className="table-screen__seats">
        {state.players.map((player) => (
          <PlayerSeat key={player.id} player={toViewPlayer(player, state)} />
        ))}
      </div>

      <div className="card table-screen__pot">
        <div className="table-screen__pot-label text-muted">Pot</div>
        <div className="table-screen__pot-amount">{state.pot}</div>
      </div>

      {state.phase === "hand-in-progress" ? (
        isYourTurn ? (
          <div className="btn-block-group">
            <div className="table-screen__actions">
              <PrimaryButton variant="danger" onClick={handleFold}>
                Fold
              </PrimaryButton>
              {state.currentBet > 0 ? (
                <PrimaryButton variant="primary" onClick={handleCall}>
                  Call {state.currentBet}
                </PrimaryButton>
              ) : (
                <PrimaryButton variant="primary" onClick={handleCheck}>
                  Check
                </PrimaryButton>
              )}
            </div>
            <div className="table-screen__raise-row">
              <input
                type="number"
                placeholder={`Rilancia (> ${state.currentBet})`}
                value={raiseAmount}
                onChange={(e) => setRaiseAmount(e.target.value)}
              />
              <PrimaryButton
                variant="secondary"
                style={{ width: "auto" }}
                onClick={handleRaise}
              >
                Rilancia
              </PrimaryButton>
            </div>
          </div>
        ) : (
          <p className="table-screen__waiting text-muted">
            In attesa di {state.players.find((p) => p.id === state.turnPlayerId)?.name}…
          </p>
        )
      ) : state.players.length >= 2 ? (
        <PrimaryButton variant="primary" onClick={handleNextHand}>
          Nuova mano
        </PrimaryButton>
      ) : (
        <p className="table-screen__waiting text-muted">In attesa di altri giocatori…</p>
      )}

      {state.phase === "hand-in-progress" && (
        <div className="card table-screen__winner">
          <h2>Chi ha vinto?</h2>
          <div className="table-screen__winner-row">
            <select
              value={winnerId}
              onChange={(e) => setWinnerId(e.target.value)}
            >
              {activePlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Importo"
              value={winAmount}
              onChange={(e) => setWinAmount(e.target.value)}
            />
          </div>
          <PrimaryButton variant="secondary" onClick={handleDeclareWinner}>
            Chiudi mano
          </PrimaryButton>
        </div>
      )}

      <div className="table-screen__history">
        <h2>Storico mano</h2>
        {state.history.map((entry, i) => (
          <div key={i} className="table-screen__history-item">
            <span>{state.players.find((p) => p.id === entry.playerId)?.name ?? entry.playerId}</span>
            <span className="text-muted">
              {entry.type === "fold" && "si è ritirato"}
              {entry.type === "call" && `ha pareggiato ${entry.amount}`}
              {entry.type === "raise" && `ha rilanciato a ${entry.amount}`}
              {entry.type === "check" && "check"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
