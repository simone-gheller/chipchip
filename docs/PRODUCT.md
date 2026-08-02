# Prodotto — Poker Night Tracker

## Cos'è

App per smartphone (browser/PWA + app installabile da store) per tracciare le statistiche di una partita di poker tra amici: giro dei giocatori, stack di chips, puntate, storico puntate per mano, chi vince ogni mano e quanto. Non gestisce soldi veri: nessun trasferimento reale, nessuna funzione di cash-out, nessun gioco d'azzardo con denaro reale dentro l'app — solo tracking di chip virtuali/fisici già presenti al tavolo.

## Filosofia UI

Minimal. Poche schermate, focus sulla visualizzazione live del tavolo (chi ha il turno, stack di ciascuno, pot corrente). Niente elementi decorativi superflui, niente pubblicità.

## Flussi principali

### 1. Creare una lobby (host, a pagamento)
- L'host apre l'app, crea una lobby.
- Serve un account (anche solo login anonimo Firebase) per verificare l'entitlement di pagamento.
- Se non ha già pagato: viene reindirizzato al browser su una pagina di checkout Stripe (nessun flusso di pagamento dentro l'app). A pagamento completato, l'account risulta "premium" e può creare lobby.
- Alla creazione, l'app genera un codice lobby alfanumerico di 5-6 caratteri e un QR code corrispondente, mostrati sullo schermo dell'host.

### 2. Unirsi a una lobby (giocatore, gratis)
- Il giocatore apre l'app (nessuna registrazione richiesta).
- Si unisce scansionando il QR dell'host oppure inserendo manualmente il codice a 5-6 caratteri.
- Nessun pagamento richiesto per partecipare: solo chi crea la lobby paga.

### 3. Tavolo live
- Vista condivisa e sincronizzata tra tutti i dispositivi collegati: disposizione dei giocatori, di chi è il turno, stack di chips di ciascuno, puntata corrente, pot totale.
- Storico delle puntate della mano in corso visibile a tutti.

### 4. Fine mano
- Un giocatore (tipicamente chi vince, o l'host) segna chi ha vinto la mano e l'importo.
- Gli stack di chips si aggiornano automaticamente per tutti i partecipanti.
- Si passa alla mano successiva (rotazione del turno di mazziere/bui).

### 5. (Opzionale, non fondamentale) Tracking carte
- Possibilità di registrare le carte di ciascuna mano a fine gioco, per revisione successiva. Nice-to-have, non blocca il rilascio iniziale.

### 6. Storico persistente (solo account premium)
- Per chi ha un account con entitlement premium: riepilogo di fine serata (stack finali, vincite/perdite nette) salvato in modo persistente, consultabile in serate future. Bonus incluso nell'acquisto, non è la ragione principale del pagamento (vedi monetizzazione).

## Monetizzazione

- Modello: **pagamento singolo, una tantum, per sbloccare la possibilità di creare lobby**. Non abbonamento, non pubblicità, non freemium a funzionalità.
- Partecipare a una lobby creata da altri resta sempre gratuito e non richiede account.
- Pagamento gestito esclusivamente via checkout web (Stripe), mai tramite in-app purchase nativo (evita commissioni Apple/Google del 15-30%). Vedi `ARCHITECTURE.md` per i dettagli tecnici del flusso.

## Fuori scope (per ora)

- Gestione di denaro reale / cash-out.
- Matchmaking con sconosciuti (solo gruppi privati via codice/QR).
- Statistiche avanzate / leaderboard multi-gruppo.
