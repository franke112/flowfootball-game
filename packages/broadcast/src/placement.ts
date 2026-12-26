import type { PossessionRecord } from "@flowfootball/core";
import type { Lane, ManId } from "./beats";
import { asLane, dotOfBoxMan } from "./compile";
import type { CastNames, Lattice } from "./patterns/types";

export interface Post {
  readonly id: ManId;
  readonly x: number;
  readonly y: number;
}

export interface Orders {
  readonly posts: readonly Post[];

  readonly sent: ManId | null;

  readonly breaking?: true;
}

export const NO_ORDERS: Orders = { posts: [], sent: null };

export interface PlacedMan {
  readonly dot: ManId;
  readonly lane: Lane | null;

  readonly late?: boolean;
}

const RUN_TO: Readonly<Record<Lane, readonly [number, number]>> = {
  LEFT: [26, 14],
  CENTRE: [50, 12],
  EDGE: [70, 21],
};
const HOLD_AT: Readonly<Record<Lane, readonly [number, number]>> = {
  LEFT: [26, 84],
  CENTRE: [50, 86],
  EDGE: [70, 76],
};

const HOLD_LATE: readonly [number, number] = [50, 77];

const BESIDE = 4.5;

export function postOf(lane: Lane, attacking: boolean): readonly [number, number] {
  return attacking ? RUN_TO[lane] : HOLD_AT[lane];
}

export function postsOf(
  men: readonly PlacedMan[],
  attacking: boolean,
  sent: ManId | null = null,
): Orders {
  const posts: Post[] = [];
  const send = (here: readonly PlacedMan[], [x, y]: readonly [number, number]) =>
    here.forEach((m, i) => {
      posts.push({ id: m.dot, x: x + (i - (here.length - 1) / 2) * 2 * BESIDE, y });
    });
  const going = men.filter((m) => m.dot !== sent);
  for (const lane of ["LEFT", "CENTRE", "EDGE"] as const)
    send(
      going.filter((m) => m.lane === lane && !m.late),
      postOf(lane, attacking),
    );
  send(
    going.filter((m) => m.lane !== null && m.late),
    attacking ? RUN_TO.CENTRE : HOLD_LATE,
  );
  return { posts, sent };
}

export function ordersOf(p: PossessionRecord, lattice: Lattice, names: CastNames): Orders {
  const play = p.play as {
    press?: boolean;
    breakChoice?: string;
    boxAlloc?: Record<string, string | null>;
  };

  const how = p.break === true ? { breaking: true as const } : {};
  if (play.breakChoice === "bank") return { ...NO_ORDERS, ...how };
  const alloc = play.boxAlloc ?? {};
  const men = p.boxMen.map((m) => {
    const way = p.threats.find((t) => t.id === alloc[m.id]);
    return {
      dot: dotOfBoxMan(m, lattice, names),
      lane: way ? asLane(way.zone) : null,
      late: way?.id === "surge",
      zone: m.zone,
    };
  });

  const goes = play.press ? (men.find((m) => m.zone === "EDGE") ?? men[0]) : null;
  return { ...postsOf(men, p.side === "you", goes?.dot ?? null), ...how };
}
