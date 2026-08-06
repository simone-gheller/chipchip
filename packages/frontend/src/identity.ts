const STORAGE_KEY = "chipchip:peerId";

/**
 * Identità del dispositivo, usata solo come spareggio nel Lamport clock
 * (vedi ARCHITECTURE.md — "Ordinamento"). Non è l'identità del giocatore:
 * un'installazione nuova (es. da browser ad app da store) ne genera una
 * diversa, il rientro in lobby avviene tramite il codice/QR come un
 * qualsiasi altro dispositivo che si ricollega.
 */
export function getLocalPeerId(): string {
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}
