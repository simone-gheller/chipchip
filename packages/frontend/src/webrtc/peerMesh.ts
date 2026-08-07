import SimplePeer from "simple-peer";
import type { GameEvent } from "@chipchip/engine";
import type { RosterPeer, SignalingClient } from "./signalingClient";

/**
 * Mesh WebRTC full-mesh tra i peer della lobby (vedi ARCHITECTURE.md —
 * "Trasporto: WebRTC in mesh completa"). Il signaling server relaya solo
 * offer/answer/ICE opachi; qui dentro viaggiano gli eventi veri del log.
 */

type MeshMessage =
  | { kind: "sync"; events: GameEvent[] }
  | { kind: "event"; event: GameEvent };

const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];

export interface PeerMeshOptions {
  signaling: SignalingClient;
  onRemoteEvents: (events: GameEvent[]) => void;
  /** Log locale completo, inviato in blocco a un peer appena connesso (catch-up). */
  getSyncEvents: () => GameEvent[];
  onConnectedPeersChanged?: (peerIds: string[]) => void;
}

export interface PeerMesh {
  broadcast(event: GameEvent): void;
  destroy(): void;
}

export function createPeerMesh(options: PeerMeshOptions): PeerMesh {
  const { signaling, onRemoteEvents, getSyncEvents, onConnectedPeersChanged } = options;
  const peers = new Map<string, SimplePeer.Instance>();
  const connected = new Set<string>();

  function notifyConnectedPeers(): void {
    onConnectedPeersChanged?.([...connected]);
  }

  function wirePeer(remotePeerId: string, peer: SimplePeer.Instance): void {
    peer.on("signal", (payload) => {
      signaling.sendSignal(remotePeerId, payload);
    });

    peer.on("connect", () => {
      connected.add(remotePeerId);
      notifyConnectedPeers();
      const message: MeshMessage = { kind: "sync", events: getSyncEvents() };
      peer.send(JSON.stringify(message));
    });

    peer.on("data", (raw) => {
      let message: MeshMessage;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (message.kind === "sync") {
        onRemoteEvents(message.events);
      } else if (message.kind === "event") {
        onRemoteEvents([message.event]);
      }
    });

    const cleanup = (): void => {
      peers.delete(remotePeerId);
      connected.delete(remotePeerId);
      notifyConnectedPeers();
    };
    peer.on("close", cleanup);
    peer.on("error", cleanup);
  }

  function connectToPeer(remotePeerId: string, initiator: boolean): SimplePeer.Instance {
    const existing = peers.get(remotePeerId);
    if (existing) return existing;

    const peer = new SimplePeer({
      initiator,
      trickle: true,
      config: { iceServers: ICE_SERVERS },
    });
    peers.set(remotePeerId, peer);
    wirePeer(remotePeerId, peer);
    return peer;
  }

  signaling.onRoster((existingPeers: RosterPeer[]) => {
    // Chi si unisce per ultimo apre la connessione verso ognuno dei peer già
    // presenti: evita che entrambi i lati offrano contemporaneamente.
    for (const peer of existingPeers) {
      connectToPeer(peer.peerId, true);
    }
  });

  signaling.onPeerLeft((remotePeerId) => {
    peers.get(remotePeerId)?.destroy();
    peers.delete(remotePeerId);
    connected.delete(remotePeerId);
    notifyConnectedPeers();
  });

  signaling.onSignal((fromPeerId, payload) => {
    const peer = connectToPeer(fromPeerId, false);
    peer.signal(payload as SimplePeer.SignalData);
  });

  return {
    broadcast(event) {
      const message: MeshMessage = { kind: "event", event };
      const raw = JSON.stringify(message);
      for (const remotePeerId of connected) {
        peers.get(remotePeerId)?.send(raw);
      }
    },
    destroy() {
      for (const peer of peers.values()) peer.destroy();
      peers.clear();
      connected.clear();
    },
  };
}
