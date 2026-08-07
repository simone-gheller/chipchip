/**
 * Client verso il signaling server (vedi packages/signaling-server): scambia
 * solo roster e payload SDP/ICE opachi, mai stato di gioco.
 */

export interface RosterPeer {
  peerId: string;
  name: string;
}

type ServerMessage =
  | { type: "roster"; peers: RosterPeer[] }
  | { type: "peer-joined"; peerId: string; name: string }
  | { type: "peer-left"; peerId: string }
  | { type: "signal"; fromPeerId: string; payload: unknown };

export interface SignalingClient {
  onRoster(cb: (peers: RosterPeer[]) => void): void;
  onPeerJoined(cb: (peer: RosterPeer) => void): void;
  onPeerLeft(cb: (peerId: string) => void): void;
  onSignal(cb: (fromPeerId: string, payload: unknown) => void): void;
  sendSignal(toPeerId: string, payload: unknown): void;
  close(): void;
}

export function createSignalingClient(
  url: string,
  lobbyCode: string,
  peerId: string,
  name: string,
): SignalingClient {
  const ws = new WebSocket(url);

  let onRosterCb: ((peers: RosterPeer[]) => void) | null = null;
  let onPeerJoinedCb: ((peer: RosterPeer) => void) | null = null;
  let onPeerLeftCb: ((peerId: string) => void) | null = null;
  let onSignalCb: ((fromPeerId: string, payload: unknown) => void) | null = null;

  ws.addEventListener("open", () => {
    ws.send(JSON.stringify({ type: "join", lobbyCode, peerId, name }));
  });

  ws.addEventListener("message", (event) => {
    let message: ServerMessage;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }

    switch (message.type) {
      case "roster":
        onRosterCb?.(message.peers);
        break;
      case "peer-joined":
        onPeerJoinedCb?.({ peerId: message.peerId, name: message.name });
        break;
      case "peer-left":
        onPeerLeftCb?.(message.peerId);
        break;
      case "signal":
        onSignalCb?.(message.fromPeerId, message.payload);
        break;
    }
  });

  return {
    onRoster(cb) {
      onRosterCb = cb;
    },
    onPeerJoined(cb) {
      onPeerJoinedCb = cb;
    },
    onPeerLeft(cb) {
      onPeerLeftCb = cb;
    },
    onSignal(cb) {
      onSignalCb = cb;
    },
    sendSignal(toPeerId, payload) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "signal", toPeerId, payload }));
      }
    },
    close() {
      ws.close();
    },
  };
}
