import { useState } from "react";
import "./HandHistory.css";

export interface HistoryRow {
  playerName: string;
  type: "check" | "call" | "raise" | "fold";
  amount?: number;
}

interface HandHistoryProps {
  entries: HistoryRow[];
}

const ACTION_LABEL: Record<HistoryRow["type"], string> = {
  fold: "si è ritirato",
  call: "ha pareggiato",
  raise: "ha rilanciato",
  check: "check",
};

const ACTION_ICON: Record<HistoryRow["type"], string> = {
  fold: "−",
  call: "=",
  raise: "↑",
  check: "•",
};

export default function HandHistory({ entries }: HandHistoryProps) {
  const [open, setOpen] = useState(true);

  return (
    <div className="hand-history">
      <button type="button" className="hand-history__toggle" onClick={() => setOpen((v) => !v)}>
        <span>Storico mano ({entries.length})</span>
        <span className={`hand-history__chevron ${open ? "hand-history__chevron--open" : ""}`}>
          ⌄
        </span>
      </button>

      {open && (
        <div className="hand-history__list">
          {entries.length === 0 && (
            <p className="hand-history__empty text-muted">Nessuna azione ancora.</p>
          )}
          {entries.map((entry, i) => (
            <div key={i} className={`hand-history__row hand-history__row--${entry.type}`}>
              <span className="hand-history__icon">{ACTION_ICON[entry.type]}</span>
              <span className="hand-history__name">{entry.playerName}</span>
              <span className="hand-history__action text-muted">{ACTION_LABEL[entry.type]}</span>
              {entry.amount ? <span className="hand-history__amount">{entry.amount}</span> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
