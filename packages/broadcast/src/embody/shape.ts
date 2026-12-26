import { M_PER_X_UNIT, M_PER_Y_UNIT } from "../geometry";

export const PITCH_W = 100 * M_PER_X_UNIT;
export const PITCH_L = 100 * M_PER_Y_UNIT;

export type Side = "you" | "them";

export interface Station {
  readonly role: number;

  readonly wide: number;
}

export function depthOf(side: Side, yMetres: number): number {
  return side === "you" ? PITCH_L - yMetres : yMetres;
}

export function yAtDepth(side: Side, depth: number): number {
  return side === "you" ? PITCH_L - depth : depth;
}

export interface CornerPlace {
  readonly near: number;
  readonly out: number;
}

const ELBOWS = 3.4;

const GOAL_SIDE = 2.7;
const IN_THE_BOX: readonly CornerPlace[] = [
  { near: -6, out: 8.5 },
  { near: 1, out: 12 },
  { near: 6, out: 9.5 },
  { near: -2, out: 15.5 },
  { near: -9, out: 13 },
  { near: 9, out: 14 },
];
const gap = (p: CornerPlace, q: CornerPlace): number => Math.hypot(p.near - q.near, p.out - q.out);

export function goalSide(p: CornerPlace): CornerPlace {
  const d = Math.hypot(p.near, p.out) || 1;
  const k = Math.max(0, d - GOAL_SIDE) / d;
  return { near: p.near * k, out: Math.max(1.2, p.out * k) };
}

export function runUp(p: CornerPlace): CornerPlace {
  return { near: p.near - 1.8, out: p.out + 5.4 };
}

export function cornerPlaces(meet: readonly CornerPlace[]): {
  readonly attack: readonly CornerPlace[];
  readonly home: readonly CornerPlace[];
  readonly markers: readonly CornerPlace[];
  readonly defence: readonly CornerPlace[];
  readonly upfield: readonly CornerPlace[];
} {
  const taken = meet.flatMap((p) => [p, runUp(p)]);
  const box = IN_THE_BOX.filter((p) => taken.every((q) => gap(p, q) >= ELBOWS)).slice(0, 3);
  return {
    attack: [...box, { near: -4, out: 19.5 }, { near: 6, out: 20.5 }],
    home: [
      { near: -7, out: 46 },
      { near: 7, out: 50 },
    ],
    markers: meet.map((p) => goalSide(runUp(p))),
    defence: [
      { near: 3.3, out: 1.4 },
      { near: 8, out: 5 },
      ...box.map(goalSide),
      { near: 1, out: 17 },
    ],
    upfield: [
      { near: 5, out: 30 },
      { near: -4, out: 42 },
    ],
  };
}

const LATTICE_BACK = 20;
const LATTICE_FRONT = 56.7;

export function stationOf(side: Side, x: number, y: number): Station {
  const depth = depthOf(side, y * M_PER_Y_UNIT);
  const role = (depth - LATTICE_BACK) / (LATTICE_FRONT - LATTICE_BACK);
  return { role: clamp(role, 0, 1), wide: (x - 50) * M_PER_X_UNIT };
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export interface Block {
  readonly back: number;

  readonly front: number;

  readonly spread: number;

  readonly slide: number;
}

export function attackingBlock(ballDepth: number): Block {
  return {
    back: clamp(4 + 0.62 * ballDepth, 14, 58),
    front: clamp(43 + 0.62 * ballDepth, 55, 93),
    spread: 1.04,
    slide: 0.2,
  };
}

export function defendingBlock(ballDepth: number, press: number): Block {
  const back = clamp(1 + 0.5 * ballDepth + press * 6, 6, 46);

  const home = clamp((38 - ballDepth) / 24, 0, 1);
  return {
    back,
    front: back + (31 - 11 * home),
    spread: 0.74 - 0.26 * home,
    slide: 0.42 - 0.1 * home,
  };
}

export interface ShapeSpot {
  readonly x: number;
  readonly y: number;
}

export function shapeSpot(
  side: Side,
  st: Station,
  block: Block,
  ballX: number,
  attacking: boolean,
): ShapeSpot {
  const off = ballX - PITCH_W / 2;
  let role = st.role;

  if (attacking && Math.abs(st.wide) > 14 && st.role < 0.4) {
    const mine = Math.sign(st.wide) === Math.sign(off) ? 1 : 0.35;
    role += 0.24 * mine * clamp((block.back - 20) / 25, 0, 1);
  }
  const depth = block.back + role * (block.front - block.back);
  const x = PITCH_W / 2 + st.wide * block.spread + off * block.slide;
  return { x: clamp(x, 2, PITCH_W - 2), y: yAtDepth(side, clamp(depth, 3, PITCH_L - 5)) };
}

export function keeperSpot(side: Side, ballX: number, ballY: number): ShapeSpot {
  const goalY = yAtDepth(side, 1.05);
  const dx = ballX - PITCH_W / 2;
  const dy = ballY - goalY;
  const far = Math.hypot(dx, dy) || 1;
  const out = clamp(3.4 + (far - 16) * 0.11, 4.2, 13);
  const k = out / far;
  return {
    x: PITCH_W / 2 + clamp(dx * k * 1.1, -3.6, 3.6),
    y: goalY + Math.sign(dy) * out * (Math.abs(dy) / far > 0.35 ? 1 : 0.8),
  };
}
