import { GOAL, LBL_FLOOR, M_PER_Y_UNIT, PITCH_AR, REF_W } from "@flowfootball/broadcast";

export const PITCH_W = 680;
export const PITCH_H = 1050;

export const PX_PER_M = 10;

export const PX_PER_X = PITCH_W / 100;
export const PX_PER_Y = PITCH_H / 100;

export interface PitchFrame {
  readonly width: number;
  readonly height: number;

  readonly ps: number;

  readonly lps: number;
}

export const SMALL_PITCH = 230;

export const LBL_NOMINAL = 11;

export function fitPitch(boxW: number, boxH: number): PitchFrame {
  const w = Math.max(0, Math.floor(Math.min(boxW, boxH / PITCH_AR)));
  const h = Math.round(w * PITCH_AR);
  const ps = w / REF_W;
  const lps = ps === 0 ? 0 : Math.max(ps, LBL_FLOOR / LBL_NOMINAL);
  return { width: w, height: h, ps, lps };
}

export function fx(modelX: number): number {
  return modelX / 100;
}

export function fy(modelY: number): number {
  return modelY / 100;
}

export function tx(modelX: number): number {
  return modelX * PX_PER_X;
}

export function ty(modelY: number): number {
  return modelY * PX_PER_Y;
}

export function m(metres: number): number {
  return metres * PX_PER_M;
}

export function applyFrame(host: HTMLElement, frame: PitchFrame): void {
  host.style.setProperty("--pitch-w", `${frame.width}px`);
  host.style.setProperty("--pitch-h", `${frame.height}px`);
  host.style.setProperty("--ps", `${frame.ps}`);
  host.style.setProperty("--lps", `${frame.lps}`);
  host.setAttribute("data-small", String(frame.width > 0 && frame.width < SMALL_PITCH));

  host.style.setProperty("--net-d", `${NET_DEPTH_U}%`);
}

export const NET_DEPTH_U = GOAL.NET_M / M_PER_Y_UNIT;

export function netRestY(atk: boolean): number {
  return atk ? NET_DEPTH_U / 2 : 100 - NET_DEPTH_U / 2;
}

export type Third = 0 | 1 | 2;

export function thirdOf(modelY: number): Third {
  return modelY < 100 / 3 ? 0 : modelY < 200 / 3 ? 1 : 2;
}

export { PITCH_AR, REF_W, LBL_FLOOR };
