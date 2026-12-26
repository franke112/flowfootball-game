export type PipState = "lit" | "empty" | "hit" | "miss";

export function pipState(i: number, lit: number | null, drawn: number, hit: boolean): PipState {
  if (lit === null) return i === drawn ? (hit ? "hit" : "miss") : "empty";
  return i < lit ? "lit" : "empty";
}

export const PIPS = 10;

export const PIP_NEUTRAL: PipState = "empty";
