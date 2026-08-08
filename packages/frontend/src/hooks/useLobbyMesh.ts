import { useEffect, useRef, useState } from "react";
import type { GameEvent } from "@chipchip/engine";
import { SIGNALING_URL } from "../config";
import { createSignalingClient } from "../webrtc/signalingClient";
import { createPeerMesh, type PeerMesh } from "../webrtc/peerMesh";

interface UseLobbyMeshOptions {
  onRemoteEvents: (events: GameEvent[]) => void;
  getSyncEvents: () => GameEvent[];
  /** Non connettersi finché non sappiamo ancora chi siamo (es. nome non inserito). */
  enabled: boolean;
}

interface UseLobbyMeshResult {
  broadcast: (event: GameEvent) => void;
  connectedPeerIds: string[];
}

/**
 * Monta/smonta signaling + mesh WebRTC per la lobby corrente. Ogni volta che
 * il componente si riconnette (nuovo mount, refresh) rifà da capo
 * l'handshake e la sync completa — coerente con la resilienza leaderless
 * descritta in ARCHITECTURE.md.
 */
export function useLobbyMesh(
  lobbyCode: string,
  peerId: string,
  name: string,
  { onRemoteEvents, getSyncEvents, enabled }: UseLobbyMeshOptions,
): UseLobbyMeshResult {
  const meshRef = useRef<PeerMesh | null>(null);
  const [connectedPeerIds, setConnectedPeerIds] = useState<string[]>([]);

  useEffect(() => {
    if (!enabled) return;

    const signaling = createSignalingClient(SIGNALING_URL, lobbyCode, peerId, name);
    const mesh = createPeerMesh({
      signaling,
      onRemoteEvents,
      getSyncEvents,
      onConnectedPeersChanged: setConnectedPeerIds,
    });
    meshRef.current = mesh;

    return () => {
      mesh.destroy();
      signaling.close();
      meshRef.current = null;
      setConnectedPeerIds([]);
    };
  }, [lobbyCode, peerId, name, enabled]);

  return {
    broadcast: (event) => meshRef.current?.broadcast(event),
    connectedPeerIds,
  };
}
