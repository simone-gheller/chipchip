# Architettura

## Principio generale

Il gioco live (stato del tavolo: stack, puntate, turno) vive **solo sui dispositivi dei giocatori**, sincronizzati tra loro peer-to-peer via WebRTC. Non esiste un server centrale che detiene lo stato di partita, e non esiste un dispositivo "leader/host" con autorità speciale sui dati — ogni peer è simmetrico. Identità/account e pagamento invece vivono su un backend gestito (Firebase), perché per natura devono sopravvivere oltre la singola sessione di gioco.

Due backend separati e indipendenti:
1. **Infrastruttura di trasporto self-hosted** (nostra, minima): signaling WebRTC + TURN. Serve solo a far incontrare i dispositivi e a far passare i pacchetti quando serve un relay. Non tocca mai la logica di gioco.
2. **Firebase (gestito)**: solo Auth + entitlement di pagamento + storico opzionale per account premium. Basso volume, tier gratuito.

## Perché niente elezione di leader / Paxos

Prima ipotesi scartata: un algoritmo di consenso distribuito (Paxos-style) per eleggere un "master" tra i dispositivi in lobby. Scartata perché:
- Il poker tra amici non ha vere minacce bizantine (ci si fida dei giocatori al tavolo) né richiede linearizzabilità stretta.
- L'elezione di un leader e la sua sostituzione in caso di disconnessione (batteria scarica, chiusura app) sono la parte più delicata e difficile da testare di un sistema simile — overengineering per il problema reale.
- La soluzione adottata (log di eventi + ordine causale, sotto) dà la stessa resilienza — nessun singolo dispositivo è un punto di fallimento — senza bisogno di eleggere nessuno.

## Modello dei dati: log di eventi append-only

Lo stato del tavolo (stack, turno, pot, storico) non è mai scritto direttamente: è **derivato** rigiocando (replay) una sequenza ordinata di eventi immutabili. Ogni dispositivo tiene la propria copia del log, la unisce con gli eventi ricevuti dagli altri peer, e lo rigioca con una funzione pura e deterministica.

### Ordinamento

Ogni evento porta:
- un contatore **Lamport** (intero incrementato localmente ad ogni evento generato; aggiornato a `max(locale, ricevuto) + 1` alla ricezione di un evento altrui)
- l'id del peer che l'ha generato, usato come spareggio

L'ordine totale deterministico tra tutti gli eventi di tutti i peer è: ordina per `(lamportClock, peerId)`. Tutti i dispositivi, ricevendo lo stesso insieme di eventi, calcolano lo stesso ordine — senza bisogno di negoziare nulla.

### Validazione a replay-time, non alla creazione

Il punto critico: il poker è sequenziale (un solo giocatore alla volta può agire), ma nel modello leaderless chiunque può appendere un evento in ogni momento. La soluzione: **non si valida un evento quando viene creato, si valida quando viene rigiocato**, dentro la funzione di replay:

```
applica(stato, evento) -> nuovoStato
```

La funzione controlla la legittimità dell'evento rispetto allo stato calcolato fino a quel punto (es. "è davvero il turno di questo giocatore?"). Se non è legittimo, l'evento viene ignorato (no-op), non applicato. Siccome ogni peer esegue lo stesso replay deterministico sulla stessa sequenza ordinata, tutti arrivano allo stesso risultato — incluso l'accordo implicito su quali eventi sono stati scartati. Nessun protocollo di consenso necessario.

Conseguenza pratica: un'azione del giocatore va mostrata subito in modo ottimistico in UI, ma va riconciliata (eventuale rollback visivo) se il replay successivo la scarta per conflitto. Capita raramente in pratica (i giocatori vedono di chi è il turno), è principalmente una rete di sicurezza per lag di rete.

### Nessuna verifica crittografica sui risultati

Non c'è protezione contro un peer che dichiara il falso (es. finge di aver vinto una mano che non ha vinto). È un'assunzione di fiducia esplicita: il gioco è tra amici fisicamente allo stesso tavolo.

## Trasporto: WebRTC in mesh completa

Ogni dispositivo si connette direttamente a tutti gli altri (mesh, non hub-and-spoke). A 4-9 giocatori il numero di connessioni resta piccolo (max ~36) e i payload sono minuscoli (eventi JSON, non media).

