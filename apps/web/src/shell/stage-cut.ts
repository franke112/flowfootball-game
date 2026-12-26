import { cutLift } from "./cut-line";

const ATTR = "data-cut";

const LIFT = "data-cut-lift";
const LIFT_Y = "--stage-cut-lift";

const MARK = "stagecut";

const EDGE = 2;

const MARK_Y = "--stage-cut-y";

function liftCut(stage: HTMLElement, px: number): void {
  if (px > 0) {
    stage.setAttribute(LIFT, "");
    if (stage.style.getPropertyValue(LIFT_Y) !== `${px}px`)
      stage.style.setProperty(LIFT_Y, `${px}px`);
  } else if (stage.hasAttribute(LIFT)) {
    stage.removeAttribute(LIFT);
    stage.style.removeProperty(LIFT_Y);
  }
}

const underRuleOf = (stage: HTMLElement): HTMLElement | null =>
  stage.querySelector<HTMLElement>(`:scope > .${MARK}`);

function raiseUnderRule(stage: HTMLElement): void {
  let rule = underRuleOf(stage);
  if (!rule) {
    rule = document.createElement("div");
    rule.className = MARK;

    rule.setAttribute("aria-hidden", "true");
    stage.append(rule);
  }
  const y = `${stage.scrollTop + stage.clientHeight}px`;
  if (rule.style.getPropertyValue(MARK_Y) !== y) rule.style.setProperty(MARK_Y, y);

  rule.hidden = stage.scrollTop > 0;
}

function lowerUnderRule(stage: HTMLElement): void {
  underRuleOf(stage)?.remove();
}

const SLACK = 1;

type Cut = "below" | "end" | null;

function cutOf(el: HTMLElement): Cut {
  const slack = el.scrollHeight - el.clientHeight;
  if (slack <= SLACK) return null;
  return el.scrollTop < slack - SLACK ? "below" : "end";
}

function mark(el: HTMLElement): void {
  const want = cutOf(el);
  if (want === null) {
    if (el.hasAttribute(ATTR)) el.removeAttribute(ATTR);
  } else if (el.getAttribute(ATTR) !== want) {
    el.setAttribute(ATTR, want);
  }

  if (want === "below") raiseUnderRule(el);
  else lowerUnderRule(el);
  liftCut(el, want === "below" && el.scrollTop === 0 ? Math.max(EDGE, cutLift(el)) : 0);
}

export function watchStageCut(host: HTMLElement): () => void {
  let frame = 0;
  let stopped = false;
  let watched: ReadonlySet<Element> = new Set();

  const stages = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".stage")];

  const sizes = new ResizeObserver(() => schedule());
  const tree = new MutationObserver(() => schedule());

  function pass(): void {
    frame = 0;
    if (stopped) return;
    const now: Element[] = [];
    for (const stage of stages()) {
      mark(stage);

      now.push(stage);
      for (const kid of stage.children) if (!kid.classList.contains(MARK)) now.push(kid);
    }
    watch(now);
  }

  function watch(now: readonly Element[]): void {
    const next = new Set(now);
    for (const el of watched) if (!next.has(el)) sizes.unobserve(el);
    for (const el of next) if (!watched.has(el)) sizes.observe(el);
    watched = next;
  }

  function schedule(): void {
    if (frame || stopped) return;
    frame = requestAnimationFrame(pass);
  }

  const onScroll = (): void => schedule();

  host.addEventListener("scroll", onScroll, { capture: true, passive: true });

  tree.observe(host, { childList: true, subtree: true, characterData: true });
  void document.fonts?.ready?.then(schedule);

  pass();

  return () => {
    stopped = true;
    if (frame) cancelAnimationFrame(frame);
    sizes.disconnect();
    tree.disconnect();
    host.removeEventListener("scroll", onScroll, { capture: true });
    for (const stage of stages()) {
      stage.removeAttribute(ATTR);
      liftCut(stage, 0);

      lowerUnderRule(stage);
    }
  };
}
