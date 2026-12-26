import { GOAL } from "../../geometry";
import type { Lane, ManId } from "../../beats";
import type { Lattice } from "../types";

export type ElevenShape = "4-4-2" | "4-3-3" | "3-5-2" | "4-2-3-1" | "5-3-2";

export const ELEVEN_SHAPES: readonly ElevenShape[] = [
  "4-4-2",
  "4-3-3",
  "3-5-2",
  "4-2-3-1",
  "5-3-2",
];

const MIRROR: Readonly<Record<string, ManId>> = {
  yGK: "tGK",
  y_fb: "t_fullback",
  y_fb2: "t_fullback2",
  y_cb: "t_spine",
  y_cb2: "t_spine2",
  y_cb3: "t_spine3",
  y_dm: "t_screen",
  y_cm: "t_pivot",
  y_am: "t_late",
  y_wg: "t_wing",
  y_wg2: "t_wing2",
  y_st: "t_strike",
  y_st2: "t_strike2",
};

type Man = readonly [id: ManId, x: number, y: number, role: string];

interface ShapeSpec {
  readonly split: readonly number[];

  readonly bands: readonly (readonly Man[])[];

  readonly holds: Readonly<Record<Lane, ManId>>;

  readonly leads: Readonly<Record<Lane, ManId>>;

  readonly posts: readonly [ManId, ManId, ManId, ManId];

  readonly via: Readonly<Record<ManId, ManId>>;

  readonly scorers: readonly ManId[];
}

const POST_SPOTS = [
  [46, 7],
  [55, 7],
  [50, 9],
  [50, 17],
] as const;

