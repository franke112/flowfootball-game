import { type CardFace, type CardOptions, cardEl } from "./card";

export const HAND_SIZE = 5;

export function fanIndex(idx: number, n: number): number {
  return idx - (n - 1) / 2;
}

export function fanIsFlat(href?: string): boolean {
  const url = href ?? (typeof location === "undefined" ? "" : location.href);
  if (!url) return false;
  const [before, hash = ""] = url.split("#");
  const search = before.includes("?") ? before.slice(before.indexOf("?") + 1) : "";
  const hashQuery = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
  for (const q of [search, hashQuery]) {
    const v = new URLSearchParams(q).get("e2e");
    if (v !== null && v !== "0" && v !== "false") return true;
  }
  return false;
}

export interface HandCard {
  readonly face: CardFace;
  readonly selected: boolean;
  readonly spent: boolean;

  readonly ariaName: string;
}

export interface HandOptions {
  readonly onPick: (id: string) => void;

  readonly flat?: boolean;
}

export function handFan(cards: readonly HandCard[], opts: HandOptions): HTMLElement {
  const flat = opts.flat ?? fanIsFlat();
  const stage = document.createElement("div");
  stage.className = "ff-hand-stage";
  if (flat) stage.dataset.flat = "true";

  const fan = document.createElement("div");
  fan.className = "ff-hand";
  fan.setAttribute("role", "group");
  fan.setAttribute("aria-label", "Your hand");

  const buttons: HTMLElement[] = [];
  cards.forEach((card, idx) => {
    const cardOpts: CardOptions = {
      framing: "in-hand",
      interactive: true,
      selected: card.selected,
      spent: card.spent,
      ariaName: card.ariaName,
      fanIndex: fanIndex(idx, cards.length),
    };
    const node = cardEl(card.face, cardOpts);

    node.style.setProperty("--z", `${idx + 1}`);
    node.tabIndex = idx === 0 ? 0 : -1;
    if (!card.spent) node.addEventListener("click", () => opts.onPick(card.face.id));
    buttons.push(node);
    fan.appendChild(node);
  });

  fan.addEventListener("keydown", (ev) => {
    const key = (ev as KeyboardEvent).key;
    const here = buttons.indexOf(document.activeElement as HTMLElement);
    if (here < 0) return;
    let next = here;
    if (key === "ArrowRight") next = Math.min(buttons.length - 1, here + 1);
    else if (key === "ArrowLeft") next = Math.max(0, here - 1);
    else if (key === "Home") next = 0;
    else if (key === "End") next = buttons.length - 1;
    else return;
    ev.preventDefault();
    for (const b of buttons) b.tabIndex = -1;
    const target = buttons[next];
    if (!target) return;
    target.tabIndex = 0;
    target.focus();
  });

  stage.appendChild(fan);
  return stage;
}
