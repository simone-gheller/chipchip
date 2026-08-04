import { WebSocketServer, WebSocket, type RawData } from "ws";

/**
 * Signaling server stateless: tiene solo, in memoria, una mappa
 * lobbyCode -> peer connessi durante l'handshake WebRTC (offer/answer/ICE).
 * Nessuno stato di gioco transita da qui. Vedi ARCHITECTURE.md — "Signaling
 * (fatto in casa)".
 */

const PORT = Number(process.env.PORT) || 8787;

type ClientMessage =
  | { type: "join"; lobbyCode: string; peerId: string; name: string }
  | { type: "signal"; toPeerId: string; payload: unknown };

type ServerMessage =
  | { type: "roster"; peers: { peerId: string; name: string }[] }
  | { type: "peer-joined"; peerId: string; name: string }
  | { type: "peer-left"; peerId: string }
  | { type: "signal"; fromPeerId: string; payload: unknown };

interface ConnectedPeer {
  ws: WebSocket;
  peerId: string;
  name: string;
}

const lobbies = new Map<string, Map<string, ConnectedPeer>>();

function send(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function parseMessage(raw: RawData): ClientMessage | null {
  try {
    return JSON.parse(raw.toString());
  } catch {
    return null;
  }
}

const wss = new WebSocketServer({ port: PORT });

wss.on("connection", (ws) => {
  let lobbyCode: string | null = null;
  let peerId: string | null = null;

  ws.on("message", (raw) => {
    const message = parseMessage(raw);
    if (!message) return;

    if (message.type === "join") {
      if (!message.lobbyCode || !message.peerId) return;
      lobbyCode = message.lobbyCode;
      peerId = message.peerId;

      let room = lobbies.get(lobbyCode);
      if (!room) {
        room = new Map();
        lobbies.set(lobbyCode, room);
      }

      const roster = [...room.values()].map((p) => ({
        peerId: p.peerId,
        name: p.name,
      }));
      room.set(peerId, { ws, peerId, name: message.name });

      send(ws, { type: "roster", peers: roster });
      for (const peer of room.values()) {
        if (peer.peerId !== peerId) {
          send(peer.ws, { type: "peer-joined", peerId, name: message.name });
        }
      }
      return;
    }

    if (message.type === "signal") {
      if (!lobbyCode || !peerId) return;
      const room = lobbies.get(lobbyCode);
      const target = room?.get(message.toPeerId);
      if (target) {
        send(target.ws, { type: "signal", fromPeerId: peerId, payload: message.payload });
      }
    }
  });

  ws.on("close", () => {
    if (!lobbyCode || !peerId) return;
    const room = lobbies.get(lobbyCode);
    if (!room) return;

    room.delete(peerId);
    for (const peer of room.values()) {
      send(peer.ws, { type: "peer-left", peerId: peerId! });
    }
    if (room.size === 0) {
      lobbies.delete(lobbyCode);
    }
  });
});

console.log(`chipchip signaling server in ascolto su :${PORT}`);
