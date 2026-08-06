import { openDB, type IDBPDatabase } from "idb";
import type { GameEvent } from "@chipchip/engine";

const DB_VERSION = 1;
const STORE_NAME = "events";

/**
 * Un database IndexedDB per lobby (non uno condiviso con filtro): rende
 * banale isolare/ripulire il log di serate passate senza query composte.
 * Stessa API in browser e dentro la WebView di Capacitor — vedi discussione
 * su persistenza locale in ARCHITECTURE.md.
 */
function dbNameFor(lobbyCode: string): string {
  return `chipchip-events-${lobbyCode}`;
}

// Una sola connessione per lobby, riusata da load/save: aprirne una nuova
// ad ogni chiamata senza mai chiuderla accumula connessioni ed è proprio
// quello che fa restare "blocked" un futuro deleteDatabase (es. in test).
const openConnections = new Map<string, Promise<IDBPDatabase>>();

function openLobbyDb(lobbyCode: string): Promise<IDBPDatabase> {
  let connection = openConnections.get(lobbyCode);
  if (!connection) {
    connection = openDB(dbNameFor(lobbyCode), DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      },
    });
    openConnections.set(lobbyCode, connection);
  }
  return connection;
}

export async function loadEvents(lobbyCode: string): Promise<GameEvent[]> {
  const db = await openLobbyDb(lobbyCode);
  return db.getAll(STORE_NAME);
}

export async function saveEvents(
  lobbyCode: string,
  events: GameEvent[],
): Promise<void> {
  if (events.length === 0) return;
  const db = await openLobbyDb(lobbyCode);
  const tx = db.transaction(STORE_NAME, "readwrite");
  await Promise.all([...events.map((event) => tx.store.put(event)), tx.done]);
}
