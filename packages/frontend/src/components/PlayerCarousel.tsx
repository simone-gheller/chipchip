import type { CSSProperties } from "react";
import type { Player } from "../types";
import ChipStack from "./ChipStack";
import "./PlayerCarousel.css";

const FIREWORK_SPARKS = 8;

interface PlayerCarouselProps {
  players: Player[];
  selectedId: string | null;
  onPrev: () => void;
  onNext: () => void;
  isWinning?: boolean;
}

export default function PlayerCarousel({
  players,
  selectedId,
  onPrev,
  onNext,
  isWinning,
}: PlayerCarouselProps) {
  const player = players.find((p) => p.id === selectedId) ?? players[0];
  if (!player) return null;

  const initials = player.name.slice(0, 2).toUpperCase();
  const badges: { label: string; className: string }[] = [];
  if (player.isDealer) badges.push({ label: "D", className: "player-carousel__badge--dealer" });
  if (player.isSmallBlind) {
    badges.push({ label: "SB", className: "player-carousel__badge--blind" });
  }
  if (player.isBigBlind) {
    badges.push({ label: "BB", className: "player-carousel__badge--blind" });
  }

  const cardClasses = [
    "player-carousel__card",
    player.folded && "player-carousel__card--folded",
    isWinning && "player-carousel__card--winning",
  ]
    .filter(Boolean)
    .join(" ");

  const avatarClasses = [
    "player-carousel__avatar",
    player.isTurn && "player-carousel__avatar--turn",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="player-carousel">
      <button
        type="button"
        className="player-carousel__chevron player-carousel__chevron--prev"
        onClick={onPrev}
        disabled={players.length < 2}
        aria-label="Giocatore precedente"
      >
        ‹
      </button>

      <div className={cardClasses}>
        {isWinning && (
          <div className="player-carousel__fireworks" aria-hidden="true">
            {Array.from({ length: FIREWORK_SPARKS }).map((_, i) => (
              <span
                key={i}
                className="player-carousel__spark"
                style={
                  {
                    "--angle": `${(360 / FIREWORK_SPARKS) * i}deg`,
                    "--delay": `${(i % 4) * 70}ms`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        )}
        <div className="player-carousel__badges">
          {badges.map((badge) => (
            <span key={badge.label} className={`player-carousel__badge ${badge.className}`}>
              {badge.label}
            </span>
          ))}
        </div>

        <div className={avatarClasses}>{initials}</div>

        <span className="player-carousel__name">
          {player.name}
          {player.folded && <span className="text-muted"> · fold</span>}
        </span>
        <ChipStack amount={player.stack} size="lg" />
      </div>

      <button
        type="button"
        className="player-carousel__chevron player-carousel__chevron--next"
        onClick={onNext}
        disabled={players.length < 2}
        aria-label="Giocatore successivo"
      >
        ›
      </button>
    </div>
  );
}
