import ChipStack from "./ChipStack";
import type { Player } from "../types";
import "./TableOverview.css";

interface TableOverviewProps {
  players: Player[];
  pot: number;
}

export default function TableOverview({ players, pot }: TableOverviewProps) {
  const count = players.length || 1;

  return (
    <div className="table-overview">
      <div className="table-overview__felt">
        <div className="table-overview__pot">
          <ChipStack amount={pot} size="lg" />
        </div>

        {players.map((player, i) => {
          const angle = (2 * Math.PI * i) / count - Math.PI / 2;
          const x = 50 + 42 * Math.cos(angle);
          const y = 50 + 40 * Math.sin(angle);
          const classes = [
            "table-overview__player",
            player.isTurn && "table-overview__player--turn",
            player.folded && "table-overview__player--folded",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <div key={player.id} className={classes} style={{ left: `${x}%`, top: `${y}%` }}>
              <div className="table-overview__badges">
                {player.isDealer && (
                  <span className="table-overview__badge table-overview__badge--dealer">D</span>
                )}
                {player.isSmallBlind && (
                  <span className="table-overview__badge table-overview__badge--blind">SB</span>
                )}
                {player.isBigBlind && (
                  <span className="table-overview__badge table-overview__badge--blind">BB</span>
                )}
              </div>
              <span className="table-overview__name">{player.name}</span>
              <span className="table-overview__stack">{player.stack}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
