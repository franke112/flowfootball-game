import type { HeaderRecord } from "@flowfootball/core";
import type { ElevenShape } from "./eleven";
import { ELEVEN_SHAPES, bookFor } from "./eleven";
import { BOOK_7V7 } from "./frozen7v7";
import type { PatternBook } from "./types";

export function isElevenShape(v: string | undefined): v is ElevenShape {
  return v != null && (ELEVEN_SHAPES as readonly string[]).includes(v);
}

export function bookForHeader(header: Pick<HeaderRecord, "yourFormation">): PatternBook {
  return isElevenShape(header.yourFormation) ? bookFor(header.yourFormation) : BOOK_7V7;
}
