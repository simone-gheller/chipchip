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
const WINNER_ANNOUNCEMENT_MS = 2600;
const FLIGHT_DURATION_MS = 800;
const FLIGHT_CHIP_COLOR = "#f5b400";
const FIREWORK_BURSTS = [20, 50, 80];
const FIREWORK_SPARKS_PER_BURST = 10;

const STREET_LABELS: Record<GameState["street"], string> = {
  preflop: "Pre-flop",
  flop: "Flop",
  turn: "Turn",
  river: "River",
  showdown: "Showdown!",
};

function CornerArrowIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M6 18 L6 10 L14 10"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 7 L14 10 L11 13"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
    () =>
      getLobbyHandoff(lobbyCode) ?? {
        name: "Giocatore",
        startingStack: STARTING_STACK,
        isHost: false,
      },
  );
  const isHost = handoff.isHost;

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
  // (in alto) e il giocatore attualmente inquadrato nel carosello (per
  // animare puntate/vincite quando l'utente sta guardando proprio quel
  // giocatore, incluso se stesso).
  const screenRef = useRef<HTMLDivElement>(null);
  const potRef = useRef<HTMLDivElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const actionBarRef = useRef<HTMLDivElement>(null);

  // La action bar è fissa sul fondo dello schermo: il contenuto sopra deve
  // lasciarle spazio (padding-bottom) pari alla sua altezza reale, che varia
  // (riga di rilancio aperta o no, testo di attesa, ecc.) — misurata invece
  // di stimata, così non serve un numero magico da tenere sincronizzato.
  useEffect(() => {
    const bar = actionBarRef.current;
    const screen = screenRef.current;
    if (!bar || !screen) return;
    const observer = new ResizeObserver(([entry]) => {
      screen.style.setProperty("--action-bar-height", `${entry.contentRect.height}px`);
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  const [flights, setFlights] = useState<Flight[]>([]);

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

  // Ancora DOM dell'attore di un evento (puntata o vincita): il giocatore
  // attualmente inquadrato nel carosello, se coincide con l'attore. Se
  // l'attore non è quello inquadrato non c'è un punto fisso a schermo da
  // cui far partire/arrivare l'animazione.
  function anchorFor(playerId: string): HTMLDivElement | null {
    return playerId === viewedPlayerId ? carouselRef.current : null;
  }

  // Rileva chi ha appena vinto (fine mano, showdown o fold-out) confrontando
  // gli stack prima/dopo, per un breve pulse visivo sul suo seat, e chi ha
  // appena puntato/rilanciato (il pot è cresciuto durante una mano in
  // corso), per animare le chips che volano verso/dal pot.
  const prevStateRef = useRef(state);
  const [winningPlayerId, setWinningPlayerId] = useState<string | null>(null);
  const [winnerAnnouncement, setWinnerAnnouncement] = useState<{
    playerId: string;
    name: string;
    amount: number;
  } | null>(null);
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = state;

    // Puntata/rilancio/call: il pot cresce mentre la mano è ancora in corso.
    if (prev.phase === "hand-in-progress" && state.phase === "hand-in-progress" && state.pot > prev.pot) {
      const lastAction = state.history[state.history.length - 1];
      if (lastAction) addFlight(anchorFor(lastAction.playerId), potRef.current);
    }

    // Fine mano: il pot va al vincitore. Pulse breve sul seat (WIN_FLASH_MS)
    // + popup di annuncio più lungo e visibile a tutti (WINNER_ANNOUNCEMENT_MS),
    // sia per showdown dichiarato sia per vittoria automatica da fold-out.
    if (prev.phase === "hand-in-progress" && state.phase === "lobby") {
      const winner = state.players.find((p) => {
        const before = prev.players.find((pp) => pp.id === p.id);
        return before && p.stack > before.stack;
      });
      if (!winner) return;
      const before = prev.players.find((pp) => pp.id === winner.id)!;

      setWinningPlayerId(winner.id);
      addFlight(potRef.current, anchorFor(winner.id));
      setWinnerAnnouncement({ playerId: winner.id, name: winner.name, amount: winner.stack - before.stack });

      const pulseTimer = setTimeout(() => setWinningPlayerId(null), WIN_FLASH_MS);
      const announceTimer = setTimeout(() => setWinnerAnnouncement(null), WINNER_ANNOUNCEMENT_MS);
      return () => {
        clearTimeout(pulseTimer);
        clearTimeout(announceTimer);
      };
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

  // Azioni di turno: input di rilancio in alto, poi rilancia/call/fold uno
  // accanto all'altro nella stessa riga. Vive nella action bar fissa sul
  // fondo, uguale sia in modalità focus che overview. La "nuova mano" è
  // riservata all'host (flag locale, vedi lobbyHandoff.ts).
  const actionsContent =
    state.phase === "hand-in-progress" ? (
      isYourTurn ? (
        <div className="table-screen__action-rail">
          <input
            type="number"
            className="table-screen__raise-input"
            placeholder={`Rilancia (> ${state.currentBet})`}
            value={raiseAmount}
            onChange={(e) => setRaiseAmount(e.target.value)}
          />
          <div className="table-screen__action-buttons">
            <PrimaryButton variant="primary" onClick={handleRaise}>
              Rilancia
            </PrimaryButton>
            {amountToCall > 0 ? (
              <PrimaryButton variant="secondary" onClick={handleCall}>
                Call {amountToCall}
              </PrimaryButton>
            ) : (
              <PrimaryButton variant="secondary" onClick={handleCheck}>
                Check
              </PrimaryButton>
            )}
            <PrimaryButton variant="danger" onClick={handleFold}>
              Fold
            </PrimaryButton>
          </div>
        </div>
      ) : (
        <p className="table-screen__waiting text-muted">
          In attesa di {state.players.find((p) => p.id === state.turnPlayerId)?.name}…
        </p>
      )
    ) : state.players.length < 2 ? (
      <p className="table-screen__waiting text-muted">In attesa di altri giocatori…</p>
    ) : isHost ? (
      <PrimaryButton variant="primary" onClick={handleNextHand}>
        Nuova mano
      </PrimaryButton>
    ) : (
      <p className="table-screen__waiting text-muted">In attesa che l'host inizi una nuova mano…</p>
    );

  return (
    <div className="screen table-screen" ref={screenRef}>
      <div className="table-screen__header">
        <span className="table-screen__code">{lobbyCode}</span>
        <div className="table-screen__header-actions">
          <button
            type="button"
            className="table-screen__view-toggle"
            onClick={() => setViewMode((m) => (m === "focus" ? "overview" : "focus"))}
          >
            <CornerArrowIcon />
            Tavolo
          </button>
          <PrimaryButton variant="secondary" style={{ width: "auto" }} onClick={() => navigate("/")}>
            Esci
          </PrimaryButton>
        </div>
      </div>

      {state.phase === "hand-in-progress" && (
        <div className="table-screen__street-badge">{STREET_LABELS[state.street]}</div>
      )}

      {viewMode === "focus" && (
        <div className="card table-screen__pot" ref={potRef}>
          <div className="table-screen__pot-label text-muted">Pot</div>
          <ChipStack amount={state.pot} size="xl" />
        </div>
      )}

      {viewMode === "focus" ? (
        <div className="table-screen__carousel-col" ref={carouselRef}>
          <PlayerCarousel
            players={viewPlayers}
            selectedId={viewedPlayerId}
            onPrev={() => cycleViewedPlayer(-1)}
            onNext={() => cycleViewedPlayer(1)}
            isWinning={viewedPlayerId === winningPlayerId}
          />
        </div>
      ) : (
        <TableOverview players={viewPlayers} pot={state.pot} />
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

      {isHost && state.phase === "hand-in-progress" && state.street === "showdown" && (
        <div className="table-screen__showdown-overlay">
          <div className="card table-screen__showdown-modal">
            <h2>Showdown!</h2>
            <p className="table-screen__showdown-subtitle text-muted">Declare the winner</p>
            <div className="table-screen__winner-row">
              <select value={winnerId} onChange={(e) => setWinnerId(e.target.value)}>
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
            <PrimaryButton variant="primary" onClick={handleDeclareWinner}>
              Dichiara vincitore
            </PrimaryButton>
          </div>
        </div>
      )}

      {winnerAnnouncement && (
        <div className="table-screen__winner-popup-overlay" aria-hidden="true">
          <div className="table-screen__winner-popup">
            <div className="table-screen__winner-popup-fireworks">
              {FIREWORK_BURSTS.map((left, burstIdx) => (
                <div
                  key={burstIdx}
                  className="table-screen__winner-popup-burst"
                  style={{ left: `${left}%` } as CSSProperties}
                >
                  {Array.from({ length: FIREWORK_SPARKS_PER_BURST }).map((_, i) => (
                    <span
                      key={i}
                      className="table-screen__winner-popup-spark"
                      style={
                        {
                          "--angle": `${(360 / FIREWORK_SPARKS_PER_BURST) * i}deg`,
                          "--delay": `${burstIdx * 150 + (i % 5) * 40}ms`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </div>
              ))}
            </div>
            {winnerAnnouncement.playerId === myPeerId ? (
              <>
                <h2>Complimenti!</h2>
                <p>Hai vinto il piatto!</p>
              </>
            ) : (
              <>
                <h2>{winnerAnnouncement.name}</h2>
                <p>ha vinto il piatto!</p>
              </>
            )}
            <div className="table-screen__winner-popup-amount">+{winnerAnnouncement.amount}</div>
          </div>
        </div>
      )}

      <HandHistory
        entries={state.history.map((entry) => ({
          playerName: state.players.find((p) => p.id === entry.playerId)?.name ?? entry.playerId,
          type: entry.type,
          amount: entry.amount,
        }))}
      />

      <div className="card table-screen__action-bar" ref={actionBarRef}>
        {actionsContent}
      </div>
    </div>
  );
}
