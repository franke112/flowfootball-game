import type { PatternBook } from "../types";
import { APAT_7V7, MIDDLE_FAMILY_7V7, SCREAMER_POSES_7V7 } from "./apat";
import { BANK_7V7 } from "./bank";
import { DPAT_7V7, TSEQ_7V7 } from "./dpat";
import { LATTICE_7V7 } from "./lattice";

export const BOOK_7V7: PatternBook = {
  id: "7v7",
  lattice: LATTICE_7V7,
  attack: APAT_7V7,
  defend: DPAT_7V7,
  turnover: TSEQ_7V7,
  bank: BANK_7V7,
  middleFamily: MIDDLE_FAMILY_7V7,
  screamerPoses: SCREAMER_POSES_7V7,
};

export { LATTICE_7V7, YOU_7V7, THEM_7V7 } from "./lattice";
export { APAT_7V7, MIDDLE_FAMILY_7V7, SCREAMER_POSES_7V7 } from "./apat";
export { DPAT_7V7, TSEQ_7V7 } from "./dpat";
export { BANK_7V7 } from "./bank";
