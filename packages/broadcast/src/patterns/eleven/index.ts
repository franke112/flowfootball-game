import type { PatternBook } from "../types";
import { APAT_11V11, MIDDLE_FAMILY_11V11, SCREAMER_POSES_11V11 } from "./apat";
import { BANK_11V11 } from "./bank";
import { BANKGOAL_11V11 } from "./bankgoal";
import { DPAT_11V11 } from "./dpat";
import { FOLD_11V11 } from "./fold";
import type { ElevenShape } from "./lattice";
import { ELEVEN_SHAPES, latticeFor } from "./lattice";
import { TSEQ_11V11 } from "./tseq";

const CACHE = new Map<ElevenShape, PatternBook>();

export function bookFor(shape: ElevenShape): PatternBook {
  const hit = CACHE.get(shape);
  if (hit) return hit;
  const book: PatternBook = {
    id: `11v11-${shape}`,
    lattice: latticeFor(shape),
    attack: APAT_11V11,
    defend: DPAT_11V11,
    turnover: TSEQ_11V11,
    bank: BANK_11V11,

    fold: FOLD_11V11,
    bankGoal: BANKGOAL_11V11,
    middleFamily: MIDDLE_FAMILY_11V11,
    screamerPoses: SCREAMER_POSES_11V11,
  };
  CACHE.set(shape, book);
  return book;
}

export const BOOKS_11V11: readonly PatternBook[] = ELEVEN_SHAPES.map(bookFor);

export const BOOK_11V11: PatternBook = bookFor("4-4-2");

export type { ElevenShape } from "./lattice";
export {
  COMPILER_NAMED,
  ELEVEN_SHAPES,
  LATTICE_11V11,
  THEM_11V11,
  YOU_11V11,
  latticeFor,
  outfieldOf,
  splitOf,
} from "./lattice";
export { APAT_11V11, MIDDLE_FAMILY_11V11, SCREAMER_POSES_11V11 } from "./apat";
export { DPAT_11V11 } from "./dpat";
export { TSEQ_11V11 } from "./tseq";
export { BANK_11V11 } from "./bank";
export { BANKGOAL_11V11 } from "./bankgoal";
export { FOLD_11V11 } from "./fold";
export {
  backLine,
  farRail,
  farWide,
  fields,
  lineRuns,
  midLine,
  otherBack,
  pickMan,
  screener,
  secondEngine,
  secondForward,
  theirBackLine,
  theirFarRail,
  theirFarWide,
  theirOtherBack,
  theirSecondEngine,
  theirSecondForward,
} from "./cast";
