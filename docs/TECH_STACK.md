# Tech Stack

Motivazione sintetica per ogni scelta. Per il ragionamento completo vedi `ARCHITECTURE.md`.

## Frontend

- **React + Vite**: combinazione con più esempi/documentazione per lo scenario React + Capacitor + WebRTC. Vite per dev veloce e per `vite-plugin-pwa`.
- **vite-plugin-pwa**: genera manifest e service worker per l'installabilità ("aggiungi a home") senza configurazione manuale.
- **TypeScript**: consigliato in particolare per il modulo dell'event log/reducer (molti tipi di evento, la validazione al replay beneficia dei tipi).
- **Stato**: `useReducer` locale o Zustand per stato globale leggero. Niente Redux: il reducer sul log di eventi già riusa lo stesso pattern mentale, non serve altra infrastruttura.

## Wrapper nativo (store)

- **Capacitor**: impacchetta la stessa codebase web in binari iOS/Android. Non è un'alternativa a React, è un layer diverso dello stack (packaging/distribuzione, non UI) — vedi `ARCHITECTURE.md` per il confronto con React Native.

## QR code

- Generazione (lato host): libreria JS pura, es. `qrcode` — nessun server coinvolto.
- Scansione (lato giocatore): libreria che funziona identica sia in browser puro che nella webview di Capacitor (es. `html5-qrcode` o `qr-scanner`), per avere un solo percorso di codice invece di uno nativo e uno web. Inserimento manuale del codice a 5-6 caratteri sempre disponibile come fallback.

## Trasporto P2P

- **WebRTC data channel**, mesh completa tra i peer.
- **simple-peer** (valutare) per ridurre il boilerplate su `RTCPeerConnection` (rinegoziazione, trickle ICE) — non sostituisce il signaling, quello resta scritto a mano. In alternativa `RTCPeerConnection` nativo se si preferisce scrivere tutto.
- **Signaling server**: Node.js + libreria `ws`, scritto a mano (è la parte con valore didattico specifico all'app).
- **coturn**: implementazione TURN/STUN matura e testata, non reimplementata da zero (vedi motivazione di sicurezza in `ARCHITECTURE.md`). Fa da STUN e TURN con lo stesso processo.

## Persistenza locale

- **idb** o **Dexie.js**: wrapper leggeri su IndexedDB, per salvare il log di eventi su ogni dispositivo. Il log/CRDT stesso è scritto a mano (Lamport clock + reducer), non si usano librerie CRDT pronte (Yjs/Automerge) perché è la parte che si vuole costruire per capire il problema fino in fondo.

## Infrastruttura self-hosted

- **Un solo VPS piccolo** — Oracle Cloud Free Tier consigliato (gratis entro limiti generosi, sufficiente per questo volume). Ospita in un unico box:
  - il processo Node del signaling server (`ws`)
  - coturn (STUN + TURN)
  - un piccolo endpoint HTTP (Express) per ricevere il webhook di Stripe

  Un solo box da amministrare invece di più servizi separati.

## Backend gestito

- **Firebase Auth**: login anonimo + upgrade opzionale a account permanente. Scelto invece di un'implementazione custom perché un bug in auth ha conseguenze di sicurezza reali (credenziali/dati esposti), diversamente da un bug nel TURN o nel signaling.
- **Firestore**: documento `users/{uid}` per l'entitlement premium (scritto solo lato server) e riepilogo di fine serata per account premium. Volume bassissimo, tier gratuito ampiamente sufficiente.

## Pagamento

- **Stripe Checkout**: pagina di pagamento ospitata, aperta via redirect al browser di sistema — mai un flusso di acquisto nativo dentro l'app (evita la commissione Apple/Google del 15-30% e la complessità di integrare IAP su più piattaforme). Zero PCI compliance sulle nostre spalle.
- Verifica del pagamento tramite webhook Stripe → endpoint sul VPS → scrittura `premium: true` su Firestore via Firebase Admin SDK.

## Cosa NON reinventare (riepilogo)

Anche in un progetto pensato come esercizio "fatto in casa", queste parti restano su librerie/servizi maturi perché il rischio (sicurezza, superficie di manutenzione) supera il valore didattico:
- TURN (coturn)
- Autenticazione (Firebase Auth)
- Validazione pagamenti (Stripe)

Le parti scritte da zero, dove sta il valore didattico specifico di questo progetto:
- Signaling server
- Log di eventi / Lamport clock / reducer deterministico
- Orchestrazione WebRTC lato client (mesh, join/leave, catch-up)
