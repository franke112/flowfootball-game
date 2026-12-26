export type ShellLayout = "sheet" | "beside";

export const PANEL_MIN_PX = 360;

export const STAGE_MIN_PX = 320;

export const GUTTER_PX = 16;

export const BESIDE_PAD_PX = 32;
export const BESIDE_GAP_PX = 24;
export const BESIDE_CHROME_PX = BESIDE_PAD_PX * 2 + BESIDE_GAP_PX;

export const PANEL_MAX_SHARE = 3;

export const BESIDE_MIN_PX = PANEL_MIN_PX * PANEL_MAX_SHARE + BESIDE_PAD_PX * 2;

export function resolveLayout(viewportWidth: number): ShellLayout {
  return viewportWidth >= BESIDE_MIN_PX ? "beside" : "sheet";
}

export function applyLayout(root: HTMLElement, viewportWidth: number): ShellLayout {
  const layout = resolveLayout(viewportWidth);
  root.setAttribute("data-layout", layout);
  return layout;
}

export function watchLayout(root: HTMLElement, view: Window): () => void {
  const update = () => {
    applyLayout(root, view.innerWidth);
  };
  update();
  view.addEventListener("resize", update);
  view.addEventListener("orientationchange", update);
  return () => {
    view.removeEventListener("resize", update);
    view.removeEventListener("orientationchange", update);
  };
}
