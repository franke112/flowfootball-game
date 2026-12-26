export const LIFT_MAX = 60;

const RULES = 3;

export interface Piece {
  readonly top: number;
  readonly bottom: number;
}

export function liftFor(pieces: readonly Piece[], foot: number): number {
  const struckAt = (cut: number) => pieces.filter((p) => p.top < cut && p.bottom > cut - RULES);
  let best = { cut: foot, struck: Number.POSITIVE_INFINITY };
  for (let cut = foot; foot - cut <= LIFT_MAX; ) {
    const struck = struckAt(cut);
    if (struck.length < best.struck) best = { cut, struck: struck.length };
    if (struck.length === 0) break;
    cut = Math.min(...struck.map((p) => p.top));
  }
  return Math.ceil(foot - best.cut);
}

const AIR = 3;

const WHOLE = "button, a, .btn, .mtag, .chip";

export function piecesOf(stage: HTMLElement): Piece[] {
  const box = stage.getBoundingClientRect();
  const foot = box.bottom;
  const out: Piece[] = [];
  const near = (r: DOMRect): boolean =>
    r.height > 0 && r.bottom > foot - LIFT_MAX - RULES && r.top < foot;
  const walk = (node: Element): void => {
    for (const kid of node.children) {
      const r = kid.getBoundingClientRect();
      if (kid.matches(WHOLE) && r.height <= LIFT_MAX) {
        if (near(r)) out.push(r);
        continue;
      }

      if (kid.matches(".ff-card, svg, .stagecut")) continue;
      if (r.height > 0 && !near(r)) continue;
      walk(kid);
    }
    for (const kid of node.childNodes) {
      if (kid.nodeType !== Node.TEXT_NODE || !kid.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(kid);
      for (const r of range.getClientRects())
        if (near(r)) out.push({ top: r.top, bottom: r.bottom - AIR });
    }
  };
  walk(stage);
  return out;
}

const EDGE = 2;

export function cutLift(stage: HTMLElement): number {
  if (stage.scrollTop > 0) return 0;
  const lift = liftFor(piecesOf(stage), stage.getBoundingClientRect().bottom - EDGE);
  return lift > 0 ? lift + EDGE : 0;
}
