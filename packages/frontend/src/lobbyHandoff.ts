// Passa nome e chip iniziali dalle schermate Crea/Entra lobby al Tavolo,
// senza introdurre uno store globale per un singolo valore effimero.
const KEY_PREFIX = "chipchip:lobbyHandoff:";

export interface LobbyHandoff {
  name: string;
  startingStack: number;
  /** true solo sul device di chi ha creato la lobby — flag locale, nessuna negoziazione tra peer. */
  isHost: boolean;
}

export function setLobbyHandoff(lobbyCode: string, handoff: LobbyHandoff): void {
  sessionStorage.setItem(KEY_PREFIX + lobbyCode, JSON.stringify(handoff));
}

export function getLobbyHandoff(lobbyCode: string): LobbyHandoff | null {
  const raw = sessionStorage.getItem(KEY_PREFIX + lobbyCode);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LobbyHandoff;
  } catch {
    return null;
  }
}