### Signaling (fatto in casa)

Un piccolo server WebSocket stateless, che tiene in memoria solo una mappa `codice lobby → socket dei peer connessi` durante la fase di handshake iniziale (scambio SDP offer/answer + candidati ICE). Nessuno stato di gioco transita da qui. Vive sullo stesso VPS del TURN (vedi `TECH_STACK.md`).

### STUN

Server pubblici gratuiti (es. quelli di Google) per la discovery dell'indirizzo pubblico di ciascun peer. Sufficiente per NAT non simmetrici (tipicamente wifi domestiche).

### TURN (fallback)

Necessario perché STUN da solo fallisce su NAT simmetrici (comuni su reti dati mobili/CGNAT). Server **coturn** (libreria matura, non reimplementata da zero — vedi motivazione in `TECH_STACK.md`) sullo stesso VPS del signaling, con credenziali a scadenza breve (shared-secret REST API auth di coturn) generate per sessione, per evitare che il relay venga usato come relay aperto da terzi.

Diagrammi di sequenza dei due scenari (STUN sufficiente / fallback TURN) generati durante la progettazione: vedi `poker_app_webrtc_stun_turn_sequence.html` nella root del progetto.

### Persistenza locale

Ogni dispositivo salva il proprio log in IndexedDB ad ogni evento. Se un peer si disconnette e rientra, richiede agli altri peer connessi "mandami il log da qui in poi" per recuperare lo stato mancante. Se tutti i dispositivi si disconnettono, la partita sopravvive solo se almeno un dispositivo riapre con il log locale intatto (nessuno store centrale la tiene, a parte il riepilogo finale per account premium).

## Identità e pagamento

- **Firebase Auth**: login anonimo di default; upgrade opzionale a account vero (email/social) senza perdere i dati, tramite `linkWithCredential`. Serve solo a chi vuole creare lobby (per verificare l'entitlement) — chi partecipa non ha bisogno di account.
- **Entitlement premium**: campo `premium: bool` su un documento Firestore `users/{uid}`, scrivibile solo lato server (mai dal client) per evitare che qualcuno si sblocchi il premium modificando lo stato locale.
- **Pagamento**: Stripe Checkout, pagina ospitata, apertura tramite redirect al browser di sistema — mai un flusso di pagamento nativo dentro l'app (vedi `TECH_STACK.md` per il perché). Un webhook Stripe (endpoint HTTP minimale sullo stesso VPS del signaling) verifica la firma della richiesta e scrive `premium: true` su Firestore via Firebase Admin SDK dopo il pagamento confermato.
- **Storico persistente**: solo per account premium, riepilogo di fine serata salvato su Firestore. Non è il log di gioco completo (quello resta locale/P2P), solo un riepilogo aggregato.

## Alternative scartate (per riferimento)

| Idea iniziale | Perché scartata |
|---|---|
| Elezione leader stile Paxos tra i peer | Overengineering per il livello di fiducia reale nel gruppo; il modello a log di eventi dà la stessa resilienza senza consenso esplicito |
| App interamente client-side, zero infrastruttura | WebRTC richiede comunque un minimo di signaling e spesso un TURN — non è mai veramente a costo/infrastruttura zero |
| Backend realtime gestito (Supabase/Firebase Realtime/PartyKit) per lo stato di gioco | Scelta scartata deliberatamente a favore del P2P fatto in casa, per esercizio tecnico — tecnicamente sarebbe stata la soluzione più semplice e robusta |
| TURN implementato da zero (protocollo RFC 5766) | Rischio di sicurezza (relay aperto) sproporzionato al valore didattico; si usa coturn |
| Autenticazione scritta da zero | Un bug qui espone credenziali/dati utente, non solo una connessione che non parte — si usa Firebase Auth |
| React Native per l'app nativa | Non renderizza in un browser (serve React Native Web come layer aggiuntivo, con lacune su cose come WebRTC) — si usa React web + Capacitor per condividere un'unica codebase tra browser e store |
| In-app purchase nativo (Apple/Google) | Commissione 15-30%; si usa Stripe via redirect browser (pattern "Netflix": nessun flusso di acquisto dentro l'app) |
