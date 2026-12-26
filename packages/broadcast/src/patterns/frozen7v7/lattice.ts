import { GOAL } from "../../geometry";
import type { Lattice } from "../types";

export const YOU_7V7 = ["yGK", "y_fb", "y_cb", "y_dm", "y_wg", "y_st", "y_am"] as const;

export const THEM_7V7 = [
  "tGK",
  "t_fullback",
  "t_spine",
  "t_screen",
  "t_wing",
  "t_strike",
  "t_late",
] as const;

export const LATTICE_7V7: Lattice = {
  id: "7v7",
  you: YOU_7V7,
  them: THEM_7V7,
  yourGK: "yGK",
  theirGK: "tGK",
  anchors: {
    tGK: [50, GOAL.keepY(true)],
    t_fullback: [28, 17],
    t_spine: [50, 15],
    t_screen: [72, 17],
    t_wing: [26, 40],
    t_strike: [50, 38],
    t_late: [74, 40],
    yGK: [50, GOAL.keepY(false)],
    y_fb: [24, 80],
    y_cb: [50, 82],
    y_dm: [76, 80],
    y_wg: [26, 60],
    y_st: [50, 57],
    y_am: [74, 60],
  },
  laneX: { LEFT: 26, CENTRE: 50, EDGE: 70 },
  slotDot: { st: "y_st", wg: "y_wg", am: "y_am", cb: "y_cb", fb: "y_fb", dm: "y_dm" },
  tackler: { LEFT: "t_fullback", CENTRE: "t_spine", EDGE: "t_screen" },
  carrier: { LEFT: "t_wing", CENTRE: "t_strike", EDGE: "t_late" },
  postsYou: { y_st: [46, 7], y_am: [55, 7], y_wg: [50, 9], y_dm: [50, 17] },
  postsThem: { t_strike: [46, 93], t_late: [55, 93], t_wing: [50, 91], t_screen: [50, 83] },
  flowVia: {
    y_cb: "y_dm",
    y_dm: "y_cb",
    y_fb: "y_cb",
    y_wg: "y_fb",
    y_am: "y_dm",
    y_st: "y_am",
    t_spine: "t_screen",
    t_screen: "t_spine",
    t_fullback: "t_spine",
    t_wing: "t_fullback",
    t_strike: "t_screen",
    t_late: "t_screen",
  },
  scorerOrder: ["y_st", "y_wg", "y_am", "y_cb", "y_fb", "y_dm"],
  roleWord: {
    yGK: "the keeper",
    y_fb: "the full-back",
    y_cb: "the centre-back",
    y_dm: "the holding mid",
    y_wg: "the winger",
    y_st: "the striker",
    y_am: "the attacking mid",
    tGK: "their keeper",
    t_fullback: "their full-back",
    t_spine: "their centre-back",
    t_screen: "their holding mid",
    t_wing: "their winger",
    t_strike: "their striker",
    t_late: "their late mid",
  },
};

export const BOX_BAND = { atkY: 18, defY: 82 } as const;
