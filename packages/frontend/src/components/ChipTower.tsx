interface ChipTowerProps {
  /** Numero di fiches nella torre (>=1). */
  count: number;
  /** Colore principale della fiche (hex). */
  color: string;
  /** Colore delle tacche alternate (hex). */
  accent?: string;
  /** Raggio orizzontale della torre in px: controlla la scala di tutto il disegno. */
  size?: number;
}

const TAB_COUNT = 16;
const TAB_ANGLE = 360 / TAB_COUNT;
const VISIBLE_SEGMENTS = TAB_COUNT / 2;
const SEGMENT_ANGLE = 180 / VISIBLE_SEGMENTS;

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function mix(hex1: string, hex2: string, t: number): string {
  const tt = clamp(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  const r = Math.round(r1 + (r2 - r1) * tt);
  const g = Math.round(g1 + (g2 - g1) * tt);
  const b = Math.round(b1 + (b2 - b1) * tt);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function ellipsePoint(cx: number, cy: number, rx: number, ry: number, angleDeg: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
}

// Deviazione standard (gradi) del passo di rotazione tra una fiche e quella
// sotto: ogni fiche si discosta dalla vicina al massimo di questo valore,
// mai di più (passo scelto in modo uniforme in [-STD_DEV, +STD_DEV], quindi
// il limite è sempre rispettato, non solo "in media" come con una gaussiana).
const ROTATION_STEP_STD_DEV = 14;
// Passo minimo: senza un minimo, ogni tanto il passo casuale capita vicino
// a zero e due fiches vicine sembrano "senza rotazione" tra loro (pattern
// praticamente allineato). Il passo è sempre almeno questo, al massimo
// STD_DEV, con segno casuale — sempre visibilmente sfalsato, mai duplicato.
const ROTATION_STEP_MIN = 5;
// Quante fiches di pattern pre-generare: ben oltre MAX_CHIPS_PER_TOWER (8)
// in ChipStack.tsx, per sicurezza se in futuro cambiasse il cap.
const ROTATION_SCHEMA_LENGTH = 32;
// Seed fisso: lo schema è lo stesso a ogni avvio dell'app (non ri-generato a
// ogni render), ed è l'UNICO schema — condiviso da tutte le torri di tutti
// i colori, non uno diverso per torre.
const ROTATION_SCHEMA_SEED = 0x9e3779b9;

// PRNG deterministico (mulberry32): stesso seed numerico => stessa sequenza,
// usato solo per generare `FIXED_ROTATION_SCHEMA` una volta al caricamento
// del modulo (non a ogni render).
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Cammino casuale limitato: ogni passo si discosta dal precedente di almeno
 * `stepMin` e al più `stepStdDev` gradi (segno casuale). Genera UNA sola
 * sequenza fissa, condivisa da tutte le torri (vedi `FIXED_ROTATION_SCHEMA`
 * sotto), non una per torre/colore.
 */
function buildFixedRotationSchema(length: number, stepStdDev: number, stepMin: number, seed: number): number[] {
  const rng = mulberry32(seed);
  const nextStep = () => {
    const sign = rng() < 0.5 ? -1 : 1;
    const magnitude = stepMin + rng() * (stepStdDev - stepMin);
    return sign * magnitude;
  };
  const rotations: number[] = [];
  let current = nextStep();
  rotations.push(current);
  for (let i = 1; i < length; i++) {
    current += nextStep();
    rotations.push(current);
  }
  return rotations;
}

const FIXED_ROTATION_SCHEMA = buildFixedRotationSchema(
  ROTATION_SCHEMA_LENGTH,
  ROTATION_STEP_STD_DEV,
  ROTATION_STEP_MIN,
  ROTATION_SCHEMA_SEED,
);

interface WallSegment {
  a0: number;
  a1: number;
  isAccent: boolean;
}

/**
 * Segmenti della parete visibile (0°-180°) per una fiche ruotata di `rot`
 * gradi rispetto al pattern base. Il pattern di tacche è pensato per un
 * cerchio intero (`TAB_COUNT` tacche alternate), quindi qui tagliamo
 * (clip) quella striscia continua alla sola finestra frontale visibile,
 * gestendo correttamente le tacche parziali ai due bordi.
 */
function wallSegmentsForLayer(rot: number): WallSegment[] {
  const segments: WallSegment[] = [];
  const kMin = Math.floor((0 - rot) / TAB_ANGLE) - 1;
  const kMax = Math.ceil((180 - rot) / TAB_ANGLE) + 1;
  for (let k = kMin; k <= kMax; k++) {
    const b0 = rot + k * TAB_ANGLE;
    const b1 = rot + (k + 1) * TAB_ANGLE;
    const a0 = Math.max(0, b0);
    const a1 = Math.min(180, b1);
    if (a1 <= a0 + 1e-6) continue;
    const parity = ((k % 2) + 2) % 2;
    segments.push({ a0, a1, isAccent: parity === 1 });
  }
  return segments;
}

/**
 * Torre di fiches disegnata come un cilindro visto leggermente dall'alto:
 * ellisse superiore (faccia con tacche + anello tratteggiato) estrusa verso
 * il basso una volta per fiche, con le tacche bianche/colore alternate sulla
 * parete visibile e una leggera sfumatura per dare volume. Ogni fiche è
 * ruotata rispetto a quella sotto secondo `FIXED_ROTATION_SCHEMA`: un unico
 * pattern fisso (cammino casuale con passo max 1 deviazione standard, min 5°
 * così non capita mai vicino a zero), condiviso da tutte le torri di tutti
 * i colori — così le tacche bianche di profilo risultano disallineate tra
 * una fiche e l'altra come in una vera pila impilata a mano.
 * Generata via matematica (non da un asset fisso): funziona per qualunque
 * numero di fiches. Ispirata a poker-chips-demo.html.
 */
export default function ChipTower({ count, color, accent = "#ffffff", size = 34 }: ChipTowerProps) {
  if (count <= 0) return null;

  const rx = size;
  const ry = size * 0.44;
  const hStep = size * 0.182;
  const rim = mix(color, "#000000", 0.55);

  const cyTop = ry + 2;
  const capExtra = ry * 0.3;
  const totalHeight = cyTop + count * hStep + ry + capExtra + 2;
  const cx = rx + 2;
  const width = rx * 2 + 4;

  const layerRotation = FIXED_ROTATION_SCHEMA;

  const wallSegments: { d: string; fill: string }[] = [];
  const seams: string[][] = [];

  for (let layer = 0; layer < count; layer++) {
    const yTop = layer * hStep;
    const yBot = (layer + 1) * hStep;
    for (const { a0, a1, isAccent } of wallSegmentsForLayer(layerRotation[layer])) {
      const amid = (a0 + a1) / 2;
      const [x1, y1] = ellipsePoint(cx, cyTop, rx, ry, a0);
      const [x2, y2] = ellipsePoint(cx, cyTop, rx, ry, a1);
      const shade = Math.sin((amid * Math.PI) / 180); // 0 ai bordi, 1 al centro fronte
      const fill = isAccent
        ? mix(accent, "#000000", 0.16 * (1 - shade))
        : mix(mix(color, "#ffffff", 0.3 * shade), "#000000", 0.32 * (1 - shade));
      const d = `M ${x1} ${y1 + yTop} L ${x2} ${y2 + yTop} L ${x2} ${y2 + yBot} L ${x1} ${y1 + yBot} Z`;
      wallSegments.push({ d, fill });
    }
    const seamPts: string[] = [];
    for (let i = 0; i <= VISIBLE_SEGMENTS; i++) {
      const [x, y] = ellipsePoint(cx, cyTop, rx, ry, i * SEGMENT_ANGLE);
      seamPts.push(`${x},${y + yBot}`);
    }
    seams.push(seamPts);
  }

  // Bordo/base della torre: una sottile fascia curva (come le fiches sopra),
  // non un blocco piatto dai lati dritti — il bordo inferiore usa un'ellisse
  // leggermente più stretta per suggerire la curva della fiche vista da
  // sotto, invece di tagliare dritto.
  const yBottomFinal = count * hStep;
  const capBands: string[] = [];
  for (let i = 0; i < VISIBLE_SEGMENTS; i++) {
    const a0 = i * SEGMENT_ANGLE;
    const a1 = (i + 1) * SEGMENT_ANGLE;
    const [x1, y1] = ellipsePoint(cx, cyTop, rx, ry, a0);
    const [x2, y2] = ellipsePoint(cx, cyTop, rx, ry, a1);
    const [x2b, y2b] = ellipsePoint(cx, cyTop, rx * 0.97, ry * 0.8, a1);
    const [x1b, y1b] = ellipsePoint(cx, cyTop, rx * 0.97, ry * 0.8, a0);
    capBands.push(
      `M ${x1} ${y1 + yBottomFinal} L ${x2} ${y2 + yBottomFinal} L ${x2b} ${y2b + yBottomFinal + capExtra} L ${x1b} ${y1b + yBottomFinal + capExtra} Z`,
    );
  }

  // La faccia in cima segue la rotazione della fiche più alta (layer 0).
  const rot0 = layerRotation[0] ?? 0;
  const topCx = cx;
  const topCy = cyTop;
  const topTabs = Array.from({ length: TAB_COUNT }, (_, i) => {
    const a0 = rot0 + (360 / TAB_COUNT) * i;
    const a1 = a0 + (360 / TAB_COUNT) * 0.55;
    const [x1, y1] = ellipsePoint(topCx, topCy, rx, ry, a0);
    const [x2, y2] = ellipsePoint(topCx, topCy, rx, ry, a1);
    const [x3, y3] = ellipsePoint(topCx, topCy, rx * 0.86, ry * 0.86, a1);
    const [x4, y4] = ellipsePoint(topCx, topCy, rx * 0.86, ry * 0.86, a0);
    const fill = i % 2 === 1 ? accent : mix(color, "#000000", 0.08);
    return { d: `M ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3} L ${x4} ${y4} Z`, fill };
  });

  return (
    <svg
      className="chip-tower"
      width={width}
      height={totalHeight}
      viewBox={`0 0 ${width} ${totalHeight}`}
      aria-hidden="true"
    >
      {wallSegments.map((seg, i) => (
        // stroke = fill, spessore minimo: "calafata" l'eventuale fessura da
        // anti-aliasing tra <path> adiacenti che condividono un bordo (il
        // browser sfuma i bordi di ogni <path> per conto suo, e a volte
        // lascia passare un filo di sfondo tra due forme attigue).
        <path key={`w${i}`} d={seg.d} fill={seg.fill} stroke={seg.fill} strokeWidth={0.75} />
      ))}
      {seams.map((pts, i) => (
        <polyline key={`s${i}`} points={pts.join(" ")} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth={1.2} />
      ))}
      {capBands.map((d, i) => (
        <path key={`c${i}`} d={d} fill={rim} stroke={rim} strokeWidth={0.75} />
      ))}

      {topTabs.map((tab, i) => (
        <path key={`t${i}`} d={tab.d} fill={tab.fill} stroke={tab.fill} strokeWidth={0.75} />
      ))}
      <ellipse cx={topCx} cy={topCy} rx={rx} ry={ry} fill="none" stroke={rim} strokeWidth={2} opacity={0.5} />
      <ellipse cx={topCx} cy={topCy} rx={rx * 0.82} ry={ry * 0.82} fill={color} />
      <ellipse
        cx={topCx - rx * 0.08}
        cy={topCy - ry * 0.18}
        rx={rx * 0.6}
        ry={ry * 0.5}
        fill="#ffffff"
        opacity={0.1}
      />
      <ellipse
        cx={topCx}
        cy={topCy}
        rx={rx * 0.6}
        ry={ry * 0.6}
        fill="none"
        stroke={accent}
        strokeWidth={ry * 0.09}
        strokeDasharray={`${ry * 0.35} ${ry * 0.28}`}
        opacity={0.85}
      />
    </svg>
  );
}
