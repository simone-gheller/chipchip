import ChipTower from "./ChipTower";
import "./ChipStack.css";

interface ChipStackProps {
  amount: number;
  size?: "sm" | "lg" | "xl";
}

type ChipColor = "purple" | "black" | "green" | "red";

interface Tower {
  color: ChipColor;
  count: number;
}

const MAX_CHIPS_PER_TOWER = 8;

// Schema classico da poker: viola=500, nero=100, verde=25, rosso=5.
const DENOMINATIONS: { value: number; color: ChipColor }[] = [
  { value: 500, color: "purple" },
  { value: 100, color: "black" },
  { value: 25, color: "green" },
  { value: 5, color: "red" },
];

// Stessi colori di --chip-* in theme.css: qui servono come hex "veri" (non
// var CSS) perché ChipTower calcola le sfumature via matematica sul colore.
const CHIP_HEX: Record<ChipColor, string> = {
  purple: "#7c3aed",
  black: "#52525b",
  green: "#16a34a",
  red: "#dc2626",
};

/**
 * Una torre per taglio (non un'unica torre con colori mischiati): più
 * fedele a come si dispongono davvero le fiches su un tavolo. Il numero
 * resta comunque la fonte di verità, le torri sono solo un'indicazione a
 * colpo d'occhio (cap a `MAX_CHIPS_PER_TOWER` dischi per taglio).
 */
function breakdown(amount: number): Tower[] {
  let remaining = Math.max(0, Math.floor(amount));
  const towers: Tower[] = [];

  for (const denom of DENOMINATIONS) {
    const count = Math.min(Math.floor(remaining / denom.value), MAX_CHIPS_PER_TOWER);
    if (count > 0) {
      towers.push({ color: denom.color, count });
      remaining -= count * denom.value;
    }
  }
  if (towers.length === 0 && amount > 0) {
    towers.push({ color: "red", count: 1 });
  }
  // dal taglio più piccolo al più grande, sinistra -> destra
  return towers.reverse();
}

const TOWER_SIZE: Record<"sm" | "lg" | "xl", number> = { sm: 14, lg: 34, xl: 50 };

export default function ChipStack({ amount, size = "sm" }: ChipStackProps) {
  const towers = breakdown(amount);
  const towerSize = TOWER_SIZE[size];

  return (
    <div className={`chip-stack chip-stack--${size}`}>
      <div className="chip-stack__towers">
        {towers.map((tower, i) => (
          <ChipTower key={i} count={tower.count} color={CHIP_HEX[tower.color]} size={towerSize} />
        ))}
      </div>
      <span className="chip-stack__amount">{amount}</span>
    </div>
  );
}
