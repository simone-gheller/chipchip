import type { Player } from "../types";
import "./PlayerSeat.css";

interface PlayerSeatProps {
  player: Player;
}

export default function PlayerSeat({ player }: PlayerSeatProps) {
  const initials = player.name.slice(0, 2).toUpperCase();
  const classes = [
    "player-seat",
    player.isTurn && "player-seat--turn",
    player.folded && "player-seat--folded",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes}>
      <div className="player-seat__avatar">
        {initials}
        {player.isDealer && <span className="player-seat__dealer-badge" />}
      </div>
      <span className="player-seat__name">{player.name}</span>
      <span className="player-seat__stack">{player.stack}</span>
    </div>
  );
}
