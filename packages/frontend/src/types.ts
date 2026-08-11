export interface Player {
  id: string;
  name: string;
  stack: number;
  isTurn?: boolean;
  isDealer?: boolean;
  isSmallBlind?: boolean;
  isBigBlind?: boolean;
  folded?: boolean;
}
