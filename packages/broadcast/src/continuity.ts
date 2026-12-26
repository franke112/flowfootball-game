export interface BoundaryFacts {
  readonly half: 1 | 2;

  readonly goal: boolean;
}

export const DEAD_BALL_RESTARTS = [
  "held",
  "saved",
  "banked",
  "block",
  "blockedout",
  "offtarget",
  "theirmiss",
] as const;

export const KICKOFF_RESTARTS = ["goal", "concede"] as const;

export function isDeadBallRestart(kind: string): boolean {
  return (DEAD_BALL_RESTARTS as readonly string[]).includes(kind);
}

export type BoundaryClass = "match-open" | "half-start" | "kickoff-after-goal" | "live-ball";

export function boundaryClass(prev: BoundaryFacts | null, next: BoundaryFacts): BoundaryClass {
  if (prev === null) return "match-open";
  if (next.half !== prev.half) return "half-start";
  if (prev.goal) return "kickoff-after-goal";
  return "live-ball";
}

export function restoresLattice(prev: BoundaryFacts | null, next: BoundaryFacts): boolean {
  return boundaryClass(prev, next) !== "live-ball";
}

export interface RestartFacts {
  readonly side: "you" | "them";

  readonly goal: boolean;

  readonly outcome: "box" | "turnover" | "bank" | "fold";

  readonly wide?: boolean;
}

export function wentWide(beats: readonly { readonly kind: string }[]): boolean {
  for (let i = beats.length - 1; i >= 0; i--) {
    const b = beats[i] as { kind: string; outcome?: string };
    if (b.kind === "outcome") return b.outcome === "offtarget" || b.outcome === "theirmiss";
  }
  return false;
}

export const PLAYER_RESTART_KINDS = [
  "goal",
  "concede",
  "fold",
  "banked",
  "offtarget",
  "snuffed",
  "block",
  "held",
  "saved",
  "theirmiss",
] as const;

export function restartKindOf(p: RestartFacts): string {
  const ours = p.side === "you";
  if (p.goal) return ours ? "goal" : "concede";
  if (p.outcome === "fold") return "fold";
  if (p.outcome === "bank") return ours ? "banked" : "offtarget";
  if (p.outcome === "turnover") return ours ? "snuffed" : "block";
  if (p.wide === true) return ours ? "offtarget" : "theirmiss";
  return ours ? "held" : "saved";
}

export function beatRestartKind(last: { readonly outcome?: string } | null | undefined): string {
  return last?.outcome ?? "end";
}
