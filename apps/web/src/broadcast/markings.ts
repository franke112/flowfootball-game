import { GOAL } from "@flowfootball/broadcast";
import { NET_DEPTH_U, PITCH_H, PITCH_W, m, tx, ty } from "./frame";

export const CHALK_ALPHA = 0.82;

export const LINE_PX = m(0.24);

export const MARK_PX = m(0.32);

export const FIELD = {
  left: tx(1),
  right: tx(99),
  top: ty(GOAL.LINE_T),
  bottom: ty(GOAL.LINE_B),
} as const;

const CX = PITCH_W / 2;
const CY = PITCH_H / 2;

export const LAWS = {
  centreCircleR: 9.15,
  penaltyAreaDepth: 16.5,
  penaltyAreaHalfWidth: 20.16,
  goalAreaDepth: 5.5,
  goalAreaHalfWidth: 9.16,
  penaltySpot: 11,
  cornerArcR: 1,
} as const;

export function drawMarkings(
  ctx: CanvasRenderingContext2D,
  chalk: string,
  opts: { readonly only?: "all" | "spots"; readonly alpha?: number } = {},
): void {
  const only = opts.only ?? "all";
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? CHALK_ALPHA;
  ctx.strokeStyle = chalk;
  ctx.fillStyle = chalk;
  ctx.lineWidth = LINE_PX;
  ctx.lineCap = "butt";

  const { left, right, top, bottom } = FIELD;
  const lines = only === "all";

  if (lines) {
    ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.beginPath();
    ctx.moveTo(left, CY);
    ctx.lineTo(right, CY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(CX, CY, m(LAWS.centreCircleR), 0, Math.PI * 2);
    ctx.stroke();
  }

  dot(ctx, CX, CY);

  for (const atk of [true, false]) {
    const line = ty(GOAL.line(atk));
    const into = atk ? 1 : -1;

    const spotY = line + into * m(LAWS.penaltySpot);
    dot(ctx, CX, spotY);
    if (!lines) continue;

    box(ctx, line, into, LAWS.penaltyAreaDepth, LAWS.penaltyAreaHalfWidth);

    box(ctx, line, into, LAWS.goalAreaDepth, LAWS.goalAreaHalfWidth);

    const areaY = line + into * m(LAWS.penaltyAreaDepth);
    const r = m(LAWS.centreCircleR);
    const dy = Math.abs(areaY - spotY);
    if (dy < r) {
      const half = Math.acos(dy / r);
      const base = atk ? Math.PI / 2 : -Math.PI / 2;
      ctx.beginPath();
      ctx.arc(CX, spotY, r, base - half, base + half);
      ctx.stroke();
    }

    const netDepth = ty(NET_DEPTH_U);
    const postL = tx(GOAL.POST_L);
    const postR = tx(GOAL.POST_R);
    ctx.beginPath();
    ctx.rect(postL, atk ? 0 : PITCH_H - netDepth, postR - postL, netDepth);
    ctx.stroke();
  }

  if (lines) {
    const cr = m(LAWS.cornerArcR);
    corner(ctx, left, top, cr, 0);
    corner(ctx, right, top, cr, Math.PI / 2);
    corner(ctx, right, bottom, cr, Math.PI);
    corner(ctx, left, bottom, cr, -Math.PI / 2);
  }

  ctx.restore();
}

export function drawGoalFrame(ctx: CanvasRenderingContext2D, frame: string): void {
  const netDepth = ty(NET_DEPTH_U);
  const postL = tx(GOAL.POST_L);
  const postR = tx(GOAL.POST_R);
  const w = MARK_PX;
  ctx.save();
  ctx.fillStyle = frame;
  for (const atk of [true, false]) {
    const back = atk ? 0 : PITCH_H - netDepth;

    ctx.fillRect(postL - w / 2, back, w, netDepth);
    ctx.fillRect(postR - w / 2, back, w, netDepth);

    ctx.fillRect(postL - w / 2, atk ? back + netDepth - w : back, postR - postL + w, w);
  }
  ctx.restore();
}

function box(
  ctx: CanvasRenderingContext2D,
  line: number,
  into: number,
  depthM: number,
  halfWidthM: number,
): void {
  const d = m(depthM) * into;
  const hw = m(halfWidthM);
  ctx.beginPath();
  ctx.rect(CX - hw, Math.min(line, line + d), hw * 2, Math.abs(d));
  ctx.stroke();
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, MARK_PX / 2, 0, Math.PI * 2);
  ctx.fill();
}

function corner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  start: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, start, start + Math.PI / 2);
  ctx.stroke();
}

export function coverageFields(): { cov: Float32Array; spot: Float32Array } {
  return { cov: field("all"), spot: field("spots") };
}

function field(only: "all" | "spots"): Float32Array {
  const c = document.createElement("canvas");
  c.width = PITCH_W;
  c.height = PITCH_H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx)
    throw new Error("the marking coverage needs a 2d canvas context and this browser refused one");
  drawMarkings(ctx, "#ffffff", { only, alpha: 1 });
  const px = ctx.getImageData(0, 0, PITCH_W, PITCH_H).data;
  const out = new Float32Array(PITCH_W * PITCH_H);
  for (let i = 0; i < out.length; i++) out[i] = px[(i << 2) + 3] / 255;
  return out;
}

export { PITCH_W, PITCH_H };
