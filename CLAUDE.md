# chipchip — Poker Night Tracker

App per smartphone (browser/PWA + store) per tracciare stack, puntate e vincite in una partita di poker tra amici. Architettura P2P (WebRTC), nessun server centrale per lo stato di gioco.

Documenti di riferimento (letti prima di scrivere codice o proporre modifiche architetturali):

- `docs/PRODUCT.md` — cosa fa l'app, flussi utente, monetizzazione
- `docs/ARCHITECTURE.md` — architettura P2P, modello dei dati (event log), risoluzione conflitti, perché certe alternative sono state scartate
- `docs/TECH_STACK.md` — librerie e servizi scelti per ogni layer, con motivazione
- `poker_app_webrtc_stun_turn_sequence.html` — diagrammi di sequenza del flusso di connessione (scenario STUN e scenario fallback TURN)

## Regole ferme (già decise, non riaprire senza motivo nuovo)

Queste scelte sono state valutate e scartate consapevolmente. Se sembra esserci un modo più semplice, molto probabilmente è già stato considerato — vedi la tabella "Alternative scartate" in `ARCHITECTURE.md` prima di riproporle.

1. **Nessun server centrale per lo stato di gioco.** Stack, puntate e turno vivono nel log di eventi P2P, mai in un database condiviso.
2. **Nessuna elezione di leader / consenso distribuito (Paxos, Raft, ecc.).** La coerenza tra i peer si ottiene con ordinamento Lamport + replay deterministico, non con un protocollo di consenso.
3. **Non reimplementare TURN da zero.** Usare coturn.
4. **Non reimplementare l'autenticazione da zero.** Usare Firebase Auth.
5. **Nessun flusso di pagamento nativo in-app** (niente Apple/Google IAP). Solo Stripe Checkout via redirect browser.
6. **Solo chi crea una lobby paga.** Partecipare a una lobby è sempre gratuito e non richiede account.
7. **React (web) + Capacitor**, non React Native — serve una singola codebase utilizzabile sia da browser sia come app da store.

## Convenzioni di progetto

Da definire quando si avvia l'implementazione (struttura cartelle, naming degli eventi, convenzioni di test). Aggiornare questa sezione una volta stabilite.
