import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { STARTING_STACK } from "@chipchip/engine";
import type { GameState, Player as EnginePlayer } from "@chipchip/engine";
import PrimaryButton from "../components/PrimaryButton";
import PlayerCarousel from "../components/PlayerCarousel";
import TableOverview from "../components/TableOverview";
import ChipStack from "../components/ChipStack";
import ChipTower from "../components/ChipTower";
import HandHistory from "../components/HandHistory";
import { useGameLog } from "../hooks/useGameLog";
import { useLobbyMesh } from "../hooks/useLobbyMesh";
import { getLocalPeerId } from "../identity";
import { getLobbyHandoff } from "../lobbyHandoff";
import type { Player as ViewPlayer } from "../types";
import "./Table.css";

const WIN_FLASH_MS = 1600;
const FLIGHT_DURATION_MS = 800;
const FLIGHT_CHIP_COLOR = "#f5b400";

interface Flight {
  id: string;
  fromTop: number;
  fromLeft: number;
  toTop: number;
  toLeft: number;
}

function toViewPlayer(player: EnginePlayer, state: GameState): ViewPlayer {
  return {
    id: player.id,
    name: player.name,
    stack: player.stack,
    folded: player.folded,
    isTurn: state.turnPlayerId === player.id,
    isDealer: state.dealerId === player.id,
    isSmallBlind: state.smallBlindId === player.id,
    isBigBlind: state.bigBlindId === player.id,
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
  const [viewMode, setViewMode] = useState<"focus" | "overview">("focus");
  const [viewedPlayerId, setViewedPlayerId] = useState<string | null>(null);

  // Ancore DOM usate per far "volare" le chips tra pot e giocatore: il pot
  // (in alto), lo stack dell'utente (in basso) e il giocatore attualmente
  // inquadrato nel carosello (per animare anche le puntate/vincite altrui,
  // quando l'utente sta guardando proprio quel giocatore).
  const screenRef = useRef<HTMLDivElement>(null);
  const potRef = useRef<HTMLDivElement>(null);
  const myStackRef = useRef<HTMLDivElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);

  const [flights, setFlights] = useState<Flight[]>([]);
  const [celebrateAmount, setCelebrateAmount] = useState<number | null>(null);

  function addFlight(from: HTMLDivElement | null, to: HTMLDivElement | null) {
    const screen = screenRef.current;
    if (!screen || !from || !to) return;
    const screenRect = screen.getBoundingClientRect();
    const fromRect = from.getBoundingClientRect();
    const toRect = to.getBoundingClientRect();
    const flight: Flight = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      fromTop: fromRect.top - screenRect.top + fromRect.height / 2,
      fromLeft: fromRect.left - screenRect.left + fromRect.width / 2,
      toTop: toRect.top - screenRect.top + toRect.height / 2,
      toLeft: toRect.left - screenRect.left + toRect.width / 2,
    };
    setFlights((f) => [...f, flight]);
    setTimeout(() => {
      setFlights((f) => f.filter((fl) => fl.id !== flight.id));
    }, FLIGHT_DURATION_MS);
  }

  // Ancora DOM dell'attore di un evento (puntata o vincita): l'utente
  // stesso (in basso) o, se coincide, il giocatore inquadrato nel
  // carosello. Se l'attore non è né l'uno né l'altro non c'è un punto
  // fisso a schermo da cui far partire/arrivare l'animazione.
  function anchorFor(playerId: string): HTMLDivElement | null {
    if (playerId === myPeerId) return myStackRef.current;
    if (playerId === viewedPlayerId) return carouselRef.current;
    return null;
  }

  // Rileva chi ha appena vinto (fine mano, showdown o fold-out) confrontando
  // gli stack prima/dopo, per un breve pulse visivo sul suo seat, e chi ha
  // appena puntato/rilanciato (il pot è cresciuto durante una mano in
  // corso), per animare le chips che volano verso/dal pot.
  const prevStateRef = useRef(state);
  const [winningPlayerId, setWinningPlayerId] = useState<string | null>(null);
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = state;

    // Puntata/rilancio/call: il pot cresce mentre la mano è ancora in corso.
    if (prev.phase === "hand-in-progress" && state.phase === "hand-in-progress" && state.pot > prev.pot) {
      const lastAction = state.history[state.history.length - 1];
      if (lastAction) addFlight(anchorFor(lastAction.playerId), potRef.current);
    }

    // Fine mano: il pot va al vincitore.
    if (prev.phase === "hand-in-progress" && state.phase === "lobby") {
      const winner = state.players.find((p) => {
        const before = prev.players.find((pp) => pp.id === p.id);
        return before && p.stack > before.stack;
      });
      if (!winner) return;

      const before = prev.players.find((pp) => pp.id === winner.id);
      const amount = before ? winner.stack - before.stack : 0;

      setWinningPlayerId(winner.id);
      addFlight(potRef.current, anchorFor(winner.id));
      if (winner.id === myPeerId) setCelebrateAmount(amount);

      const timer = setTimeout(() => {
        setWinningPlayerId(null);
        setCelebrateAmount(null);
      }, WIN_FLASH_MS);
      return () => clearTimeout(timer);
    }
  }, [state]);

  // Il carosello segue di default chi ha il turno; una volta che l'utente
  // sceglie manualmente qualcuno con le frecce non lo forziamo più a
  // seguire il turno, solo se il giocatore selezionato sparisce (es. lascia
  // il tavolo) torniamo a un default sensato.
  useEffect(() => {
    if (viewedPlayerId !== null && state.players.some((p) => p.id === viewedPlayerId)) return;
    if (state.players.length === 0) return;
    setViewedPlayerId(state.turnPlayerId ?? state.players[0].id);
  }, [state.players, state.turnPlayerId, viewedPlayerId]);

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
  const myCommitted = state.players.find((p) => p.id === myPeerId)?.committed ?? 0;
  const amountToCall = state.currentBet - myCommitted;
  const viewPlayers = state.players.map((p) => toViewPlayer(p, state));

  function cycleViewedPlayer(direction: 1 | -1) {
    if (!viewedPlayerId) return;
    const ids = state.players.map((p) => p.id);
    const idx = ids.indexOf(viewedPlayerId);
    if (idx === -1) return;
    setViewedPlayerId(ids[(idx + direction + ids.length) % ids.length]);
  }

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
      amount: amountToCall,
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

  const myStack = state.players.find((p) => p.id === myPeerId)?.stack ?? 0;

  // Azioni di turno: rilancio (input + bottone) in alto, call/check sotto,
  // fold come link testuale in fondo — stesso ordine del mockup di
  // riferimento. Usato sia nel rail affiancato al carosello (focus) sia,
  // da solo, sotto la vista d'insieme (overview).
  const actionsContent =
    state.phase === "hand-in-progress" ? (
      isYourTurn ? (
        <div className="table-screen__action-rail">
          <div className="table-screen__raise-row table-screen__raise-row--rail">
            <input
              type="number"
              placeholder={`Rilancia (> ${state.currentBet})`}
              value={raiseAmount}
              onChange={(e) => setRaiseAmount(e.target.value)}
            />
            <PrimaryButton variant="primary" onClick={handleRaise}>
              Rilancia
            </PrimaryButton>
          </div>
          {amountToCall > 0 ? (
            <PrimaryButton variant="secondary" onClick={handleCall}>
              Call {amountToCall}
            </PrimaryButton>
          ) : (
            <PrimaryButton variant="secondary" onClick={handleCheck}>
              Check
            </PrimaryButton>
          )}
          <button type="button" className="table-screen__fold-link" onClick={handleFold}>
            Fold
          </button>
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
    );

  return (
    <div className="screen table-screen" ref={screenRef}>
      <div className="table-screen__header">
        <span className="table-screen__code">{lobbyCode}</span>
        <PrimaryButton variant="secondary" style={{ width: "auto" }} onClick={() => navigate("/")}>
          Esci
        </PrimaryButton>
      </div>

      {viewMode === "focus" && (
        <div className="card table-screen__pot" ref={potRef}>
          <div className="table-screen__pot-label text-muted">Pot</div>
          <ChipStack amount={state.pot} size="xl" />
        </div>
      )}

      <button
        type="button"
        className="table-screen__view-toggle"
        onClick={() => setViewMode((m) => (m === "focus" ? "overview" : "focus"))}
      >
        {viewMode === "focus" ? "Vedi tutto il tavolo ⤢" : "Torna al singolo giocatore ⤡"}
      </button>

      {viewMode === "focus" ? (
        <div className="table-screen__mid">
          <div className="table-screen__carousel-col" ref={carouselRef}>
            <PlayerCarousel
              players={viewPlayers}
              selectedId={viewedPlayerId}
              onPrev={() => cycleViewedPlayer(-1)}
              onNext={() => cycleViewedPlayer(1)}
              isWinning={viewedPlayerId === winningPlayerId}
            />
          </div>
          <div className="table-screen__mid-actions">{actionsContent}</div>
        </div>
      ) : (
        <>
          <TableOverview players={viewPlayers} pot={state.pot} />
          <div className="table-screen__mid-actions table-screen__mid-actions--standalone">
            {actionsContent}
          </div>
        </>
      )}

      {flights.length > 0 && (
        <div className="table-screen__flights" aria-hidden="true">
          {flights.map((f) => (
            <div
              key={f.id}
              className="chip-flight"
              style={
                {
                  "--fly-from-top": `${f.fromTop}px`,
                  "--fly-from-left": `${f.fromLeft}px`,
                  "--fly-to-top": `${f.toTop}px`,
                  "--fly-to-left": `${f.toLeft}px`,
                } as CSSProperties
              }
            >
              <ChipTower count={4} color={FLIGHT_CHIP_COLOR} size={16} />
            </div>
          ))}
        </div>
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

      <div className="table-screen__my-stack-wrap">
        <div
          className={`card table-screen__my-stack${celebrateAmount !== null ? " table-screen__my-stack--winning" : ""}`}
          ref={myStackRef}
        >
          <div className="table-screen__pot-label text-muted">Le tue chips</div>
          <ChipStack amount={myStack} size="xl" />
        </div>
        {celebrateAmount !== null && (
          <div className="table-screen__celebration" aria-hidden="true">
            +{celebrateAmount}
          </div>
        )}
      </div>

      <HandHistory
        entries={state.history.map((entry) => ({
          playerName: state.players.find((p) => p.id === entry.playerId)?.name ?? entry.playerId,
          type: entry.type,
          amount: entry.amount,
        }))}
      />
    </div>
  );
}