const SHAPES: Readonly<Record<ElevenShape, ShapeSpec>> = {
  "4-4-2": {
    split: [4, 4, 2],
    bands: [
      [
        ["y_fb", 16, 79, "the left back"],
        ["y_cb", 38, 81, "the left centre-back"],
        ["y_cb2", 62, 81, "the right centre-back"],
        ["y_fb2", 84, 79, "the right back"],
      ],
      [
        ["y_wg", 14, 60, "the left midfielder"],
        ["y_dm", 38, 63, "the holding mid"],
        ["y_am", 62, 62, "the box-to-box mid"],
        ["y_wg2", 86, 60, "the right midfielder"],
      ],
      [
        ["y_st", 42, 46, "the striker"],
        ["y_st2", 58, 46, "the strike partner"],
      ],
    ],
    holds: { LEFT: "y_fb", CENTRE: "y_cb", EDGE: "y_cb2" },
    leads: { LEFT: "y_wg", CENTRE: "y_st", EDGE: "y_am" },
    posts: ["y_st", "y_st2", "y_am", "y_dm"],
    via: {
      y_fb: "y_cb",
      y_cb: "y_dm",
      y_cb2: "y_am",
      y_fb2: "y_cb2",
      y_wg: "y_fb",
      y_dm: "y_cb",
      y_am: "y_cb2",
      y_wg2: "y_fb2",
      y_st: "y_am",
      y_st2: "y_dm",
    },
    scorers: ["y_st", "y_st2", "y_wg", "y_wg2", "y_am", "y_dm", "y_cb", "y_cb2", "y_fb", "y_fb2"],
  },

  "4-3-3": {
    split: [4, 3, 3],
    bands: [
      [
        ["y_fb", 16, 79, "the left back"],
        ["y_cb", 38, 81, "the left centre-back"],
        ["y_cb2", 62, 81, "the right centre-back"],
        ["y_fb2", 84, 79, "the right back"],
      ],
      [
        ["y_dm", 50, 66, "the single pivot"],
        ["y_cm", 34, 61, "the left eight"],
        ["y_am", 66, 61, "the right eight"],
      ],
      [
        ["y_wg", 14, 47, "the left winger"],
        ["y_st", 50, 45, "the centre-forward"],
        ["y_wg2", 86, 47, "the right winger"],
      ],
    ],
    holds: { LEFT: "y_fb", CENTRE: "y_cb", EDGE: "y_cb2" },
    leads: { LEFT: "y_wg", CENTRE: "y_st", EDGE: "y_am" },
    posts: ["y_st", "y_wg2", "y_am", "y_cm"],
    via: {
      y_fb: "y_cb",
      y_cb: "y_dm",
      y_cb2: "y_dm",
      y_fb2: "y_cb2",
      y_dm: "y_cm",
      y_cm: "y_dm",
      y_am: "y_dm",
      y_wg: "y_fb",
      y_st: "y_am",
      y_wg2: "y_fb2",
    },
    scorers: ["y_st", "y_wg", "y_wg2", "y_am", "y_cm", "y_dm", "y_cb", "y_cb2", "y_fb", "y_fb2"],
  },

  "3-5-2": {
    split: [3, 5, 2],
    bands: [
      [
        ["y_cb", 34, 80, "the left centre-back"],
        ["y_cb2", 50, 82, "the middle centre-back"],
        ["y_cb3", 66, 80, "the right centre-back"],
      ],
      [
        ["y_fb", 12, 60, "the left wing-back"],
        ["y_wg", 34, 62, "the left-sided mid"],
        ["y_dm", 50, 65, "the holding mid"],
        ["y_am", 66, 61, "the advanced mid"],
        ["y_wg2", 88, 60, "the right wing-back"],
      ],
      [
        ["y_st", 42, 46, "the striker"],
        ["y_st2", 58, 46, "the strike partner"],
      ],
    ],
    holds: { LEFT: "y_fb", CENTRE: "y_cb2", EDGE: "y_cb3" },
    leads: { LEFT: "y_wg", CENTRE: "y_st", EDGE: "y_am" },
    posts: ["y_st", "y_st2", "y_am", "y_dm"],
    via: {
      y_cb: "y_cb2",
      y_cb2: "y_dm",
      y_cb3: "y_cb2",
      y_fb: "y_wg",
      y_wg: "y_dm",
      y_dm: "y_cb2",
      y_am: "y_dm",
      y_wg2: "y_am",
      y_st: "y_am",
      y_st2: "y_wg",
    },
    scorers: ["y_st", "y_st2", "y_am", "y_wg", "y_wg2", "y_fb", "y_dm", "y_cb2", "y_cb", "y_cb3"],
  },

  "4-2-3-1": {
    split: [4, 2, 3, 1],
    bands: [
      [
        ["y_fb", 16, 79, "the left back"],
        ["y_cb", 38, 81, "the left centre-back"],
        ["y_cb2", 62, 81, "the right centre-back"],
        ["y_fb2", 84, 79, "the right back"],
      ],
      [
        ["y_dm", 40, 68, "the left pivot"],
        ["y_cm", 60, 68, "the right pivot"],
      ],
      [
        ["y_wg", 15, 54, "the left wide man"],
        ["y_am", 50, 53, "the free man"],
        ["y_wg2", 85, 54, "the right wide man"],
      ],
      [["y_st", 50, 41, "the lone striker"]],
    ],
    holds: { LEFT: "y_fb", CENTRE: "y_cb", EDGE: "y_cb2" },
    leads: { LEFT: "y_wg", CENTRE: "y_st", EDGE: "y_wg2" },
    posts: ["y_st", "y_wg2", "y_am", "y_cm"],
    via: {
      y_fb: "y_cb",
      y_cb: "y_dm",
      y_cb2: "y_cm",
      y_fb2: "y_cb2",
      y_dm: "y_cm",
      y_cm: "y_dm",
      y_wg: "y_fb",
      y_am: "y_dm",
      y_wg2: "y_fb2",
      y_st: "y_am",
    },
    scorers: ["y_st", "y_am", "y_wg", "y_wg2", "y_cm", "y_dm", "y_cb", "y_cb2", "y_fb", "y_fb2"],
  },

  "5-3-2": {
    split: [5, 3, 2],
    bands: [
      [
        ["y_fb", 12, 76, "the left wing-back"],
        ["y_cb", 32, 80, "the left centre-back"],
        ["y_cb2", 50, 82, "the middle centre-back"],
        ["y_cb3", 68, 80, "the right centre-back"],
        ["y_fb2", 88, 76, "the right wing-back"],
      ],
      [
        ["y_wg", 34, 62, "the left-sided mid"],
        ["y_dm", 50, 65, "the holding mid"],
        ["y_am", 66, 62, "the advanced mid"],
      ],
      [
        ["y_st", 42, 47, "the striker"],
        ["y_st2", 58, 47, "the strike partner"],
      ],
    ],
    holds: { LEFT: "y_fb", CENTRE: "y_cb2", EDGE: "y_cb3" },
    leads: { LEFT: "y_wg", CENTRE: "y_st", EDGE: "y_am" },
    posts: ["y_st", "y_st2", "y_am", "y_dm"],
    via: {
      y_fb: "y_cb",
      y_cb: "y_cb2",
      y_cb2: "y_dm",
      y_cb3: "y_cb2",
      y_fb2: "y_cb3",
      y_wg: "y_dm",
      y_dm: "y_cb2",
      y_am: "y_dm",
      y_st: "y_am",
      y_st2: "y_wg",
    },
    scorers: ["y_st", "y_st2", "y_am", "y_wg", "y_fb", "y_fb2", "y_dm", "y_cb2", "y_cb", "y_cb3"],
  },
};

function theirWord(yours: string): string {
  return yours.startsWith("the ") ? `their ${yours.slice(4)}` : `their ${yours}`;
}

const mir = (id: ManId): ManId => MIRROR[id] ?? id;

export function outfieldOf(shape: ElevenShape): readonly Man[] {
  return SHAPES[shape].bands.flat();
}

export function splitOf(shape: ElevenShape): readonly number[] {
  return SHAPES[shape].split;
}

