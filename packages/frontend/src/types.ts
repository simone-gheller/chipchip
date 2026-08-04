export interface Player {
  id: string;
  name: string;
  stack: number;
  isTurn?: boolean;
  isDealer?: boolean;
  folded?: boolean;
}
