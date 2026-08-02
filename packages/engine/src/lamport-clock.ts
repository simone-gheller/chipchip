/**
 * Contatore Lamport: incrementato localmente ad ogni evento generato,
 * aggiornato a max(locale, ricevuto) + 1 alla ricezione di un evento altrui.
 * Vedi ARCHITECTURE.md — "Ordinamento".
 */
export class LamportClock {
  private value: number;

  constructor(initial = 0) {
    this.value = initial;
  }

  get current(): number {
    return this.value;
  }

  /** Da chiamare quando si genera un nuovo evento locale. */
  tick(): number {
    this.value += 1;
    return this.value;
  }

  /** Da chiamare quando si riceve un evento generato da un altro peer. */
  receive(remoteLamport: number): number {
    this.value = Math.max(this.value, remoteLamport) + 1;
    return this.value;
  }
}