export function latticeFor(shape: ElevenShape): Lattice {
  const spec = SHAPES[shape];
  const out = outfieldOf(shape);

  const you: ManId[] = ["yGK"];
  const them: ManId[] = ["tGK"];
  const anchors: Record<ManId, readonly [number, number]> = {
    yGK: [50, GOAL.keepY(false)],
    tGK: [50, GOAL.keepY(true)],
  };
  const roleWord: Record<ManId, string> = {
    yGK: "the keeper",
    tGK: "their keeper",
  };
  for (const [id, x, y, word] of out) {
    you.push(id);
    them.push(mir(id));
    anchors[id] = [x, y];
    anchors[mir(id)] = [x, 100 - y];
    roleWord[id] = word;
    roleWord[mir(id)] = theirWord(word);
  }

  const postsYou: Record<ManId, readonly [number, number]> = {};
  const postsThem: Record<ManId, readonly [number, number]> = {};
  for (let i = 0; i < spec.posts.length; i++) {
    const p = POST_SPOTS[i];
    postsYou[spec.posts[i]] = [p[0], p[1]];
    postsThem[mir(spec.posts[i])] = [p[0], 100 - p[1]];
  }

  const flowVia: Record<ManId, ManId> = {};
  for (const id of Object.keys(spec.via)) {
    flowVia[id] = spec.via[id];
    flowVia[mir(id)] = mir(spec.via[id]);
  }

  flowVia.yGK = spec.holds.CENTRE;
  flowVia.tGK = mir(spec.holds.CENTRE);

  return {
    id: `11v11-${shape}`,
    you,
    them,
    yourGK: "yGK",
    theirGK: "tGK",
    anchors,

    laneX: { LEFT: 26, CENTRE: 50, EDGE: 70 },
    slotDot: slotBinding(shape),
    tackler: {
      LEFT: mir(spec.holds.LEFT),
      CENTRE: mir(spec.holds.CENTRE),
      EDGE: mir(spec.holds.EDGE),
    },
    carrier: {
      LEFT: mir(spec.leads.LEFT),
      CENTRE: mir(spec.leads.CENTRE),
      EDGE: mir(spec.leads.EDGE),
    },
    postsYou,
    postsThem,
    flowVia,
    scorerOrder: spec.scorers,
    roleWord,
  };
}

function slotBinding(shape: ElevenShape): Readonly<Record<string, ManId>> {
  const has = new Set(outfieldOf(shape).map((m) => m[0]));
  const pick = (...ids: ManId[]): ManId | null => ids.find((i) => has.has(i)) ?? null;
  const bind: Record<string, ManId> = {};
  const put = (slot: string, id: ManId | null) => {
    if (id) bind[slot] = id;
  };

  const cb1 = pick("y_cb", "y_cb2");
  const cb2 = pick("y_cb2", "y_cb3");
  const fb1 = pick("y_fb", "y_fb2");
  const fb2 = pick("y_fb2", "y_fb");
  const w1 = pick("y_wg", "y_wg2");
  const w2 = pick("y_wg2", "y_wg");
  const st1 = pick("y_st", "y_st2");
  const st2 = pick("y_st2", "y_st");
  const dm1 = pick("y_dm", "y_cm");
  const dm2 = pick("y_cm", "y_dm");
  const cm1 = pick("y_cm", "y_dm");
  const am1 = pick("y_am", "y_cm", "y_dm");

  put("GK", "yGK");
  put("CB", cb1);
  put("CB2", cb2);
  put("CB3", pick("y_cb3"));
  put("FB", fb1);
  put("FB2", fb2);
  put("DM", dm1);
  put("DM2", dm2);
  put("CM", cm1);
  put("CM2", pick("y_am", "y_cm"));
  put("AM", am1);
  put("W", w1);
  put("W2", w2);
  put("ST", st1);
  put("ST2", st2);

  put("cb", cb1);
  put("fb", fb1);
  put("dm", dm1);
  put("am", am1);
  put("wg", w1);
  put("st", st1);

  put("sub-cb", cb2);
  put("sub-fb", fb2);
  put("sub-dm", dm2);
  put("sub-am", pick("y_am", "y_cm", "y_dm"));
  put("sub-wg", w2);
  put("sub-st", st2);
  put("sub-cm", pick("y_cm", "y_am", "y_dm"));
  put("sub-gk", "yGK");
  return bind;
}

export const LATTICE_11V11: Lattice = latticeFor("4-4-2");

export const YOU_11V11: readonly ManId[] = LATTICE_11V11.you;
export const THEM_11V11: readonly ManId[] = LATTICE_11V11.them;

export const COMPILER_NAMED: readonly ManId[] = [
  "y_cb",
  "y_dm",
  "y_fb",
  "y_wg",
  "y_st",
  "y_am",
  "t_spine",
  "t_screen",
  "t_fullback",
  "t_wing",
  "t_strike",
  "t_late",
];
